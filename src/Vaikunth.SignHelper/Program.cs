using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json.Nodes;

// Vaikunth Desk sign helper. Shashwat Reader (a web page) can't reach a USB token, so it asks this program on the same computer.
//   GET  /hello              is the helper here?
//   GET  /certs              certificates of this Windows user that can sign now (the token's driver puts them there)
//   POST /begin              { thumb, count, names } asks the person with a normal Windows question; answers a pass for that many signatures
//   POST /sign               { pass, hash } the token signs one 32-byte hash; its own window asks for the PIN
// It listens only on this computer (127.0.0.1), answers only sites the person said yes to, and never sees a PDF or the PIN.

const int Port = 47121;
var allowed = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
var passes = new Dictionary<string, Pass>();
var test = args.Contains("--test-yes");   // for trying it without a screen: every question is answered yes

using var http = new HttpListener();
http.Prefixes.Add($"http://127.0.0.1:{Port}/");
try { http.Start(); }
catch (HttpListenerException) { Console.WriteLine("The sign helper is already running. You can close this window."); if (!Console.IsInputRedirected) Console.ReadKey(); return; }
Console.WriteLine("Vaikunth Desk sign helper is ready.");
Console.WriteLine("Put in your USB token and sign from Shashwat Reader. Keep this window open while you sign.");
Console.WriteLine("Close it when you are done.\n");

while (true)
{
    var c = await http.GetContextAsync();
    try { Serve(c); }
    catch (Exception ex) { try { Answer(c, 200, new JsonObject { ["ok"] = false, ["error"] = Plain(ex) }); } catch (Exception) { /* the page went away */ } }
}

void Serve(HttpListenerContext c)
{
    var q = c.Request; var origin = q.Headers["Origin"] ?? "";
    // a page of another site could point its own name at this computer: only the plain address is answered
    if (q.UserHostName != $"127.0.0.1:{Port}" || !IPAddress.IsLoopback(q.RemoteEndPoint.Address)) { c.Response.StatusCode = 403; c.Response.Close(); return; }
    if (!Uri.TryCreate(origin, UriKind.Absolute, out var site) || (site.Scheme != "https" && !site.IsLoopback && site.Scheme != "http")) { c.Response.StatusCode = 403; c.Response.Close(); return; }
    c.Response.Headers["Access-Control-Allow-Origin"] = origin; c.Response.Headers["Vary"] = "Origin"; c.Response.Headers["Cache-Control"] = "no-store";
    if (q.HttpMethod == "OPTIONS")
    {
        c.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST"; c.Response.Headers["Access-Control-Allow-Headers"] = "Content-Type"; c.Response.Headers["Access-Control-Allow-Private-Network"] = "true"; c.Response.Headers["Access-Control-Max-Age"] = "600";
        c.Response.StatusCode = 204; c.Response.Close(); return;
    }
    var path = q.Url!.AbsolutePath;
    if (path == "/hello") { Answer(c, 200, new JsonObject { ["ok"] = true, ["version"] = 1 }); return; }
    if (!allowed.Contains(origin))
    {
        if (!Ask($"The site\n\n{origin}\n\nwants to use the certificates on this computer to sign PDFs.\n\nIs this your Vaikunth Desk?")) { Answer(c, 200, new JsonObject { ["ok"] = false, ["error"] = "You said no in the sign helper." }); return; }
        allowed.Add(origin);
    }
    if (path == "/certs" && q.HttpMethod == "GET") { Answer(c, 200, new JsonObject { ["ok"] = true, ["certs"] = Certs() }); return; }
    if (q.HttpMethod != "POST" || !(q.ContentType ?? "").StartsWith("application/json")) { Answer(c, 404, new JsonObject { ["ok"] = false }); return; }
    if (q.ContentLength64 is < 0 or > 200_000) { Answer(c, 413, new JsonObject { ["ok"] = false }); return; }
    using var r = new StreamReader(q.InputStream, Encoding.UTF8); var o = JsonNode.Parse(r.ReadToEnd())!.AsObject();
    if (path == "/begin")
    {
        var thumb = (string?)o["thumb"] ?? ""; var count = Math.Clamp((int?)o["count"] ?? 1, 1, 500);
        using var cert = Find(thumb); if (cert is null) { Answer(c, 200, new JsonObject { ["ok"] = false, ["error"] = "The certificate is gone. Is the token still in?" }); return; }
        var names = string.Join("\n", (o["names"] as JsonArray ?? []).Take(8).Select(n => "  " + Clean((string?)n))); if (count > 8) names += $"\n  and {count - 8} more";
        if (!Ask($"Sign {(count == 1 ? "this PDF" : count + " PDFs")} as {cert.GetNameInfo(X509NameType.SimpleName, false)}?\n\n{names}")) { Answer(c, 200, new JsonObject { ["ok"] = false, ["error"] = "You said no in the sign helper." }); return; }
        var id = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        foreach (var old in passes.Where(p => p.Value.Until < DateTime.UtcNow).Select(p => p.Key).ToList()) passes.Remove(old);
        passes[id] = new Pass(origin, thumb, DateTime.UtcNow.AddMinutes(30)) { Left = count };
        Answer(c, 200, new JsonObject { ["ok"] = true, ["pass"] = id }); return;
    }
    if (path == "/sign")
    {
        if (!passes.TryGetValue((string?)o["pass"] ?? "", out var p) || p.Origin != origin || p.Until < DateTime.UtcNow || p.Left <= 0) { Answer(c, 200, new JsonObject { ["ok"] = false, ["error"] = "Start the signing again." }); return; }
        var hash = Convert.FromBase64String((string?)o["hash"] ?? ""); if (hash.Length != 32) { Answer(c, 200, new JsonObject { ["ok"] = false, ["error"] = "That isn't a SHA-256 hash." }); return; }
        using var cert = Find(p.Thumb) ?? throw new CryptographicException("The certificate is gone. Is the token still in?");
        using var key = cert.GetRSAPrivateKey() ?? throw new CryptographicException("This certificate has no RSA key.");
        var made = key.SignHash(hash, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1); p.Left--;
        Console.WriteLine($"{DateTime.Now:HH:mm:ss}  signed as {cert.GetNameInfo(X509NameType.SimpleName, false)}");
        Answer(c, 200, new JsonObject { ["ok"] = true, ["signature"] = Convert.ToBase64String(made) }); return;
    }
    Answer(c, 404, new JsonObject { ["ok"] = false });
}

static void Answer(HttpListenerContext c, int code, JsonObject o)
{
    var b = Encoding.UTF8.GetBytes(o.ToJsonString()); c.Response.StatusCode = code; c.Response.ContentType = "application/json; charset=utf-8"; c.Response.ContentLength64 = b.Length;
    c.Response.OutputStream.Write(b); c.Response.Close();
}
static X509Certificate2? Find(string thumb)
{
    using var s = new X509Store(StoreName.My, StoreLocation.CurrentUser); s.Open(OpenFlags.ReadOnly);
    return s.Certificates.FirstOrDefault(x => x.HasPrivateKey && string.Equals(x.Thumbprint, thumb, StringComparison.OrdinalIgnoreCase));
}
static JsonArray Certs()
{
    var list = new JsonArray(); using var s = new X509Store(StoreName.My, StoreLocation.CurrentUser); s.Open(OpenFlags.ReadOnly);
    foreach (var x in s.Certificates.Where(x => x.HasPrivateKey && x.NotAfter > DateTime.Now && x.NotBefore <= DateTime.Now && x.PublicKey.Oid.Value == "1.2.840.113549.1.1.1").OrderByDescending(x => x.NotAfter))
    {
        // a certificate that says what it is for must allow signatures
        if (x.Extensions.OfType<X509KeyUsageExtension>().FirstOrDefault() is { } u && (u.KeyUsages & (X509KeyUsageFlags.DigitalSignature | X509KeyUsageFlags.NonRepudiation)) == 0) continue;
        var chain = new JsonArray(Convert.ToBase64String(x.RawData));
        using (var ch = new X509Chain()) { ch.ChainPolicy.RevocationMode = X509RevocationMode.NoCheck; ch.ChainPolicy.DisableCertificateDownloads = true; ch.Build(x); foreach (var e in ch.ChainElements.Skip(1).Take(4)) chain.Add((JsonNode?)Convert.ToBase64String(e.Certificate.RawData)); }
        list.Add((JsonNode)new JsonObject { ["thumb"] = x.Thumbprint, ["name"] = x.GetNameInfo(X509NameType.SimpleName, false), ["issuer"] = x.GetNameInfo(X509NameType.SimpleName, true), ["until"] = x.NotAfter.ToString("dd MMM yyyy"), ["chain"] = chain });
    }
    return list;
}
static string Clean(string? s) { s = new string((s ?? "").Where(ch => !char.IsControl(ch)).ToArray()); return s.Length > 70 ? s[..70] + "…" : s; }
static string Plain(Exception ex) => ex is CryptographicException ? "The token didn't sign: " + ex.Message : "The sign helper had a problem: " + ex.Message;
bool Ask(string text)
{
    if (test) { Console.WriteLine(text + "\n-> yes (test)"); return true; }
    if (OperatingSystem.IsWindows()) return Native.MessageBox(IntPtr.Zero, text, "Vaikunth Desk sign helper", 0x4 | 0x20 | 0x100 | 0x40000 | 0x10000) == 6;   // Yes/No, No is the default, on top
    Console.Write(text + "\nType yes: "); return string.Equals(Console.ReadLine()?.Trim(), "yes", StringComparison.OrdinalIgnoreCase);
}

internal sealed record Pass(string Origin, string Thumb, DateTime Until) { public int Left { get; set; } }
internal static partial class Native { [LibraryImport("user32.dll", EntryPoint = "MessageBoxW", StringMarshalling = StringMarshalling.Utf16)] internal static partial int MessageBox(IntPtr owner, string text, string title, uint kind); }
