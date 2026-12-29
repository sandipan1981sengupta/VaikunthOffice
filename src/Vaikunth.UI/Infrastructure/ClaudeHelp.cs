using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using Anthropic;
using Anthropic.Exceptions;
using Anthropic.Models.Beta.Messages;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.UI.Infrastructure;

/// <summary>A picture sent with a question: its type (image/png, image/jpeg, image/webp or image/gif) and its bytes.</summary>
public sealed record ClaudeImage(string Mime, byte[] Bytes);

/// <summary>One question for the AI.</summary>
public sealed class ClaudeAsk
{
    /// <summary>The company that asks. Its switch must be on, and the cost counts towards its month.</summary>
    public required Guid TenantId { get; init; }
    public string System { get; init; } = "";
    public string Text { get; init; } = "";
    public IReadOnlyList<ClaudeImage> Images { get; init; } = [];
    /// <summary>A JSON schema (as text). When set, <see cref="ClaudeReply.Text"/> is JSON that follows it.
    /// Every object in it needs "additionalProperties": false and a "required" list.</summary>
    public string? JsonSchema { get; init; }
    public int MaxTokens { get; init; } = 16000;
    /// <summary>low, medium, high, xhigh or max: how hard it thinks. More costs more.</summary>
    public string Effort { get; init; } = "medium";
}

public sealed record ClaudeReply(bool Ok, string Text, string Error, int InTokens, int OutTokens);

/// <summary>What one company has set and used. Kept in the company's own folder (Suite/ai.json).</summary>
public sealed class AiHelpState
{
    public bool On { get; set; }
    public string ByName { get; set; } = "";
    public DateTime? ChangedUtc { get; set; }
    /// <summary>"2026-12" and what was used in that month.</summary>
    public Dictionary<string, AiHelpMonth> Months { get; set; } = [];
}
public sealed class AiHelpMonth { public int Asks { get; set; } public long InTokens { get; set; } public long OutTokens { get; set; } public decimal Rupees { get; set; } }

/// <summary>
/// The suite's one door to Claude, the AI made by Anthropic. Every app that offers AI uses this: one key and one switch.
/// - The key is on the server only: Claude:ApiKey in appsettings.Local.json. It is never sent to a page.
/// - The switch is per company and off until its admin turns it on (AI help in the left menu, /ai).
/// Other settings: Claude:Model (claude-opus-5-6), Claude:RupeesPerDollar (93), Claude:DollarsPerMillionIn and
/// Claude:DollarsPerMillionOut (known for the models below), Claude:MonthlyRupeesPerCompany (2000; 0 = no limit).
/// </summary>
public interface IClaudeHelp
{
    /// <summary>True when the server has a key.</summary>
    bool HasKey { get; }
    string Model { get; }
    /// <summary>True when the server has a key and this company's admin has switched AI help on.</summary>
    Task<bool> OnAsync(Guid tenantId);
    /// <summary>About what a question costs, in rupees.</summary>
    decimal Rupees(int inTokens, int outTokens);
    /// <summary>The most one company may use in a month, in rupees. 0 = no limit.</summary>
    decimal MonthlyLimit { get; }
    /// <summary>What is left of this month's limit, in rupees. Null = no limit. Check it before a job of many questions.</summary>
    Task<decimal?> LeftAsync(Guid tenantId);
    Task<AiHelpState> StateAsync(Guid tenantId);
    Task SwitchAsync(Guid tenantId, bool on, string byName);
    /// <summary>Asks, and answers with plain words to show when it can't. Never throws, except when <paramref name="ct"/> stops it.</summary>
    Task<ClaudeReply> AskAsync(ClaudeAsk ask, CancellationToken ct);
}

public sealed class ClaudeHelp(IConfiguration config, SuiteData data, ILogger<ClaudeHelp> log) : IClaudeHelp
{
    // dollars for a million tokens in and out (platform.claude.com, 29 Dec 2026)
    private static readonly (string Model, decimal In, decimal Out)[] Prices =
    [
        ("claude-fable-5-2", 8m, 40m), ("claude-opus-5-6", 4m, 20m), ("claude-opus-5-5", 4m, 20m), ("claude-opus-", 5m, 25m),
        ("claude-sonnet-5", 2m, 10m), ("claude-sonnet-", 3m, 15m), ("claude-haiku-5-5", 0.10m, 0.50m), ("claude-haiku-", 1m, 5m)
    ];
    private readonly ConcurrentDictionary<string, AnthropicClient> _clients = new();

    private string Cfg(string key) => (config["Claude:" + key] ?? "").Trim();
    private decimal Num(string key, decimal fallback) =>
        decimal.TryParse(Cfg(key), NumberStyles.Number, CultureInfo.InvariantCulture, out var v) && v >= 0 ? v : fallback;

    public bool HasKey => Cfg("ApiKey").Length > 0;
    public string Model => Cfg("Model") is { Length: > 0 } m ? m : "claude-opus-5-6";
    public decimal MonthlyLimit => Num("MonthlyRupeesPerCompany", 2000m);

    private static string PathOf(Guid tenant) => SuiteData.ClientPath(tenant, "ai.json");
    private static string Month => DateTime.UtcNow.AddMinutes(330).ToString("yyyy-MM", CultureInfo.InvariantCulture);   // months turn over at midnight in India

    public Task<AiHelpState> StateAsync(Guid tenantId) => data.ReadAsync<AiHelpState>(PathOf(tenantId));
    public async Task<bool> OnAsync(Guid tenantId) => HasKey && (await StateAsync(tenantId)).On;
    public Task SwitchAsync(Guid tenantId, bool on, string byName) =>
        data.ChangeAsync<AiHelpState>(PathOf(tenantId), s => { s.On = on; s.ByName = byName; s.ChangedUtc = DateTime.UtcNow; });

    public decimal Rupees(int inTokens, int outTokens)
    {
        var known = Prices.FirstOrDefault(p => Model.StartsWith(p.Model, StringComparison.OrdinalIgnoreCase));
        if (known.Model is null) known = Prices[0];   // a model we don't know: count it as the dearest, never too low
        var (pin, pout) = (Num("DollarsPerMillionIn", known.In), Num("DollarsPerMillionOut", known.Out));
        return (inTokens * pin + outTokens * pout) / 1_000_000m * Num("RupeesPerDollar", 93m);
    }

    private static ClaudeReply No(string error, long i = 0, long o = 0) => new(false, "", error, (int)i, (int)o);

    private AnthropicClient Client()
    {
        var url = Cfg("BaseUrl");   // empty = Anthropic itself; only for a company gateway, or for tests
        return _clients.GetOrAdd(Cfg("ApiKey") + "\n" + url, _ => url.Length > 0
            ? new AnthropicClient { ApiKey = Cfg("ApiKey"), BaseUrl = url, Timeout = TimeSpan.FromMinutes(5) }
            : new AnthropicClient { ApiKey = Cfg("ApiKey"), Timeout = TimeSpan.FromMinutes(5) });
    }

    public async Task<ClaudeReply> AskAsync(ClaudeAsk ask, CancellationToken ct)
    {
        if (!HasKey) return No("AI help isn't set up on this server yet.");
        var state = await StateAsync(ask.TenantId);
        if (!state.On) return No("AI help is switched off. Your company's admin can switch it on under AI help in the left menu.");
        if (MonthlyLimit > 0 && state.Months.TryGetValue(Month, out var used) && used.Rupees >= MonthlyLimit)
            return No("Your company has reached this month's limit for AI help. The free way still works.");
        try
        {
            var content = new List<BetaContentBlockParam>();
            foreach (var p in ask.Images)
                content.Add(new BetaImageBlockParam { Source = new BetaBase64ImageSource { MediaType = p.Mime, Data = Convert.ToBase64String(p.Bytes) } });
            content.Add(new BetaTextBlockParam { Text = ask.Text });
            var effort = ask.Effort.ToLowerInvariant() switch { "low" => Effort.Low, "high" => Effort.High, "xhigh" => Effort.Xhigh, "max" => Effort.Max, _ => Effort.Medium };
            var output = ask.JsonSchema is null
                ? new BetaOutputConfig { Effort = effort }
                : new BetaOutputConfig { Effort = effort, Format = new BetaJsonOutputFormat { Schema = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(ask.JsonSchema)! } };
            var request = new MessageCreateParams
            {
                Model = Model,
                MaxTokens = ask.MaxTokens,
                System = ask.System,
                OutputConfig = output,
                // a question one model won't take for safety reasons is tried on the model Anthropic suggests for it
                Betas = ["server-side-fallback-2026-07-01"],
                Fallbacks = new Default(),
                Messages = [new BetaUserMessageParam { Content = content }]
            };
            var res = await Client().Beta.Messages.Create(request, ct);
            long tin = res.Usage.InputTokens + (res.Usage.CacheReadInputTokens ?? 0) + (res.Usage.CacheCreationInputTokens ?? 0), tout = res.Usage.OutputTokens;
            await CountAsync(ask.TenantId, tin, tout);
            var stop = res.StopReason?.Raw() ?? "";
            if (stop == "refusal") return No("The AI declined to answer about this content.", tin, tout);
            if (stop == "max_tokens" || stop == "model_context_window_exceeded") return No("The AI's answer was cut off because it was too long. Try a smaller part.", tin, tout);
            if (stop == "schema_enforcement_failed") return No("The AI's answer didn't come out right. Try again.", tin, tout);
            // with a schema only the last text counts: an earlier one can hold unfinished JSON
            var texts = new List<string>();
            foreach (var b in res.Content) if (b.TryPickText(out var t)) texts.Add(t.Text);
            var text = (ask.JsonSchema is null ? string.Concat(texts) : texts.LastOrDefault() ?? "").Trim();
            return text.Length == 0 ? No("The AI gave an empty answer. Try again.", tin, tout) : new ClaudeReply(true, text, "", (int)tin, (int)tout);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (AnthropicUnauthorizedException) { return No("The AI key on this server isn't right. Your admin should check it."); }
        catch (AnthropicRateLimitException) { return No("The AI is busy just now. Wait a minute and try again."); }
        catch (AnthropicApiException ex)
        {
            log.LogWarning(ex, "Claude answered {Status}", ex.StatusCode);
            return No((int)ex.StatusCode switch
            {
                402 => "The AI account of this server has no money left. Your admin should check it.",
                413 => "That is too much to send to the AI in one go.",
                >= 500 => "The AI service has a problem just now. Try again in a few minutes.",
                _ => $"The AI service said no ({(int)ex.StatusCode})."
            });
        }
        catch (Exception ex) when (ex is AnthropicException or HttpRequestException or OperationCanceledException or JsonException)
        {
            log.LogWarning(ex, "Claude couldn't be asked");
            return No("The AI service couldn't be reached. Check the server's internet connection and try again.");
        }
    }

    public async Task<decimal?> LeftAsync(Guid tenantId) => MonthlyLimit <= 0 ? null
        : Math.Max(0, MonthlyLimit - ((await StateAsync(tenantId)).Months.TryGetValue(Month, out var m) ? m.Rupees : 0));

    private Task CountAsync(Guid tenant, long tin, long tout) => data.ChangeAsync<AiHelpState>(PathOf(tenant), s =>
    {
        if (!s.Months.TryGetValue(Month, out var m)) s.Months[Month] = m = new AiHelpMonth();
        m.Asks++; m.InTokens += tin; m.OutTokens += tout; m.Rupees += Rupees((int)tin, (int)tout);
        foreach (var old in s.Months.Keys.OrderDescending().Skip(13).ToList()) s.Months.Remove(old);
    });
}
