using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Whisper.net;

namespace Vaikunth.UI.Speech;

/// <summary>
/// Speech to text on this server with Whisper (whisper.cpp through Whisper.net, both MIT), so dictation, subtitles and
/// the presenter coach work in every browser and no audio leaves the company's own server. Off until the admin sets
/// Speech:ModelPath to a downloaded ggml model file (see SPEECH-SETUP.md). The model loads once, on first use.
/// </summary>
public sealed class SpeechService(IConfiguration config, ILogger<SpeechService> log) : IDisposable
{
    private readonly object gate = new();
    private WhisperFactory? factory;
    private string? failed;
    private SemaphoreSlim? slots;

    public string? ModelPath => config["Speech:ModelPath"] is { Length: > 0 } p ? Path.GetFullPath(p) : null;
    public bool Configured => ModelPath is { } p && File.Exists(p) && failed is null;
    /// <summary>When true the browsers use this server even where they have their own speech (keeps audio in-house).</summary>
    public bool PreferServer => config.GetValue("Speech:PreferServer", false);
    public string? Problem => ModelPath is null ? "Speech:ModelPath is not set." : !File.Exists(ModelPath) ? "The model file was not found at " + ModelPath + "." : failed;

    private WhisperFactory Factory()
    {
        if (factory is not null) return factory;
        lock (gate)
        {
            if (factory is not null) return factory;
            try
            {
                factory = WhisperFactory.FromPath(ModelPath!);
                slots = new SemaphoreSlim(Math.Max(1, config.GetValue("Speech:MaxParallel", 2)));
                log.LogInformation("Speech model loaded from {Path}", ModelPath);
                return factory;
            }
            catch (Exception x) { failed = "The speech model couldn't be loaded: " + x.Message; log.LogError(x, "Speech model failed to load"); throw; }
        }
    }

    /// <summary>Text for up to 30 seconds of 16 kHz mono 16-bit audio.</summary>
    public async Task<string> TranscribeAsync(byte[] pcm16, string? language, CancellationToken ct)
    {
        var f = Factory();
        var samples = new float[pcm16.Length / 2];
        for (var i = 0; i < samples.Length; i++) samples[i] = (short)(pcm16[2 * i] | (pcm16[2 * i + 1] << 8)) / 32768f;
        var lang = string.IsNullOrWhiteSpace(language) ? "auto" : language.Split('-')[0].ToLowerInvariant();
        await slots!.WaitAsync(ct);
        try
        {
            var b = f.CreateBuilder().WithLanguage(lang).WithThreads(Math.Max(1, config.GetValue("Speech:Threads", Math.Min(8, Environment.ProcessorCount))));
            using var p = b.Build();
            var text = new System.Text.StringBuilder();
            await foreach (var seg in p.ProcessAsync(samples, ct)) text.Append(seg.Text);
            var t = text.ToString().Trim();
            // whisper writes these for silence or music; they are not words
            return t is "[BLANK_AUDIO]" or "(silence)" or "[Music]" or "[MUSIC]" ? "" : t;
        }
        finally { slots.Release(); }
    }

    public void Dispose() { factory?.Dispose(); slots?.Dispose(); }
}
