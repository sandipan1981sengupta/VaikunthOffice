using System.Text.Json.Serialization;

namespace Vaikunth.AnantaCanvas.Export;

/// <summary>A diagram ready drawn by the browser (canvas-io.js CV.flatDoc): every shape as outlines, words and pictures, in px (96 to the inch).</summary>
public sealed class FlatDoc
{
    public string Fmt { get; set; } = "vsdx";
    public string Title { get; set; } = "";
    public string By { get; set; } = "";
    public List<FlatPage> Pages { get; set; } = [];
}

public sealed class FlatPage
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public double W { get; set; } = 1123;
    public double H { get; set; } = 794;
    public string? Under { get; set; }
    public int IsBack { get; set; }
    public List<FlatPrim> Back { get; set; } = [];
    public List<FlatLayer> Layers { get; set; } = [];
    public List<FlatItem> Items { get; set; } = [];
    // for Word: the page as one picture, and the written steps [no, step, who, time, what next]
    public string? Png { get; set; }
    public List<string[]> Steps { get; set; } = [];
}

public sealed class FlatLayer { public string Id { get; set; } = ""; public string Name { get; set; } = ""; public int Off { get; set; } public int Lk { get; set; } }

public sealed class FlatItem
{
    public string Id { get; set; } = "";
    public int Line { get; set; }
    public string? T { get; set; }
    public string? N { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; }
    public double H { get; set; }
    public double R { get; set; }
    public double O { get; set; } = 1;
    public List<FlatPrim> P { get; set; } = [];
    public FlatText? Tx { get; set; }
    public string? Note { get; set; }
    public string? Url { get; set; }
    public string? Go { get; set; }
    public string? Ly { get; set; }
    public List<string[]>? Data { get; set; }
    // lines
    public string? A { get; set; }
    public string? B { get; set; }
    public List<double[]>? Ends { get; set; }
    public string? H1 { get; set; }
    public string? H2 { get; set; }
    public List<FlatPrim>? Heads { get; set; }
    public string? S { get; set; }
    public string? Dash { get; set; }
}

/// <summary>k: p = outline (d: 0 x y move, 1 x y line, 2 six numbers curve, 3 close), t = words, i = picture.</summary>
public sealed class FlatPrim
{
    public string K { get; set; } = "p";
    public double[] D { get; set; } = [];
    public string? F { get; set; }
    public string? S { get; set; }
    public double W { get; set; }
    public int Dash { get; set; }
    public double? O { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public double H { get; set; }
    public string? A { get; set; }
    public double Z { get; set; }
    public double R { get; set; }
    public double Tw { get; set; }
    public string? T { get; set; }
    public int B { get; set; }
    public int I { get; set; }
    public string? Ff { get; set; }
    public string? Src { get; set; }
    public double[]? Crop { get; set; }
}

/// <summary>The words of a shape (r: runs, al, va) or of a line (t).</summary>
public sealed class FlatText
{
    public double X { get; set; }
    public double Y { get; set; }
    public double W { get; set; }
    public double H { get; set; }
    public string Al { get; set; } = "center";
    public string Va { get; set; } = "middle";
    public double Z { get; set; } = 13;
    public string? C { get; set; }
    public string? Ff { get; set; }
    public int B { get; set; }
    public int I { get; set; }
    public int U { get; set; }
    public string? T { get; set; }
    [JsonPropertyName("r")] public List<FlatRun>? Runs { get; set; }
}

public sealed class FlatRun { public string T { get; set; } = ""; public int? B { get; set; } public int? I { get; set; } public int? U { get; set; } public double? Z { get; set; } public string? C { get; set; } }

public sealed class CanvasFileException(string message) : Exception(message);
