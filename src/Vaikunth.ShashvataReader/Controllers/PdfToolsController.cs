using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;
using PdfSharp.Pdf.Signatures;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;
using Vaikunth.UI.Infrastructure;

namespace Vaikunth.ShashvataReader.Controllers;

/// <summary>
/// Shashwat Reader's server tools, for what a browser can't do on its own:
/// - passwords and permissions (AES-256) and taking a password off, with PDFsharp (MIT);
/// - digital signatures (PAdES-style PKCS#7, SHA-256) with a .pfx / .p12 certificate the person uploads, or the company's
///   certificate when one is set in appsettings (Pdf:Dsc). A USB token can't be reached from a web page;
/// - translate and the AI assistant (summary, questions), each through a service you set up in appsettings (Pdf:Translate,
///   Pdf:Ai). Both are off until set; the browser then says so, and the summary falls back to one made on the computer;
/// - Send for signature: signers from the same company, in order or all at once, told in their Inbox (and by email when
///   email is set up), with an audit trail kept in the file and in the company's audit log.
/// Nothing is kept on the server apart from the Reader file itself.
/// </summary>
[Area("reader"), Authorize, Route("reader/tools")]
public sealed class PdfToolsController(IConfiguration config, IDocumentService documents, IUserService users, IMailService mail,
    IAppEmailSender email, IComplianceService compliance, ILogger<PdfToolsController> log) : Controller
{
    private const long MaxPdf = 520L * 1024 * 1024; // room for Storage:MaxFileMb up to 500
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMinutes(3) };

    private string Cfg(string key) => (config[key] ?? "").Trim();
    private bool AiOn => Cfg("Pdf:Ai:Url").Length > 0;
    private bool TranslateOn => Cfg("Pdf:Translate:Url").Length > 0;
    private bool CompanyCertOn => Cfg("Pdf:Dsc:CompanyPfxPath").Length > 0;

    public override void OnActionExecuting(Microsoft.AspNetCore.Mvc.Filters.ActionExecutingContext context)
    {
        if (User.IsSuperAdmin() || !User.Apps().Has(SuiteApp.Reader)) context.Result = StatusCode(403, "Shashwat Reader isn't on your plan.");
        base.OnActionExecuting(context);
    }

    private static JsonResult Fail(string message, bool setup = false) => new(new { ok = false, error = message, setup });

    private static async Task<byte[]?> ReadFile(IFormFile? file, long max)
    {
        if (file is null || file.Length == 0 || file.Length > max) return null;
        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        return ms.ToArray();
    }

    /// <summary>Which of the tools that need setting up are switched on.</summary>
    [HttpGet("config")]
    public IActionResult Settings() => Json(new
    {
        ok = true, ai = AiOn, translate = TranslateOn, companyCert = CompanyCertOn,
        companyCertName = CompanyCertOn ? CompanyCertName() : null, email = email.IsConfigured
    });

    // ------------------------------------------------------------------ password and permissions

    /// <summary>A copy of the PDF locked with a password (AES-256), with what people may do with it.</summary>
    [HttpPost("protect"), ValidateAntiForgeryToken, RequestSizeLimit(MaxPdf + 1_000_000), RequestFormLimits(MultipartBodyLengthLimit = MaxPdf + 1_000_000)]
    public async Task<IActionResult> Protect(IFormFile? pdf, string? userPassword, string? ownerPassword, bool print = true, bool copy = true, bool edit = false, bool comment = true)
    {
        var bytes = await ReadFile(pdf, MaxPdf);
        if (bytes is null) return Fail("The PDF didn't arrive. Try again.");
        var user = userPassword ?? "";
        if (user.Length < 4) return Fail("Use a password of at least 4 characters.");
        if (user.Length > 120) return Fail("Keep the password under 120 characters.");
        var owner = string.IsNullOrEmpty(ownerPassword) ? Convert.ToHexString(RandomNumberGenerator.GetBytes(16)) : ownerPassword;
        if (owner == user && (!print || !copy || !edit)) return Fail("The permissions password must be different from the opening password, or the limits do nothing.");
        try
        {
            using var input = new MemoryStream(bytes);
            using var doc = PdfReader.Open(input, PdfDocumentOpenMode.Modify);
            doc.SecuritySettings.UserPassword = user;
            doc.SecuritySettings.OwnerPassword = owner;
            doc.SecurityHandler.SetEncryptionToV5();
            var s = doc.SecuritySettings;
            s.PermitPrint = print; s.PermitFullQualityPrint = print;
            s.PermitExtractContent = copy;
            s.PermitModifyDocument = edit; s.PermitAssembleDocument = edit;
            s.PermitAnnotations = comment || edit; s.PermitFormsFill = true;
            using var output = new MemoryStream();
            doc.Save(output);
            return File(output.ToArray(), "application/pdf");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            log.LogWarning(ex, "Reader protect failed");
            return Fail("This PDF couldn't be locked: " + ex.Message);
        }
    }

    /// <summary>The same PDF without its password (the person typed the password to open it).</summary>
    [HttpPost("unlock"), ValidateAntiForgeryToken, RequestSizeLimit(MaxPdf + 1_000_000), RequestFormLimits(MultipartBodyLengthLimit = MaxPdf + 1_000_000)]
    public async Task<IActionResult> Unlock(IFormFile? pdf, string? password)
    {
        var bytes = await ReadFile(pdf, MaxPdf);
        if (bytes is null) return Fail("The PDF didn't arrive. Try again.");
        try
        {
            using var input = new MemoryStream(bytes);
            using var doc = PdfReader.Open(input, password ?? "", PdfDocumentOpenMode.Modify);
            doc.SecurityHandler.SetEncryptionToNoneAndResetPasswords();
            using var output = new MemoryStream();
            doc.Save(output);
            return File(output.ToArray(), "application/pdf");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            log.LogInformation(ex, "Reader unlock refused");
            return Fail(ex.Message.Contains("owner", StringComparison.OrdinalIgnoreCase) ? "That password only opens the PDF. To take the lock off, type the permissions (owner) password."
                : ex.Message.Contains("password", StringComparison.OrdinalIgnoreCase) ? "That password isn't right." : "The lock couldn't be taken off: " + ex.Message);
        }
    }

    // ------------------------------------------------------------------ digital signature (DSC)

    private X509Certificate2? LoadCompanyCert()
    {
        var path = Cfg("Pdf:Dsc:CompanyPfxPath");
        if (path.Length == 0 || !System.IO.File.Exists(path)) return null;
        return X509CertificateLoader.LoadPkcs12FromFile(path, config["Pdf:Dsc:CompanyPfxPassword"] ?? "", X509KeyStorageFlags.EphemeralKeySet);
    }

    private string? CompanyCertName()
    {
        try { using var c = LoadCompanyCert(); return c?.GetNameInfo(X509NameType.SimpleName, false); }
        catch { return null; }
    }

    private static object CertView(X509Certificate2 c) => new
    {
        name = c.GetNameInfo(X509NameType.SimpleName, false), issuer = c.GetNameInfo(X509NameType.SimpleName, true),
        org = c.Subject, validFrom = c.NotBefore.ToString("dd MMM yyyy"), validTo = c.NotAfter.ToString("dd MMM yyyy"),
        expired = c.NotAfter < DateTime.Now, notYet = c.NotBefore > DateTime.Now, hasKey = c.HasPrivateKey
    };

    private static X509Certificate2? LoadPfx(byte[] pfx, string? password, out string? why)
    {
        why = null;
        try
        {
            var c = X509CertificateLoader.LoadPkcs12(pfx, password ?? "", X509KeyStorageFlags.EphemeralKeySet);
            if (!c.HasPrivateKey) { why = "This certificate file has no private key, so it can't sign. Export it again with the private key."; c.Dispose(); return null; }
            return c;
        }
        catch (CryptographicException) { why = "The certificate password isn't right, or the file isn't a .pfx / .p12 certificate."; return null; }
    }

    /// <summary>Reads a certificate so the person can see whose it is before signing.</summary>
    [HttpPost("certinfo"), ValidateAntiForgeryToken, RequestSizeLimit(2_000_000)]
    public async Task<IActionResult> CertInfo(IFormFile? pfx, string? password, bool company = false)
    {
        if (company)
        {
            try { using var cc = LoadCompanyCert(); return cc is null ? Fail("No company certificate is set up.", true) : Json(new { ok = true, cert = CertView(cc) }); }
            catch (Exception ex) { return Fail("The company certificate couldn't be read: " + ex.Message, true); }
        }
        var bytes = await ReadFile(pfx, 1_000_000);
        if (bytes is null) return Fail("Pick your .pfx or .p12 certificate file.");
        using var c = LoadPfx(bytes, password, out var why);
        return c is null ? Fail(why!) : Json(new { ok = true, cert = CertView(c) });
    }

    /// <summary>Signs the PDF with the certificate (SHA-256, whole document). Answers the signed PDF.</summary>
    [HttpPost("dsc"), ValidateAntiForgeryToken, RequestSizeLimit(MaxPdf + 3_000_000), RequestFormLimits(MultipartBodyLengthLimit = MaxPdf + 3_000_000)]
    public async Task<IActionResult> Dsc(IFormFile? pdf, IFormFile? pfx, string? password, bool company = false, string? reason = null, string? location = null, Guid? documentId = null)
    {
        var bytes = await ReadFile(pdf, MaxPdf);
        if (bytes is null) return Fail("The PDF didn't arrive. Try again.");
        X509Certificate2? cert;
        if (company)
        {
            try { cert = LoadCompanyCert(); } catch (Exception ex) { return Fail("The company certificate couldn't be read: " + ex.Message, true); }
            if (cert is null) return Fail("No company certificate is set up.", true);
        }
        else
        {
            var pfxBytes = await ReadFile(pfx, 1_000_000);
            if (pfxBytes is null) return Fail("Pick your .pfx or .p12 certificate file.");
            cert = LoadPfx(pfxBytes, password, out var why);
            if (cert is null) return Fail(why!);
        }
        using (cert)
        {
            if (cert.NotAfter < DateTime.Now) return Fail($"This certificate ran out on {cert.NotAfter:dd MMM yyyy}. Use a valid one.");
            try
            {
                using var input = new MemoryStream(bytes);
                using var doc = PdfReader.Open(input, PdfDocumentOpenMode.Modify);
                var tsa = Cfg("Pdf:Dsc:TimestampUrl");
                var options = new DigitalSignatureOptions
                {
                    Reason = string.IsNullOrWhiteSpace(reason) ? "I approve this document" : reason.Trim()[..Math.Min(reason.Trim().Length, 120)],
                    Location = (location ?? "").Trim()[..Math.Min((location ?? "").Trim().Length, 80)],
                    ContactInfo = User.Identity?.Name ?? "",
                    AppName = "Vaikunth Desk · Shashwat Reader",
                    PageIndex = 0,
                    Rectangle = new PdfSharp.Drawing.XRect(0, 0, 0, 0)   // the visible stamp is drawn into the page by the browser
                };
                DigitalSignatureHandler.ForDocument(doc, new PdfSharpDefaultSigner(cert, PdfMessageDigestType.SHA256, tsa.Length > 0 ? new Uri(tsa) : null), options);
                using var output = new MemoryStream();
                doc.Save(output);
                await compliance.AuditAsync(User.TenantId(), User.UserId(), "pdf-dsc", documentId, $"Signed with {cert.GetNameInfo(X509NameType.SimpleName, false)} ({cert.Thumbprint[..12]})");
                return File(output.ToArray(), "application/pdf");
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogWarning(ex, "Reader DSC failed");
                return Fail("The PDF couldn't be signed: " + ex.Message);
            }
        }
    }

    // ------------------------------------------------------------------ translate and AI

    public sealed class TranslateRequest { public string Text { get; set; } = ""; public string From { get; set; } = "auto"; public string To { get; set; } = "hi"; }

    /// <summary>Translates text through a LibreTranslate-style service (Pdf:Translate:Url, e.g. http://localhost:5000/translate).</summary>
    [HttpPost("translate"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Translate([FromBody] TranslateRequest r, CancellationToken ct)
    {
        if (!TranslateOn) return Fail("Translate isn't set up yet. Your admin can switch it on by pointing Pdf:Translate:Url in appsettings to a translation server (for example a LibreTranslate server you run yourself).", true);
        var text = (r?.Text ?? "").Trim();
        if (text.Length == 0) return Fail("There's no text to translate on these pages. If they are scanned, run Make searchable (OCR) first.");
        if (text.Length > 20000) text = text[..20000];
        try
        {
            var body = new Dictionary<string, string> { ["q"] = text, ["source"] = string.IsNullOrWhiteSpace(r!.From) ? "auto" : r.From, ["target"] = r.To, ["format"] = "text" };
            var key = Cfg("Pdf:Translate:ApiKey"); if (key.Length > 0) body["api_key"] = key;
            using var res = await Http.PostAsync(Cfg("Pdf:Translate:Url"), new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json"), ct);
            var json = await res.Content.ReadAsStringAsync(ct);
            if (!res.IsSuccessStatusCode) return Fail($"The translation server said no ({(int)res.StatusCode}). {Short(json)}");
            var node = JsonNode.Parse(json);
            var outText = node?["translatedText"]?.GetValue<string>() ?? "";
            return Json(new { ok = true, text = outText });
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return Fail("The translation server couldn't be reached: " + ex.Message);
        }
    }

    public sealed class AiRequest { public string Mode { get; set; } = "summary"; public string Text { get; set; } = ""; public string? Question { get; set; } public string? Length { get; set; } }

    /// <summary>Summary or an answer about the PDF, from an OpenAI-compatible chat service (Pdf:Ai:Url, Model, ApiKey):
    /// OpenAI, Azure OpenAI, or Ollama / LM Studio on your own server.</summary>
    [HttpPost("ai"), ValidateAntiForgeryToken, RequestSizeLimit(4_000_000)]
    public async Task<IActionResult> Ai([FromBody] AiRequest r, CancellationToken ct)
    {
        if (!AiOn) return Fail("The AI assistant isn't set up yet. Your admin can switch it on in appsettings (Pdf:Ai:Url, Model and ApiKey), for example with Ollama on your own server so documents never leave it.", true);
        var text = (r?.Text ?? "").Trim();
        if (text.Length == 0) return Fail("There's no text in this PDF to read. If it is scanned, run Make searchable (OCR) first.");
        var max = int.TryParse(config["Pdf:Ai:MaxChars"], out var m) && m > 1000 ? m : 60000;
        if (text.Length > max) text = text[..max];
        string ask;
        if (r!.Mode == "ask")
        {
            var q = (r.Question ?? "").Trim();
            if (q.Length == 0) return Fail("Type your question.");
            ask = "Answer the question using only the document below. Say which page the answer is on, like (page 3). If the document doesn't say, answer that it doesn't.\n\nQuestion: " + q[..Math.Min(q.Length, 1000)];
        }
        else
            ask = r.Length switch
            {
                "points" => "List the key points of the document below as short bullet points (at most 10), each with its page, like (page 3).",
                "long" => "Write a clear summary of the document below in 3 to 5 short paragraphs, then list any dates, amounts and names that matter.",
                _ => "Summarise the document below in 4 to 6 sentences of plain English."
            };
        try
        {
            var body = new JsonObject
            {
                ["model"] = Cfg("Pdf:Ai:Model").Length > 0 ? Cfg("Pdf:Ai:Model") : "llama3.1",
                ["temperature"] = 0.2,
                ["messages"] = new JsonArray(
                    new JsonObject { ["role"] = "system", ["content"] = "You help people read PDF documents in an office suite. Be accurate and brief. The document text has [Page N] markers." },
                    new JsonObject { ["role"] = "user", ["content"] = ask + "\n\n--- DOCUMENT ---\n" + text })
            };
            using var req = new HttpRequestMessage(HttpMethod.Post, Cfg("Pdf:Ai:Url")) { Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json") };
            var key = Cfg("Pdf:Ai:ApiKey");
            if (key.Length > 0)
            {
                if (Cfg("Pdf:Ai:Url").Contains(".azure.com", StringComparison.OrdinalIgnoreCase)) req.Headers.Add("api-key", key);
                else req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
            }
            using var res = await Http.SendAsync(req, ct);
            var json = await res.Content.ReadAsStringAsync(ct);
            if (!res.IsSuccessStatusCode) return Fail($"The AI service said no ({(int)res.StatusCode}). {Short(json)}");
            var answer = JsonNode.Parse(json)?["choices"]?[0]?["message"]?["content"]?.GetValue<string>() ?? "";
            await compliance.AuditAsync(User.TenantId(), User.UserId(), "pdf-ai", null, r.Mode == "ask" ? "Asked a question about a PDF" : "Summarised a PDF");
            return Json(new { ok = true, text = answer.Trim() });
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException)
        {
            return Fail("The AI service couldn't be reached: " + ex.Message);
        }
    }

    private static string Short(string s) => s.Length > 200 ? s[..200] : s;

    // ------------------------------------------------------------------ send for signature

    /// <summary>The company's people, to pick signers from.</summary>
    [HttpGet("people")]
    public async Task<IActionResult> People()
    {
        var list = (await users.ListForTenantAsync(User.TenantId())).Where(p => p.IsActive && !p.IsInvited)
            .OrderBy(p => p.DisplayName).Select(p => new { id = p.UserId, name = p.DisplayName, email = p.Email, me = p.UserId == User.UserId() });
        return Json(new { ok = true, people = list });
    }

    public sealed class SignerIn { public Guid UserId { get; set; } }
    public sealed class SignFlowRequest
    {
        public Guid DocumentId { get; set; }
        /// <summary>start | signed | decline | cancel | remind</summary>
        public string Action { get; set; } = "";
        public List<SignerIn> Signers { get; set; } = new();
        public bool Ordered { get; set; } = true;
        public string? Message { get; set; }
        public string? Reason { get; set; }
        public string? Due { get; set; }
    }

    private string Ip => HttpContext.Connection.RemoteIpAddress?.ToString() ?? "";
    private static string Now => DateTime.UtcNow.ToString("o");

    private static JsonObject AuditEntry(string who, string what, string ip) => new() { ["at"] = Now, ["who"] = who, ["what"] = what, ["ip"] = ip };

    /// <summary>Starts, moves on, declines or cancels a signing round. The round lives in the Reader file as "signflow".</summary>
    [HttpPost("signflow"), ValidateAntiForgeryToken]
    public async Task<IActionResult> SignFlow([FromBody] SignFlowRequest r)
    {
        if (r is null || r.DocumentId == Guid.Empty) return Fail("Save the file first.");
        var tenant = User.TenantId(); var me = User.UserId(); var myName = User.DisplayName();
        var doc = await documents.GetAsync(tenant, me, r.DocumentId);
        if (doc is null || doc.App != SuiteApp.Reader) return Fail("This file isn't there any more, or you can't open it.");
        JsonObject content;
        try { content = JsonNode.Parse(string.IsNullOrEmpty(doc.Content) ? "{}" : doc.Content) as JsonObject ?? new JsonObject(); }
        catch (JsonException) { return Fail("The file's content couldn't be read."); }
        if (content["pdf"] is null) return Fail("Open a PDF in this file first.");
        var flow = content["signflow"] as JsonObject;
        var link = $"{Request.Scheme}://{Request.Host}/reader/editor?id={r.DocumentId}";
        string toast;

        switch (r.Action)
        {
            case "start":
            {
                if (flow is not null && (string?)flow["status"] == "out") return Fail("This PDF is already out for signature. Cancel that round first.");
                var people = (await users.ListForTenantAsync(tenant)).Where(p => p.IsActive).ToDictionary(p => p.UserId);
                var picked = r.Signers.Select(s => s.UserId).Distinct().ToList();
                if (picked.Count == 0) return Fail("Add at least one person to sign.");
                if (picked.Count > 20) return Fail("A round can have 20 signers at most.");
                if (picked.Any(id => !people.ContainsKey(id))) return Fail("Signers must be active people in your company.");
                var signers = new JsonArray();
                var k = 0;
                foreach (var id in picked)
                {
                    var p = people[id];
                    if (!await documents.ShareAsync(tenant, me, r.DocumentId, id, true)) return Fail($"This file couldn't be shared with {p.DisplayName}. Only its owner (or someone who may edit it) can send it.");
                    signers.Add(new JsonObject { ["userId"] = id.ToString(), ["name"] = p.DisplayName, ["email"] = p.Email, ["order"] = ++k, ["status"] = "waiting" });
                }
                flow = new JsonObject
                {
                    ["id"] = Guid.NewGuid().ToString("N")[..12], ["status"] = "out", ["ordered"] = r.Ordered, ["at"] = Now,
                    ["by"] = new JsonObject { ["userId"] = me.ToString(), ["name"] = myName, ["email"] = User.Identity?.Name ?? "" },
                    ["message"] = (r.Message ?? "").Trim() is var msg && msg.Length > 1000 ? msg[..1000] : (r.Message ?? "").Trim(),
                    ["due"] = r.Due, ["signers"] = signers,
                    ["audit"] = new JsonArray(AuditEntry(myName, $"Sent for signature to {string.Join(", ", signers.Select(s => (string?)s!["name"]))}" + (r.Ordered ? ", in this order" : ""), Ip))
                };
                var first = await NotifyNext(flow, doc.Title, link);
                toast = $"Sent. {first} {(first.Contains(',') ? "have" : "has")} it in their Inbox now.";
                break;
            }
            case "signed":
            case "decline":
            {
                if (flow is null || (string?)flow["status"] != "out") return Fail("This PDF isn't waiting for signatures.");
                var mine = (flow["signers"] as JsonArray)?.OfType<JsonObject>().FirstOrDefault(s => (string?)s["userId"] == me.ToString() && (string?)s["status"] == "sent");
                if (mine is null) return Fail("It isn't your turn to sign this PDF, or you have signed already.");
                if (r.Action == "signed")
                {
                    mine["status"] = "signed"; mine["at"] = Now; mine["ip"] = Ip;
                    ((JsonArray)flow["audit"]!).Add(AuditEntry(myName, "Signed", Ip));
                    var left = ((JsonArray)flow["signers"]!).OfType<JsonObject>().Count(s => (string?)s["status"] != "signed");
                    if (left == 0)
                    {
                        flow["status"] = "done"; flow["doneAt"] = Now;
                        ((JsonArray)flow["audit"]!).Add(AuditEntry("Vaikunth Desk", "Everyone has signed. Completed.", ""));
                        await Tell(flow["by"]!, $"Signed by everyone: {doc.Title}", $"<p>Everyone has signed <b>{H(doc.Title)}</b>.</p><p><a href=\"{link}\">Open the signed PDF</a>. Download it to get the PDF with the signatures and the audit trail page.</p>", link);
                        toast = "Signed. That was the last signature, so the PDF is complete and its sender has been told.";
                    }
                    else
                    {
                        var next = await NotifyNext(flow, doc.Title, link);
                        toast = next.Length > 0 ? $"Signed. {next} is next and has been told." : "Signed. Thank you.";
                    }
                }
                else
                {
                    var why = (r.Reason ?? "").Trim(); if (why.Length > 500) why = why[..500];
                    mine["status"] = "declined"; mine["at"] = Now; mine["ip"] = Ip; mine["reason"] = why;
                    flow["status"] = "declined";
                    ((JsonArray)flow["audit"]!).Add(AuditEntry(myName, "Declined to sign" + (why.Length > 0 ? ": " + why : ""), Ip));
                    await Tell(flow["by"]!, $"{myName} declined to sign: {doc.Title}", $"<p><b>{H(myName)}</b> declined to sign <b>{H(doc.Title)}</b>.</p>" + (why.Length > 0 ? $"<blockquote>{H(why)}</blockquote>" : "") + $"<p><a href=\"{link}\">Open the PDF</a></p>", link);
                    toast = "You declined. The sender has been told.";
                }
                break;
            }
            case "cancel":
            case "remind":
            {
                if (flow is null || (string?)flow["status"] != "out") return Fail("This PDF isn't waiting for signatures.");
                if ((string?)flow["by"]?["userId"] != me.ToString()) return Fail("Only the person who sent it can do that.");
                if (r.Action == "cancel")
                {
                    flow["status"] = "cancelled";
                    ((JsonArray)flow["audit"]!).Add(AuditEntry(myName, "Cancelled the signing round", Ip));
                    toast = "Signing round cancelled.";
                }
                else
                {
                    var waiting = ((JsonArray)flow["signers"]!).OfType<JsonObject>().Where(s => (string?)s["status"] == "sent").ToList();
                    foreach (var s in waiting) await Tell(s, $"Reminder: please sign {doc.Title}", SignHtml(flow, doc.Title, link, true), link);
                    ((JsonArray)flow["audit"]!).Add(AuditEntry(myName, "Sent a reminder to " + string.Join(", ", waiting.Select(s => (string?)s["name"])), Ip));
                    toast = waiting.Count == 0 ? "Nobody is waiting to sign." : "Reminder sent.";
                }
                break;
            }
            default: return Fail("Unknown action.");
        }

        content["signflow"] = flow;
        var saved = await documents.SaveAsync(tenant, me, new DocumentSave { DocumentId = r.DocumentId, App = SuiteApp.Reader, Title = doc.Title, Content = content.ToJsonString() });
        if (!saved.Succeeded) return Fail(saved.Error ?? "The file couldn't be saved.");
        await compliance.AuditAsync(tenant, me, "pdf-sign-" + r.Action, r.DocumentId, toast.Length > 400 ? toast[..400] : toast);
        return Json(new { ok = true, message = toast, signflow = flow });
    }

    private static string H(string? s) => WebUtility.HtmlEncode(s ?? "");

    private static string SignHtml(JsonObject flow, string title, string link, bool reminder)
    {
        var by = (string?)flow["by"]?["name"] ?? "Someone";
        var msg = (string?)flow["message"] ?? "";
        var due = (string?)flow["due"];
        return $"<p>{(reminder ? "A reminder: " : "")}<b>{H(by)}</b> asks you to sign <b>{H(title)}</b>.</p>" +
               (msg.Length > 0 ? $"<blockquote>{H(msg)}</blockquote>" : "") +
               (string.IsNullOrEmpty(due) ? "" : $"<p>Please sign by {H(due)}.</p>") +
               $"<p><a href=\"{link}\">Open the PDF and sign</a></p><p style=\"color:#6b6f8f;font-size:12px\">Press Sign now at the top of the PDF, put your signature where it goes, then press Finish signing.</p>";
    }

    /// <summary>Tells the next signer (or, when the order doesn't matter, everyone still waiting). Answers their names.</summary>
    private async Task<string> NotifyNext(JsonObject flow, string title, string link)
    {
        var signers = ((JsonArray)flow["signers"]!).OfType<JsonObject>().OrderBy(s => (int?)s["order"] ?? 0).ToList();
        var todo = signers.Where(s => (string?)s["status"] == "waiting").ToList();
        if ((bool?)flow["ordered"] ?? true)
        {
            if (signers.Any(s => (string?)s["status"] == "sent")) return "";
            todo = todo.Take(1).ToList();
        }
        foreach (var s in todo)
        {
            s["status"] = "sent"; s["sentAt"] = Now;
            await Tell(s, $"Please sign: {title}", SignHtml(flow, title, link, false), link);
            ((JsonArray)flow["audit"]!).Add(AuditEntry("Vaikunth Desk", $"Asked {(string?)s["name"]} to sign (Inbox{(email.IsConfigured ? " and email" : "")})", ""));
        }
        return string.Join(", ", todo.Select(s => (string?)s["name"]));
    }

    /// <summary>An Inbox message from the signed-in person, and an email too when email is set up.</summary>
    private async Task Tell(JsonNode person, string subject, string html, string link)
    {
        if (!Guid.TryParse((string?)person["userId"], out var userId)) return;
        var to = (string?)person["email"] ?? "";
        try
        {
            if (userId != User.UserId())
                await mail.SaveAsync(User.TenantId(), User.UserId(), new MailSend { ToText = to, Subject = subject, BodyHtml = html, Recipients = [userId] });
        }
        catch (Exception ex) { log.LogWarning(ex, "Sign request Inbox message failed"); }
        if (email.IsConfigured && to.Length > 0)
            await email.SendAsync(to, subject, $"<div style=\"font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.55;color:#1d1f3a\">{html}</div>");
    }
}
