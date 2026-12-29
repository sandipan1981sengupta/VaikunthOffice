using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Vaikunth.DtoLibrary;
using Vaikunth.ServiceLibrary;

namespace Vaikunth.UI.Infrastructure;

/// <summary>Puts the company's brand kit (logo, colours, fonts, letterhead) on a new file of any app. Files that already exist are never changed.</summary>
public sealed class BrandDesk(SuiteData data, PlanDesk plans)
{
    public static string PathOf(Guid tenant) => SuiteData.ClientPath(tenant, "brand.json");
    /// <summary>The company's kit. Empty (never saved) when its plan has no Brand; the saved one is kept for when it comes back.</summary>
    public async Task<BrandKit> KitAsync(Guid tenant) => (await plans.ForTenantAsync(tenant)).Brand ? await data.ReadAsync<BrandKit>(PathOf(tenant)) : new BrandKit();

    // the brand's font pairing in each app's own list of theme fonts
    private static int PagesFont(string f) => f switch { "classic" => 1, "clean" => 2, "friendly" => 3, "book" => 4, "report" => 5, _ => 0 };
    private static int SheetFont(string f) => f switch { "classic" => 1, "clean" or "report" => 2, "friendly" => 3, "book" => 4, _ => 0 };
    private static string? SlideFont(string f) => f switch { "classic" or "book" => "georgia", "clean" or "report" => "calibri", "friendly" => "trebuchet", _ => null };

    public static string Mix(string a, string b, double t)
    {
        int H(string s, int i) => Convert.ToInt32(s.Substring(1 + i * 2, 2), 16);
        return "#" + string.Concat(Enumerable.Range(0, 3).Select(i => ((int)Math.Round(H(a, i) + (H(b, i) - H(a, i)) * t)).ToString("X2")));
    }
    private static string E(string s) => WebUtility.HtmlEncode(s);

    /// <summary>The letterhead as HTML for the top of a document: logo, company, address and a line in the brand colour.</summary>
    public static string LetterheadHtml(BrandKit k)
    {
        var contact = string.Join(" · ", new[] { k.Phone, k.Email, k.Web }.Where(s => s.Length > 0).Select(E));
        var logo = k.Logo.Length > 0 ? $"<img src=\"{k.Logo}\" alt=\"{E(k.Company)}\" width=\"{(int)Math.Round(Math.Min(170, 58 * k.LogoRatio))}\" height=\"{(int)Math.Round(Math.Min(170, 58 * k.LogoRatio) / Math.Max(.1, k.LogoRatio))}\">" : "";
        var small = "font-size:9pt;color:#555B70;margin:0";
        var name = $"<p style=\"font-size:17pt;font-weight:700;color:{k.Primary};margin:0\">{E(k.Company)}</p>" + (k.Tagline.Length > 0 ? $"<p style=\"{small}\"><i>{E(k.Tagline)}</i></p>" : "");
        var lines = (k.Address.Length > 0 ? $"<p style=\"{small}\">{E(k.Address).Replace("\n", "<br>")}</p>" : "") + (contact.Length > 0 ? $"<p style=\"{small}\">{contact}</p>" : "") + (k.Gstin.Length > 0 ? $"<p style=\"{small}\">GSTIN: {E(k.Gstin)}</p>" : "");
        var cell = "border:0;padding:4px 8px;vertical-align:middle";
        return k.Letterhead switch
        {
            "center" => $"<div class=\"pg-letterhead\" style=\"text-align:center;border-bottom:2px solid {k.Accent};padding-bottom:8px;margin-bottom:18px\">{(logo.Length > 0 ? $"<p style=\"margin:0;text-align:center\">{logo}</p>" : "")}{name}{lines}</div>",
            "band" => $"<table class=\"pg-letterhead\" style=\"width:100%;border-collapse:collapse;border:0;border-bottom:4px solid {k.Accent};margin-bottom:18px\"><tbody><tr style=\"background:{Mix(k.Primary, "#FFFFFF", .88)}\"><td style=\"{cell};width:62%\">{logo}{name}</td><td style=\"{cell};text-align:right\">{lines}</td></tr></tbody></table>",
            _ => $"<table class=\"pg-letterhead\" style=\"width:100%;border-collapse:collapse;border:0;border-bottom:2px solid {k.Accent};margin-bottom:18px\"><tbody><tr>{(logo.Length > 0 ? $"<td style=\"{cell};width:{(int)Math.Round(Math.Min(170, 58 * k.LogoRatio)) + 18}px\">{logo}</td>" : "")}<td style=\"{cell}\">{name}</td><td style=\"{cell};text-align:right\">{lines}</td></tr></tbody></table>"
        };
    }

    public async Task<string> ApplyAsync(Guid tenant, SuiteApp app, string content)
    {
        var k = await KitAsync(tenant);
        if (!k.On || JsonNode.Parse(content) is not JsonObject o) return content;
        var dark = Mix(k.Primary, "#000000", .25);
        switch (app)
        {
            case SuiteApp.Pages when k.OnPages:
                o["theme"] = new JsonObject { ["id"] = "brand", ["name"] = k.Company, ["pal"] = new JsonArray(k.Primary, k.Accent, Mix(k.Primary, "#FFFFFF", .88), dark), ["font"] = PagesFont(k.Fonts) };
                o["html"] = LetterheadHtml(k) + ((string?)o["html"] ?? "");
                if (k.Footer.Length > 0) o["footer"] = E(k.Footer);
                break;
            case SuiteApp.Slides when k.OnSlides:
                ApplyDeck(k, o);
                break;
            case SuiteApp.Workbook when k.OnWorkbook:
                ApplyBook(k, o);
                break;
            case SuiteApp.Planner when k.OnPlanner:
                var bill = o["billing"] as JsonObject ?? new JsonObject();
                if (((string?)bill["sellerName"] ?? "").Length == 0) { bill["sellerName"] = k.Company; bill["sellerGstin"] = k.Gstin; bill["sellerAddress"] = k.Address.Replace("\n", ", "); }
                if (o["billing"] is null) o["billing"] = bill;
                break;
            case SuiteApp.Canvas when k.OnCanvas:
                o["brand"] = new JsonObject { ["primary"] = k.Primary, ["accent"] = k.Accent };   // the editor makes a theme of these
                break;
        }
        return o.ToJsonString(JsonSerializerOptions.Web);
    }

    /// <summary>Accent colours, fonts, and the logo on every slide (through the deck's master).</summary>
    public static void ApplyDeck(BrandKit k, JsonObject o)
    {
        var design = o["design"] as JsonObject ?? new JsonObject();
        design["custom"] = new JsonObject { ["acc"] = k.Primary, ["acc2"] = k.Accent };
        if (SlideFont(k.Fonts) is { } f) design["fonts"] = f;
        if (o["design"] is null) o["design"] = design;
        if (k.Logo.Length > 0)
        {
            // at most 13% wide and 9% high, in the top right corner (percent of a 16:9 slide)
            var w = Math.Min(13, 9 * k.LogoRatio * 9 / 16); var h = w / Math.Max(.1, k.LogoRatio) * 16 / 9;
            var master = o["master"] as JsonObject ?? new JsonObject();
            var boxes = master["boxes"] as JsonArray ?? new JsonArray();
            boxes.Add(new JsonObject { ["id"] = "brandLogo", ["kind"] = "image", ["x"] = Math.Round(97 - w, 2), ["y"] = 3, ["w"] = Math.Round(w, 2), ["h"] = Math.Round(h, 2), ["src"] = k.Logo, ["alt"] = k.Company, ["html"] = "", ["opacity"] = 1 });
            if (master["boxes"] is null) master["boxes"] = boxes;
            if (o["master"] is null) o["master"] = master;
        }
        if (k.Footer.Length > 0 && o["footer"] is JsonObject foot && string.IsNullOrEmpty((string?)foot["text"])) foot["text"] = k.Footer.Replace("\n", " ");
    }

    public static void ApplyBook(BrandKit k, JsonObject o)
    {
        var meta = o["meta"] as JsonObject ?? new JsonObject();
        meta["theme"] = new JsonObject
        {
            ["id"] = "brand", ["name"] = k.Company, ["font"] = SheetFont(k.Fonts),
            ["pal"] = new JsonArray(k.Primary, k.Accent, Mix(k.Primary, "#FFFFFF", .35), Mix(k.Accent, "#000000", .25), Mix(k.Primary, "#000000", .3), Mix(k.Accent, "#FFFFFF", .45))
        };
        if (o["meta"] is not JsonObject) o["meta"] = meta;
        if (o["sheets"] is not JsonArray { Count: > 0 } sheets || sheets[0] is not JsonObject sh) return;
        var page = sh["page"] as JsonObject ?? new JsonObject();
        page["header"] = new JsonObject { ["l"] = k.Company, ["c"] = "", ["r"] = "&[Date]" };
        page["footer"] = new JsonObject { ["l"] = k.Footer.Replace("\n", " "), ["c"] = "", ["r"] = "Page &[Page] of &[Pages]" };
        if (sh["page"] is null) sh["page"] = page;
        if (!k.SheetTop) return;
        var cells = sh["cells"] as JsonObject ?? new JsonObject();
        if (cells.Count == 0)
        {
            var col = k.Logo.Length > 0 ? "C" : "A";
            cells[col + "1"] = new JsonObject { ["input"] = k.Company, ["bold"] = true, ["size"] = 16, ["color"] = k.Primary };
            cells[col + "2"] = new JsonObject { ["input"] = k.Address.Replace("\n", ", "), ["color"] = "#555B70" };
            cells[col + "3"] = new JsonObject { ["input"] = string.Join(" · ", new[] { k.Phone, k.Email, k.Gstin.Length > 0 ? "GSTIN " + k.Gstin : "" }.Where(s => s.Length > 0)), ["color"] = "#555B70" };
            if (sh["cells"] is null) sh["cells"] = cells;
            if (k.Logo.Length > 0) sh["images"] = new JsonArray(new JsonObject { ["id"] = "brandLogo", ["src"] = k.Logo, ["x"] = 6, ["y"] = 4, ["w"] = Math.Round(Math.Min(170, 62 * k.LogoRatio)), ["h"] = Math.Round(Math.Min(170, 62 * k.LogoRatio) / Math.Max(.1, k.LogoRatio)) });
        }
    }

    /// <summary>Checks what the admin typed. Returns what is wrong, or null.</summary>
    public static string? Tidy(BrandKit k)
    {
        string C(string? s, int n) { s = (s ?? "").Trim().Replace("\r", ""); return s.Length > n ? s[..n] : s; }
        k.Company = C(k.Company, 120); k.Tagline = C(k.Tagline, 140); k.Address = C(k.Address, 300); k.Phone = C(k.Phone, 60); k.Email = C(k.Email, 120); k.Web = C(k.Web, 120); k.Footer = C(k.Footer, 200);
        k.Gstin = C(k.Gstin, 15).ToUpperInvariant();
        if (k.Company.Length == 0) return "Type your company's name.";
        if (k.Gstin.Length > 0 && !Regex.IsMatch(k.Gstin, @"^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")) return "The GSTIN has 15 characters, like 29ABCDE1234F1Z5.";
        if (!Regex.IsMatch(k.Primary ?? "", "^#[0-9A-Fa-f]{6}$") || !Regex.IsMatch(k.Accent ?? "", "^#[0-9A-Fa-f]{6}$")) return "Pick both colours.";
        if (k.Fonts is not ("modern" or "classic" or "clean" or "friendly" or "book" or "report")) k.Fonts = "modern";
        if (k.Letterhead is not ("left" or "center" or "band")) k.Letterhead = "left";
        k.Logo ??= "";
        if (k.Logo.Length > 0 && !Regex.IsMatch(k.Logo, "^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$")) return "Use a PNG or JPG picture for the logo.";
        if (k.Logo.Length > 900_000) return "The logo is too big. Use a picture under 600 KB.";
        if (double.IsNaN(k.LogoRatio) || k.LogoRatio is < .1 or > 12) k.LogoRatio = 1;
        return null;
    }
}
