using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Vaikunth.UI.Speech;

namespace Vaikunth.UI.Controllers;

/// <summary>Server speech (/speech): whether it is set up, and text for a short piece of audio.</summary>
[Authorize]
[Route("speech")]
public sealed class SpeechController(SpeechService speech) : Controller
{
    [HttpGet("status")]
    public IActionResult Status() => Json(new { server = speech.Configured, prefer = speech.PreferServer && speech.Configured });

    /// <summary>Body: 16 kHz, mono, 16-bit little-endian PCM, up to 30 seconds.</summary>
    [HttpPost("transcribe")]
    [RequestSizeLimit(1_200_000)]
    public async Task<IActionResult> Transcribe(string? lang, CancellationToken ct)
    {
        if (!speech.Configured) return StatusCode(503, new { ok = false, error = "Server speech isn't set up. " + speech.Problem });
        using var ms = new MemoryStream();
        await Request.Body.CopyToAsync(ms, ct);
        if (ms.Length < 3200) return Json(new { ok = true, text = "" });     // under 0.1 s
        try { return Json(new { ok = true, text = await speech.TranscribeAsync(ms.ToArray(), lang, ct) }); }
        catch (OperationCanceledException) { throw; }
        catch (Exception x) { return StatusCode(500, new { ok = false, error = x.Message }); }
    }
}
