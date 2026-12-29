using Microsoft.Extensions.DependencyInjection;
using Vaikunth.DtoLibrary;

namespace Vaikunth.ServiceLibrary;

/// <summary>What a plan gives besides the apps. A plan that was never saved with these has the four pages and no AI.</summary>
public sealed class PlanExtras
{
    public bool Smart { get; set; } = true;
    public bool Approvals { get; set; } = true;
    public bool Compliance { get; set; } = true;
    public bool Brand { get; set; } = true;
    /// <summary>none | low | best | both (then the client's admin picks one of the two)</summary>
    public string Ai { get; set; } = "none";
    /// <summary>The most AI one client on this plan may use in a month, in rupees.</summary>
    public int AiRupees { get; set; } = 2000;

    public bool HasAi => Ai is "low" or "best" or "both";
    public bool Has(string what) => what switch
    {
        "smart" => Smart, "approvals" => Approvals, "compliance" => Compliance, "brand" => Brand, "ai" => HasAi, _ => true
    };
    public static string NameOf(string what) => what switch
    {
        "smart" => "Smart tools", "approvals" => "Approvals", "compliance" => "Compliance", "brand" => "Brand", "ai" => "AI help", _ => ""
    };
    /// <summary>Checks what the super admin typed. Returns the problem, or null.</summary>
    public string? Problem()
    {
        if (Ai is not ("none" or "low" or "best" or "both")) return "Pick which AI this plan has.";
        if (HasAi && AiRupees is < 1 or > 1_000_000) return "The AI limit must be between ₹1 and ₹10,00,000 a month.";
        return null;
    }
}

/// <summary>
/// Which plan has Smart tools, Approvals, Compliance, Brand and AI. Kept in one small file (plans/extras.json) beside the clients'
/// files, so the database stays as it is. A change reaches every client straight away; on a web farm within a minute.
/// </summary>
public sealed class PlanDesk(SuiteData data, IServiceScopeFactory scopes)
{
    public sealed class Book { public Dictionary<string, PlanExtras> Plans { get; set; } = []; }
    private const string FilePath = "plans/extras.json";
    private static readonly TimeSpan Fresh = TimeSpan.FromMinutes(1);
    private sealed record Known(DateTime At, Dictionary<Guid, int> PlanOf, Book Book);
    private readonly SemaphoreSlim _gate = new(1, 1);
    private volatile Known? _known;

    public async Task<Dictionary<string, PlanExtras>> AllAsync() => (await data.ReadAsync<Book>(FilePath)).Plans;
    public static PlanExtras Of(Dictionary<string, PlanExtras> all, int planId) => all.GetValueOrDefault(planId.ToString()) ?? new PlanExtras();

    public async Task SaveAsync(int planId, PlanExtras extras)
    {
        await data.ChangeAsync<Book>(FilePath, b => b.Plans[planId.ToString()] = extras);
        Forget();
    }
    public async Task RemoveAsync(int planId)
    {
        await data.ChangeAsync<Book>(FilePath, b => b.Plans.Remove(planId.ToString()));
        Forget();
    }
    /// <summary>Call after a client is added or moved to another plan.</summary>
    public void Forget() => _known = null;

    /// <summary>What this client's plan gives.</summary>
    public async Task<PlanExtras> ForTenantAsync(Guid tenantId)
    {
        if (tenantId == Guid.Empty) return new PlanExtras();
        var k = _known;
        if (k is null || DateTime.UtcNow - k.At > Fresh)
        {
            await _gate.WaitAsync();
            try
            {
                k = _known;
                if (k is null || DateTime.UtcNow - k.At > Fresh)
                {
                    var book = await data.ReadAsync<Book>(FilePath);
                    using var scope = scopes.CreateScope();
                    var clients = await scope.ServiceProvider.GetRequiredService<ITenantService>().ListAsync();
                    _known = k = new Known(DateTime.UtcNow, clients.ToDictionary(c => c.TenantId, c => c.PlanId), book);
                }
            }
            finally { _gate.Release(); }
        }
        return k.PlanOf.TryGetValue(tenantId, out var plan) ? Of(k.Book.Plans, plan) : new PlanExtras();
    }
}
