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

/// <summary>Rupees: about what this answer cost.</summary>
public sealed record ClaudeReply(bool Ok, string Text, string Error, int InTokens, int OutTokens, decimal Rupees = 0);

/// <summary>What one company's plan lets it use: which model it asks now, and the most it may use in a month, in rupees (0 = no limit).</summary>
public sealed record AiTerms(bool InPlan, bool CanPick, bool Best, string Model, decimal Limit);

/// <summary>What one company has set and used. Kept in the company's own folder (Suite/ai.json).</summary>
public sealed class AiHelpState
{
    public bool On { get; set; }
    /// <summary>On a plan with both models: the admin picked the best one instead of the low-cost one.</summary>
    public bool Best { get; set; }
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
/// - The plan says whether a company has AI at all, which model it uses and its monthly limit (Clients › Plans and limits).
/// Other settings: Claude:Model, the best model (claude-opus-5-6), Claude:LowModel, the low-cost one (claude-haiku-5-5),
/// Claude:RupeesPerDollar (93), and Claude:DollarsPerMillionIn / DollarsPerMillionOut / LowDollarsPerMillionIn /
/// LowDollarsPerMillionOut (known for the models below).
/// </summary>
public interface IClaudeHelp
{
    /// <summary>True when the server has a key.</summary>
    bool HasKey { get; }
    /// <summary>The model, the monthly limit and the choices this company's plan gives it.</summary>
    Task<AiTerms> TermsAsync(Guid tenantId);
    /// <summary>True when the server has a key, the plan has AI and this company's admin has switched AI help on.</summary>
    Task<bool> OnAsync(Guid tenantId);
    /// <summary>About what a question costs, in rupees.</summary>
    decimal Rupees(string model, int inTokens, int outTokens);
    /// <summary>What is left of this month's limit, in rupees. Null = no limit. Check it before a job of many questions.</summary>
    Task<decimal?> LeftAsync(Guid tenantId);
    Task<AiHelpState> StateAsync(Guid tenantId);
    Task SwitchAsync(Guid tenantId, bool on, bool best, string byName);
    /// <summary>Asks, and answers with plain words to show when it can't. Never throws, except when <paramref name="ct"/> stops it.</summary>
    Task<ClaudeReply> AskAsync(ClaudeAsk ask, CancellationToken ct);
}

public sealed class ClaudeHelp(IConfiguration config, SuiteData data, PlanDesk plans, ILogger<ClaudeHelp> log) : IClaudeHelp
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
    private string BestModel => Cfg("Model") is { Length: > 0 } m ? m : "claude-opus-5-6";
    private string LowModel => Cfg("LowModel") is { Length: > 0 } m ? m : "claude-haiku-5-5";

    public async Task<AiTerms> TermsAsync(Guid tenantId) => Terms(await plans.ForTenantAsync(tenantId), await StateAsync(tenantId));
    private AiTerms Terms(PlanExtras plan, AiHelpState state)
    {
        var best = plan.Ai == "best" || (plan.Ai == "both" && state.Best);
        return new AiTerms(plan.HasAi, plan.Ai == "both", best, best ? BestModel : LowModel, plan.AiRupees);
    }

    private static string PathOf(Guid tenant) => SuiteData.ClientPath(tenant, "ai.json");
    private static string Month => DateTime.UtcNow.AddMinutes(330).ToString("yyyy-MM", CultureInfo.InvariantCulture);   // months turn over at midnight in India

    public Task<AiHelpState> StateAsync(Guid tenantId) => data.ReadAsync<AiHelpState>(PathOf(tenantId));
    public async Task<bool> OnAsync(Guid tenantId) => HasKey && (await plans.ForTenantAsync(tenantId)).HasAi && (await StateAsync(tenantId)).On;
    public Task SwitchAsync(Guid tenantId, bool on, bool best, string byName) =>
        data.ChangeAsync<AiHelpState>(PathOf(tenantId), s => { s.On = on; s.Best = best; s.ByName = byName; s.ChangedUtc = DateTime.UtcNow; });

    public decimal Rupees(string model, int inTokens, int outTokens)
    {
        var known = Prices.FirstOrDefault(p => model.StartsWith(p.Model, StringComparison.OrdinalIgnoreCase));
        if (known.Model is null) known = Prices[0];   // a model we don't know: count it as the dearest, never too low
        // Haiku 5.5 costs five times as much for a question of more than 100,000 tokens
        var times = inTokens > 100_000 && inTokens != 1_000_000 && known.Model == "claude-haiku-5-5" ? 5m : 1m;
        var low = model == LowModel && model != BestModel ? "Low" : "";
        var (pin, pout) = (Num(low + "DollarsPerMillionIn", known.In) * times, Num(low + "DollarsPerMillionOut", known.Out) * times);
        return (inTokens * pin + outTokens * pout) / 1_000_000m * Num("RupeesPerDollar", 93m);
    }

    private static ClaudeReply No(string error, long i = 0, long o = 0, decimal rupees = 0) => new(false, "", error, (int)i, (int)o, rupees);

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
        var terms = Terms(await plans.ForTenantAsync(ask.TenantId), state);
        if (!terms.InPlan) return No("AI help isn't in your company's plan.");
        if (!state.On) return No("AI help is switched off. Your company's admin can switch it on under AI help in the left menu.");
        if (terms.Limit > 0 && state.Months.TryGetValue(Month, out var used) && used.Rupees >= terms.Limit)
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
            // a question one model won't take for safety reasons is tried on the model Anthropic suggests for it; the Haiku models have no such stand-in
            var second = !terms.Model.StartsWith("claude-haiku-", StringComparison.OrdinalIgnoreCase);
            var request = new MessageCreateParams
            {
                Model = terms.Model,
                MaxTokens = ask.MaxTokens,
                System = ask.System,
                OutputConfig = output,
                Messages = [new BetaUserMessageParam { Content = content }]
            };
            if (second) request = request with { Betas = ["server-side-fallback-2026-07-01"], Fallbacks = new Default() };
            var res = await Client().Beta.Messages.Create(request, ct);
            long tin = res.Usage.InputTokens + (res.Usage.CacheReadInputTokens ?? 0) + (res.Usage.CacheCreationInputTokens ?? 0), tout = res.Usage.OutputTokens;
            var cost = Rupees(terms.Model, (int)tin, (int)tout);
            await CountAsync(ask.TenantId, tin, tout, cost);
            var stop = res.StopReason?.Raw() ?? "";
            if (stop == "refusal") return No("The AI declined to answer about this content.", tin, tout, cost);
            if (stop == "max_tokens" || stop == "model_context_window_exceeded") return No("The AI's answer was cut off because it was too long. Try a smaller part.", tin, tout, cost);
            if (stop == "schema_enforcement_failed") return No("The AI's answer didn't come out right. Try again.", tin, tout, cost);
            // with a schema only the last text counts: an earlier one can hold unfinished JSON
            var texts = new List<string>();
            foreach (var b in res.Content) if (b.TryPickText(out var t)) texts.Add(t.Text);
            var text = (ask.JsonSchema is null ? string.Concat(texts) : texts.LastOrDefault() ?? "").Trim();
            return text.Length == 0 ? No("The AI gave an empty answer. Try again.", tin, tout, cost) : new ClaudeReply(true, text, "", (int)tin, (int)tout, cost);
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

    public async Task<decimal?> LeftAsync(Guid tenantId)
    {
        var limit = (decimal)(await plans.ForTenantAsync(tenantId)).AiRupees;
        return limit <= 0 ? null : Math.Max(0, limit - ((await StateAsync(tenantId)).Months.TryGetValue(Month, out var m) ? m.Rupees : 0));
    }

    private Task CountAsync(Guid tenant, long tin, long tout, decimal cost) => data.ChangeAsync<AiHelpState>(PathOf(tenant), s =>
    {
        if (!s.Months.TryGetValue(Month, out var m)) s.Months[Month] = m = new AiHelpMonth();
        m.Asks++; m.InTokens += tin; m.OutTokens += tout; m.Rupees += cost;
        foreach (var old in s.Months.Keys.OrderDescending().Skip(13).ToList()) s.Months.Remove(old);
    });
}
