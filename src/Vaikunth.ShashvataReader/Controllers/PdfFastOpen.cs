using System.Text;
using System.Text.RegularExpressions;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;

namespace Vaikunth.ShashvataReader.Controllers;

/// <summary>
/// Makes a large PDF quick to open page by page. Many PDFs (scanners, and PDFsharp's own output) keep each page's small
/// description right next to its big picture, so a reader that wants page 500 has to fetch a piece of the file for every
/// page before it, which for a 1 GB scan means fetching almost the whole file. This adds a copy of every page's description
/// at the end of the file, as a standard PDF update (the original bytes stay exactly as they were), so they all arrive in
/// the first piece the browser fetches.
/// </summary>
public static partial class PdfFastOpen
{
    private const int MaxPageObject = 64 * 1024;

    /// <summary>Adds the page index to the PDF at <paramref name="path"/> when it helps. Returns true when it was added.
    /// Never throws: a PDF it can't read (a password, a damaged file) is left as it is.</summary>
    public static bool Apply(string path, Action<Exception>? onError = null)
    {
        try { return Run(path); }
        catch (Exception ex) when (ex is not OutOfMemoryException) { onError?.Invoke(ex); return false; }
    }

    private static bool Run(string path)
    {
        var (startXref, size, root, info, id) = ReadTrailer(path);
        if (startXref <= 0) return false;

        List<(int num, int gen, long pos)> pages;
        using (var doc = PdfReader.Open(path, PdfDocumentOpenMode.Import))
        {
            if (doc.PageCount < 20) return false;
            pages = doc.Pages.Cast<PdfPage>().Select(p => p.Reference).Where(r => r is not null && r.Position > 0)
                .Select(r => (r!.ObjectNumber, r.GenerationNumber, r.Position)).ToList();
        }
        if (pages.Count < 20) return false;
        var sorted = pages.Select(p => p.pos).OrderBy(p => p).ToList();
        if ((sorted[^1] - sorted[0]) / pages.Count < 32 * 1024) return false;   // the descriptions already sit close together

        // read each page object as it is in the file: "n g obj … endobj"
        var copies = new List<(int num, int gen, byte[] raw)>();
        using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            var buf = new byte[MaxPageObject];
            foreach (var (num, gen, pos) in pages)
            {
                fs.Seek(pos, SeekOrigin.Begin);
                var n = fs.Read(buf, 0, buf.Length);
                var head = Encoding.Latin1.GetString(buf, 0, Math.Min(n, 40));
                if (!Regex.IsMatch(head, $@"^\s*{num}\s+{gen}\s+obj\b")) return false;   // positions don't match: leave the file alone
                var end = IndexOf(buf, n, "endobj"u8);
                if (end < 0) return false;
                var raw = buf.AsSpan(0, end + 6).ToArray();
                if (IndexOf(raw, raw.Length, "stream"u8) >= 0) return false;            // a page is never a stream
                copies.Add((num, gen, raw));
            }
        }
        size = Math.Max(size, copies.Max(c => c.num) + 1);

        // append the copies and an xref section that points at them, with /Prev to the file's own xref
        using (var fs = new FileStream(path, FileMode.Append, FileAccess.Write, FileShare.None))
        {
            var at = fs.Position;
            void W(string s) { var b = Encoding.Latin1.GetBytes(s); fs.Write(b, 0, b.Length); at += b.Length; }
            W("\n");
            var offsets = new List<(int num, int gen, long off)>();
            foreach (var (num, gen, raw) in copies)
            {
                offsets.Add((num, gen, at));
                fs.Write(raw, 0, raw.Length); at += raw.Length;
                W("\n");
            }
            var xref = at;
            var sb = new StringBuilder("xref\n");
            foreach (var o in offsets.OrderBy(o => o.num)) sb.Append($"{o.num} 1\n{o.off:D10} {o.gen:D5} n \n");
            sb.Append($"trailer\n<< /Size {size} /Root {root} /Prev {startXref}");
            if (info is not null) sb.Append(" /Info ").Append(info);
            if (id is not null) sb.Append(" /ID ").Append(id);
            sb.Append($" >>\nstartxref\n{xref}\n%%EOF\n");
            W(sb.ToString());
        }
        return true;
    }

    /// <summary>startxref, /Size, /Info, /ID and /Root of the file's newest trailer (a trailer dictionary or an xref stream).</summary>
    private static (long startXref, int size, string root, string? info, string? id) ReadTrailer(string path)
    {
        using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        var tailLen = (int)Math.Min(fs.Length, 8192);
        var tail = new byte[tailLen];
        fs.Seek(-tailLen, SeekOrigin.End); fs.ReadExactly(tail);
        var text = Encoding.Latin1.GetString(tail);
        var sx = StartXref().Matches(text);
        if (sx.Count == 0) return (0, 0, "", null, null);
        var startXref = long.Parse(sx[^1].Groups[1].Value);
        if (startXref <= 0 || startXref >= fs.Length) return (0, 0, "", null, null);
        // a classic trailer sits just before startxref; an xref stream's dictionary is at startxref itself
        var dict = text;
        var t = text.LastIndexOf("trailer", StringComparison.Ordinal);
        if (t < 0 || !RootRe().IsMatch(text[t..]))
        {
            var head = new byte[(int)Math.Min(16384, fs.Length - startXref)];
            fs.Seek(startXref, SeekOrigin.Begin); fs.ReadExactly(head);
            dict = Encoding.Latin1.GetString(head);
            var s = dict.IndexOf("stream", StringComparison.Ordinal); if (s > 0) dict = dict[..s];
        }
        else dict = text[t..];
        var root = RootRe().Match(dict);
        if (!root.Success) return (0, 0, "", null, null);
        var size = SizeRe().Match(dict) is { Success: true } m ? int.Parse(m.Groups[1].Value) : 0;
        var info = InfoRe().Match(dict) is { Success: true } i ? i.Groups[1].Value : null;
        var id = IdRe().Match(dict) is { Success: true } d ? d.Value[3..].Trim() : null;
        if (dict.Contains("/Encrypt")) return (0, 0, "", null, null);   // a locked PDF is left as it is
        return (startXref, size, root.Groups[1].Value, info, id);
    }

    private static int IndexOf(byte[] buf, int len, ReadOnlySpan<byte> what) => buf.AsSpan(0, len).IndexOf(what);

    [GeneratedRegex(@"startxref\s+(\d+)")] private static partial Regex StartXref();
    [GeneratedRegex(@"/Root\s+(\d+\s+\d+\s+R)")] private static partial Regex RootRe();
    [GeneratedRegex(@"/Size\s+(\d+)")] private static partial Regex SizeRe();
    [GeneratedRegex(@"/Info\s+(\d+\s+\d+\s+R)")] private static partial Regex InfoRe();
    [GeneratedRegex(@"/ID\s*\[[^\]]*\]")] private static partial Regex IdRe();
}
