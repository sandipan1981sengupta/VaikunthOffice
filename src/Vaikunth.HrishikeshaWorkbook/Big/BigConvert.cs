using System.Text;
using System.Text.Json;

namespace Vaikunth.HrishikeshaWorkbook.Big;

/// <summary>
/// Turns an ordinary workbook (every cell in the file) into a large one: each sheet's cells go into tiles beside the file,
/// and the file keeps everything else (settings, charts, tables, names) with empty cell lists and a "big" part.
/// Reads the JSON once with JsonDocument and writes the new file with Utf8JsonWriter, so no object tree of the cells is built.
/// The version history inside the file is left out: large workbooks keep their history as undo steps on the server.
/// </summary>
public static class BigConvert
{
    public static string ToBig(string content, BigBook book, Guid docId)
    {
        using var doc = JsonDocument.Parse(content, new JsonDocumentOptions { MaxDepth = 256 });
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object) throw new BigConvertRefused("This workbook couldn't be read.");
        if (root.TryGetProperty("enc", out _)) throw new BigConvertRefused("This workbook has a password. Take the password off (File › Info), switch to large-file mode, then set it again.");
        if (!root.TryGetProperty("sheets", out var sheets) || sheets.ValueKind != JsonValueKind.Array) throw new BigConvertRefused("This workbook has no sheets.");

        if (Directory.Exists(book.Dir)) Directory.Delete(book.Dir, true);
        Directory.CreateDirectory(book.Dir);
        var ids = new List<string>();
        foreach (var s in sheets.EnumerateArray())
        {
            var id = "s" + Guid.NewGuid().ToString("N")[..12];
            ids.Add(id);
            if (!s.TryGetProperty("cells", out var cells) || cells.ValueKind != JsonValueKind.Object) continue;
            var byTile = new Dictionary<(int, int), List<KeyValuePair<string, string>>>();
            foreach (var p in cells.EnumerateObject())
            {
                if (!Addr.TryParse(p.Name, out var c, out var r)) continue;
                var t = BigBook.TileOf(c, r);
                if (!byTile.TryGetValue(t, out var list)) byTile[t] = list = new();
                list.Add(new(Addr.Name(c, r), p.Value.GetRawText()));
            }
            foreach (var (t, list) in byTile) book.WriteTile(id, t.Item1, t.Item2, list);
        }

        using var ms = new MemoryStream();
        using (var w = new Utf8JsonWriter(ms))
        {
            w.WriteStartObject();
            foreach (var p in root.EnumerateObject())
            {
                if (p.NameEquals("versions") || p.NameEquals("big")) continue;
                if (!p.NameEquals("sheets")) { p.WriteTo(w); continue; }
                w.WritePropertyName("sheets");
                w.WriteStartArray();
                var i = 0;
                foreach (var s in p.Value.EnumerateArray())
                {
                    w.WriteStartObject();
                    foreach (var q in s.EnumerateObject())
                    {
                        if (q.NameEquals("cells") || q.NameEquals("bigId")) continue;
                        q.WriteTo(w);
                    }
                    w.WriteString("bigId", ids[i++]);
                    w.WritePropertyName("cells"); w.WriteStartObject(); w.WriteEndObject();
                    w.WriteEndObject();
                }
                w.WriteEndArray();
            }
            w.WritePropertyName("versions"); w.WriteStartArray(); w.WriteEndArray();
            w.WritePropertyName("big"); w.WriteStartObject();
            w.WriteNumber("v", 1); w.WriteNumber("tileRows", BigBook.TileRows); w.WriteNumber("tileCols", BigBook.TileCols); w.WriteString("doc", docId.ToString("D"));
            w.WriteEndObject();
            w.WriteEndObject();
        }
        return Encoding.UTF8.GetString(ms.ToArray());
    }
}

public sealed class BigConvertRefused(string message) : Exception(message);
