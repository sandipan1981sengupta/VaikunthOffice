using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using A = DocumentFormat.OpenXml.Drawing;
using DW = DocumentFormat.OpenXml.Drawing.Wordprocessing;
using PIC = DocumentFormat.OpenXml.Drawing.Pictures;

namespace Vaikunth.AnantaCanvas.Export;

/// <summary>A Word file with every page of the diagram as a sharp picture, and the steps written out in a table below it.</summary>
public static class DocxWriter
{
    private static string Clean(string? s) => new((s ?? "").Where(c => c is '\t' or '\n' || c >= ' ' && c is not ('\uFFFE' or '\uFFFF')).ToArray());

    public static byte[] Build(FlatDoc doc, string title)
    {
        using var ms = new MemoryStream();
        using (var w = WordprocessingDocument.Create(ms, WordprocessingDocumentType.Document))
        {
            var main = w.AddMainDocumentPart(); var body = new Body(); main.Document = new Document(body); w.PackageProperties.Title = Clean(title); w.PackageProperties.Creator = Clean(doc.By); var n = 1u;
            var st = main.AddNewPart<StyleDefinitionsPart>(); st.Styles = new Styles(new DocDefaults(new RunPropertiesDefault(new RunPropertiesBaseStyle(new RunFonts { Ascii = "Calibri", HighAnsi = "Calibri", ComplexScript = "Nirmala UI" }, new FontSize { Val = "22" }))), Head("Title", "Title", 40), Head("Heading1", "heading 1", 28));
            body.Append(Para(title, "Title"));
            for (var i = 0; i < doc.Pages.Count; i++)
            {
                var p = doc.Pages[i]; var wide = p.W > p.H * 1.15; if (doc.Pages.Count > 1) body.Append(Para(p.Name, "Heading1"));
                double tw = wide ? 9.7 : 6.3, th = wide ? 5.3 : 7.6, k = Math.Min(Math.Min(tw / (p.W / 96), th / (p.H / 96)), 1.4);
                if (p.Png is { } png && png.StartsWith("data:image/png;base64,", StringComparison.Ordinal))
                {
                    var part = main.AddImagePart(ImagePartType.Png); using (var s = new MemoryStream(Convert.FromBase64String(png[22..]))) part.FeedData(s);
                    body.Append(new Paragraph(new ParagraphProperties(new Justification { Val = JustificationValues.Center }), new Run(Picture(main.GetIdOfPart(part), n++, Clean(p.Name), (long)(p.W / 96 * k * 914400), (long)(p.H / 96 * k * 914400)))));
                }
                if (p.Steps.Count > 0) body.Append(Steps(p.Steps), new Paragraph());
                var size = wide ? new SectionProperties(new PageSize { Width = 16838, Height = 11906, Orient = PageOrientationValues.Landscape }, Margins()) : new SectionProperties(new PageSize { Width = 11906, Height = 16838 }, Margins());
                if (i < doc.Pages.Count - 1) body.Append(new Paragraph(new ParagraphProperties(size))); else body.Append(size);
            }
            main.Document.Save();
        }
        return ms.ToArray();
    }

    private static PageMargin Margins() => new() { Top = 1000, Bottom = 1000, Left = 1300, Right = 1300, Header = 500, Footer = 500, Gutter = 0 };
    private static Style Head(string id, string name, int half) => new(new StyleName { Val = name }, new StyleParagraphProperties(new KeepNext(), new SpacingBetweenLines { Before = "160", After = "120" }), new StyleRunProperties(new Bold(), new Color { Val = "303C70" }, new FontSize { Val = half.ToString() })) { Type = StyleValues.Paragraph, StyleId = id };
    private static Paragraph Para(string t, string style) => new(new ParagraphProperties(new ParagraphStyleId { Val = style }), new Run(new Text(Clean(t)) { Space = SpaceProcessingModeValues.Preserve }));

    private static Table Steps(List<string[]> rows)
    {
        var who = rows.Any(r => r.Length > 2 && r[2].Length > 0); var time = rows.Any(r => r.Length > 3 && r[3].Length > 0);
        var cols = new List<(string Head, int At, string Width)> { ("No.", 0, "600"), ("Step", 1, "4200") }; if (who) cols.Add(("Who", 2, "1500")); if (time) cols.Add(("Time", 3, "1100")); cols.Add(("What next", 4, "2600"));
        TableRow Row(Func<int, string> cell, bool head)
        {
            var row = new TableRow(); if (head) row.Append(new TableRowProperties(new TableHeader()));
            for (var i = 0; i < cols.Count; i++)
            {
                var look = new TableCellProperties(new TableCellWidth { Type = TableWidthUnitValues.Dxa, Width = cols[i].Width }); if (head) look.Append(new Shading { Val = ShadingPatternValues.Clear, Fill = "E4E8F8" });
                var run = new Run(); if (head) run.Append(new RunProperties(new Bold())); run.Append(new Text(Clean(cell(i))) { Space = SpaceProcessingModeValues.Preserve });
                row.Append(new TableCell(look, new Paragraph(new ParagraphProperties(new SpacingBetweenLines { Before = "40", After = "40" }), run)));
            }
            return row;
        }
        var b = new TableBorders(new TopBorder { Val = BorderValues.Single, Size = 4, Color = "C6CDE6" }, new LeftBorder { Val = BorderValues.Single, Size = 4, Color = "C6CDE6" }, new BottomBorder { Val = BorderValues.Single, Size = 4, Color = "C6CDE6" }, new RightBorder { Val = BorderValues.Single, Size = 4, Color = "C6CDE6" }, new InsideHorizontalBorder { Val = BorderValues.Single, Size = 4, Color = "C6CDE6" }, new InsideVerticalBorder { Val = BorderValues.Single, Size = 4, Color = "C6CDE6" });
        var table = new Table(new TableProperties(new TableWidth { Type = TableWidthUnitValues.Pct, Width = "5000" }, b), new TableGrid(cols.Select(c => new GridColumn { Width = c.Width }))); table.Append(Row(i => cols[i].Head, true));
        foreach (var r in rows) table.Append(Row(i => cols[i].At < r.Length ? r[cols[i].At] : "", false));
        return table;
    }

    private static Drawing Picture(string rid, uint id, string name, long cx, long cy) => new(new DW.Inline(new DW.Extent { Cx = cx, Cy = cy }, new DW.DocProperties { Id = id, Name = "Diagram " + id, Description = name },
        new A.Graphic(new A.GraphicData(new PIC.Picture(new PIC.NonVisualPictureProperties(new PIC.NonVisualDrawingProperties { Id = id, Name = "Diagram " + id }, new PIC.NonVisualPictureDrawingProperties()), new PIC.BlipFill(new A.Blip { Embed = rid }, new A.Stretch(new A.FillRectangle())),
            new PIC.ShapeProperties(new A.Transform2D(new A.Offset { X = 0, Y = 0 }, new A.Extents { Cx = cx, Cy = cy }), new A.PresetGeometry(new A.AdjustValueList()) { Preset = A.ShapeTypeValues.Rectangle }))) { Uri = "http://schemas.openxmlformats.org/drawingml/2006/picture" }))
        { DistanceFromTop = 0, DistanceFromBottom = 0, DistanceFromLeft = 0, DistanceFromRight = 0 });
}
