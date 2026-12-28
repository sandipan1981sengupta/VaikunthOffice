using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Security.Cryptography.Pkcs;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using PdfSharp.Pdf.IO;
using PdfSharp.Pdf.Signatures;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.ShashvataReader.Controllers;

/// <summary>An RSA key that lives in a USB token on the person's computer. Asked to sign, it hands out the hash (first round) or gives back
/// the signature the token made for that hash (second round). The private key never leaves the token.</summary>
internal sealed class TokenRsa : RSA
{
    private readonly RSAParameters _pub; private readonly byte[]? _made;
    public byte[]? Asked { get; private set; }
    public TokenRsa(RSA pub, byte[]? made) { _pub = pub.ExportParameters(false); _made = made; KeySizeValue = pub.KeySize; LegalKeySizesValue = [new KeySizes(pub.KeySize, pub.KeySize, 0)]; }
    public override RSAParameters ExportParameters(bool includePrivateParameters) => includePrivateParameters ? throw new CryptographicException("The key stays in the token.") : _pub;
    public override void ImportParameters(RSAParameters parameters) => throw new NotSupportedException();
    public override byte[] SignHash(byte[] hash, HashAlgorithmName hashAlgorithm, RSASignaturePadding padding) { Asked = hash; return _made ?? new byte[KeySize / 8]; }
}

/// <summary>Takes the place of the signer while PDFsharp writes the file: leaves room for the signature, marked so it can be found again.</summary>
internal sealed class RoomSigner(byte[] mark, int size, string name) : IDigitalSigner
{
    public string CertificateName => name;
    public Task<int> GetSignatureSizeAsync() => Task.FromResult(size);
    public Task<byte[]> GetSignatureAsync(Stream stream) { var b = new byte[size]; mark.CopyTo(b, 0); return Task.FromResult(b); }
}

/// <summary>
/// Signs a PDF with a certificate in a USB token (ePass, ProxKey, mToken and the like). A web page can't reach the token, so the small
/// program Vaikunth.SignHelper runs on the person's computer. Three steps: "begin" writes the PDF with room for the signature and answers a
/// 32-byte hash, the helper lets the token sign that hash after the person says yes and types the PIN, "finish" puts the signature in.
/// The PDF never goes to the helper, and the key never comes here.
/// </summary>
[Area("reader"), Authorize, Route("reader/token")]
public sealed class TokenSignController(IConfiguration config, IComplianceService compliance, ILogger<TokenSignController> log) : Controller
{
    private const long MaxPdf = 520L * 1024 * 1024;
    private sealed record Job(Guid User, string Path, byte[][] Chain, DateTime Time, long From, long To, DateTime Made);
    private static readonly ConcurrentDictionary<string, Job> Jobs = new();
    private static string Folder => Path.Combine(Path.GetTempPath(), "vaikunth-sign");

    public override void OnActionExecuting(Microsoft.AspNetCore.Mvc.Filters.ActionExecutingContext context)
    {
        if (User.IsSuperAdmin() || !User.Apps().Has(SuiteApp.Reader)) context.Result = StatusCode(403, "Shashwat Reader isn't on your plan.");
        base.OnActionExecuting(context);
    }
    private static JsonResult Fail(string message) => new(new { ok = false, error = message });
    private static void Tidy()
    {
        foreach (var j in Jobs.Where(j => j.Value.Made < DateTime.UtcNow.AddMinutes(-40)).ToList()) if (Jobs.TryRemove(j.Key, out var old)) Drop(old.Path);
        if (Directory.Exists(Folder)) foreach (var f in Directory.EnumerateFiles(Folder, "*.pdf")) if (System.IO.File.GetLastWriteTimeUtc(f) < DateTime.UtcNow.AddHours(-2)) Drop(f);
    }
    private static void Drop(string path) { try { System.IO.File.Delete(path); } catch (IOException) { } }

    /// <summary>The signature block (CMS, detached, SHA-256) over the PDF's bytes.</summary>
    private static byte[] Cms(byte[] content, byte[][] chain, DateTime time, TokenRsa key)
    {
        using var cert = X509CertificateLoader.LoadCertificate(chain[0]);
        var cms = new SignedCms(new ContentInfo(content), true);
        var signer = new CmsSigner(SubjectIdentifierType.IssuerAndSerialNumber, cert, key) { DigestAlgorithm = new Oid("2.16.840.1.101.3.4.2.1"), IncludeOption = X509IncludeOption.EndCertOnly };
        foreach (var c in chain.Skip(1)) signer.Certificates.Add(X509CertificateLoader.LoadCertificate(c));
        signer.SignedAttributes.Add(new Pkcs9SigningTime(time));
        // ties the signature to this very certificate (ESS signing-certificate-v2)
        var w = new System.Formats.Asn1.AsnWriter(System.Formats.Asn1.AsnEncodingRules.DER);
        using (w.PushSequence()) using (w.PushSequence()) using (w.PushSequence()) w.WriteOctetString(SHA256.HashData(chain[0]));
        signer.SignedAttributes.Add(new AsnEncodedData(new Oid("1.2.840.113549.1.9.16.2.47"), w.Encode()));
        cms.ComputeSignature(signer, true);
        return cms.Encode();
    }
    private static byte[] Outside(byte[] file, long from, long to) { var b = new byte[from + (file.Length - to)]; Buffer.BlockCopy(file, 0, b, 0, (int)from); Buffer.BlockCopy(file, (int)to, b, (int)from, (int)(file.Length - to)); return b; }

    [HttpPost("begin"), ValidateAntiForgeryToken, RequestSizeLimit(MaxPdf + 3_000_000), RequestFormLimits(MultipartBodyLengthLimit = MaxPdf + 3_000_000)]
    public async Task<IActionResult> Begin(IFormFile? pdf, string? chain, string? reason, string? location)
    {
        Tidy();
        if (pdf is null || pdf.Length == 0 || pdf.Length > MaxPdf) return Fail("The PDF didn't arrive. Try again.");
        byte[][] certs; RSA? pub; string name;
        try
        {
            certs = (chain ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries).Take(6).Select(Convert.FromBase64String).ToArray();
            using var c = X509CertificateLoader.LoadCertificate(certs[0]);
            if (c.NotAfter < DateTime.Now) return Fail($"This certificate ran out on {c.NotAfter:dd MMM yyyy}. Use a valid one.");
            pub = c.GetRSAPublicKey(); name = c.GetNameInfo(X509NameType.SimpleName, false);
        }
        catch (Exception ex) when (ex is FormatException or CryptographicException or IndexOutOfRangeException) { return Fail("The certificate couldn't be read from the token."); }
        if (pub is null) return Fail("Only RSA certificates work here. Nearly every Indian DSC token has one.");
        using (pub)
        {
            try
            {
                using var ms = new MemoryStream(); await pdf.CopyToAsync(ms); ms.Position = 0;
                using var doc = PdfReader.Open(ms, PdfDocumentOpenMode.Modify);
                static string Cut(string? s, int n) { s = (s ?? "").Trim(); return s.Length > n ? s[..n] : s; }
                var mark = RandomNumberGenerator.GetBytes(24);
                DigitalSignatureHandler.ForDocument(doc, new RoomSigner(mark, 6000 + certs.Sum(x => x.Length) + pub.KeySize / 8, name), new DigitalSignatureOptions
                {
                    Reason = Cut(reason, 120) is { Length: > 0 } r ? r : "I approve this document", Location = Cut(location, 80), ContactInfo = User.Identity?.Name ?? "",
                    AppName = "Vaikunth Desk · Shashwat Reader", PageIndex = 0, Rectangle = new PdfSharp.Drawing.XRect(0, 0, 0, 0)
                });
                using var output = new MemoryStream(); doc.Save(output); var file = output.ToArray();
                // the room is written as <hex digits>: find it by its mark
                var hex = Convert.ToHexString(mark); var at = file.AsSpan().LastIndexOf(Encoding.ASCII.GetBytes(hex)); if (at < 0) at = file.AsSpan().LastIndexOf(Encoding.ASCII.GetBytes(hex.ToLowerInvariant()));
                if (at < 1 || file[at - 1] != '<') return Fail("The PDF couldn't be prepared for signing.");
                var end = Array.IndexOf(file, (byte)'>', at) + 1;
                var time = DateTime.UtcNow; time = new DateTime(time.Ticks - time.Ticks % TimeSpan.TicksPerSecond, DateTimeKind.Utc);
                var key = new TokenRsa(pub, null);
                try { Cms(Outside(file, at - 1, end), certs, time, key); } catch (CryptographicException) when (key.Asked is not null) { /* expected: there is no signature yet, only the hash to sign */ }
                if (key.Asked is null) return Fail("The PDF couldn't be prepared for signing.");
                Directory.CreateDirectory(Folder); var id = SuiteData.NewToken(18); var path = Path.Combine(Folder, Convert.ToHexString(SHA256.HashData(Encoding.ASCII.GetBytes(id)))[..32] + ".pdf");
                await System.IO.File.WriteAllBytesAsync(path, file);
                Jobs[id] = new Job(User.UserId(), path, certs, time, at - 1, end, DateTime.UtcNow);
                return Json(new { ok = true, id, hash = Convert.ToBase64String(key.Asked) });
            }
            catch (Exception ex) when (ex is not OperationCanceledException) { log.LogWarning(ex, "Token signing: begin failed"); return Fail("The PDF couldn't be signed: " + ex.Message); }
        }
    }

    [HttpPost("finish"), ValidateAntiForgeryToken, RequestSizeLimit(200_000)]
    public async Task<IActionResult> Finish(string? id, string? signature, Guid? documentId)
    {
        if (id is null || !Jobs.TryGetValue(id, out var j) || j.User != User.UserId() || !Jobs.TryRemove(id, out j)) return Fail("This took too long. Sign it again.");
        try
        {
            var made = Convert.FromBase64String(signature ?? ""); var file = await System.IO.File.ReadAllBytesAsync(j.Path);
            using var cert = X509CertificateLoader.LoadCertificate(j.Chain[0]); using var pub = cert.GetRSAPublicKey()!;
            var content = Outside(file, j.From, j.To); var key = new TokenRsa(pub, made); byte[]? cms = null;
            try { cms = Cms(content, j.Chain, j.Time, key); } catch (CryptographicException) when (key.Asked is not null) { /* the signature doesn't fit: said below */ }
            if (cms is null || !pub.VerifyHash(key.Asked!, made, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1)) return Fail("The token's signature doesn't fit its certificate. Take the token out, put it back and try again.");
            var hex = Convert.ToHexString(cms); var room = (int)(j.To - j.From) - 2; if (hex.Length > room) return Fail("The signature didn't fit into the PDF.");
            Encoding.ASCII.GetBytes(hex.PadRight(room, '0')).CopyTo(file, j.From + 1);
            var who = cert.GetNameInfo(X509NameType.SimpleName, false);
            await compliance.AuditAsync(User.TenantId(), User.UserId(), "pdf-dsc", documentId, $"Signed with {who} ({cert.Thumbprint[..12]}), USB token");
            return File(file, "application/pdf");
        }
        catch (Exception ex) when (ex is FormatException or CryptographicException or IOException) { log.LogWarning(ex, "Token signing: finish failed"); return Fail("The PDF couldn't be signed: " + ex.Message); }
        finally { Drop(j.Path); }
    }

    private string HelperPath => config["Pdf:Helper:Path"] is { Length: > 0 } p ? p : Path.Combine(AppContext.BaseDirectory, "SignHelper", "VaikunthSignHelper.exe");
    [HttpGet("helper")]
    public IActionResult Helper(bool ask = false)
    {
        var there = System.IO.File.Exists(HelperPath);
        if (ask) return Json(new { there });
        return there ? PhysicalFile(Path.GetFullPath(HelperPath), "application/vnd.microsoft.portable-executable", "VaikunthSignHelper.exe") : NotFound();
    }
}
