using System.Globalization;
using Vaikunth.DtoLibrary;

namespace Vaikunth.UI.Infrastructure;

/// <summary>The rows of the launcher's Recent files list and its figures. The page draws them first;
/// GET /files/list sends the same rows again, so the list can refresh without reloading the page.</summary>
public static class LauncherFiles
{
    public static List<Dictionary<string, object?>> Rows(IEnumerable<DocumentSummaryDto> recent) =>
        recent.Select(Row).ToList();

    public static Dictionary<string, object?> Row(DocumentSummaryDto f)
    {
        var a = SuiteApps.For(f.App);
        return new Dictionary<string, object?>
        {
            ["Id"] = f.DocumentId.ToString(), ["Icon"] = a.IconUrl, ["Name"] = f.Title, ["App"] = a.KindOne, ["AppName"] = a.Name,
            ["Owner"] = f.OwnerName, ["Modified"] = UserExtensions.Ago(f.ModifiedUtc),
            ["When"] = f.ModifiedUtc.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), ["Star"] = f.IsStarred ? "★ Starred" : "",
            ["url"] = CurrentApp.EditorUrl(f.App, f.DocumentId), ["download"] = $"/{a.Key}/editor/download?id={f.DocumentId}",
            ["title"] = f.Title, ["starred"] = f.IsStarred, ["ext"] = SuiteApps.DownloadExt(f.App), ["color"] = a.Color, ["appKey"] = a.Key
        };
    }

    /// <summary>Edited today, edited this week, recent files, starred.</summary>
    public static (int Today, int Week, int Recent, int Starred) Figures(IReadOnlyCollection<DocumentSummaryDto> recent)
    {
        var today = DateTime.UtcNow.Date;
        return (recent.Count(f => f.ModifiedUtc.Date == today), recent.Count(f => f.ModifiedUtc >= DateTime.UtcNow.AddDays(-7)),
            recent.Count, recent.Count(f => f.IsStarred));
    }
}
