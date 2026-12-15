#!/usr/bin/env python3
"""
Vaikunth Desk · builds wwwroot/css/vk-kesari.css, the "Kesari" theme (saffron, white and green).

Kesari is a light theme: <html data-theme="light" data-skin="kesari"> (vk-theme = "kesari" in the browser).
This script reads the suite's light style rules and repeats every rule that uses a brand colour, recoloured:
  indigo / blue / violet -> saffron      (same lightness, so tints stay tints)
  teal / cyan            -> green
  very dark navy (text)  -> kept: the chakra blue of the flag
Rules for the dark theme are left out. Selectors are wrapped in :where(...) so they keep the original's
specificity and only win because the file is loaded last. Hand-written parts come from tools/kesari_extra.css.

Run from src/Vaikunth.UI after changing a style sheet:  python3 tools/gen_kesari.py
"""
import colorsys, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
UI = os.path.dirname(HERE)
SRC = os.path.dirname(UI)
SOURCES = [
    "Vaikunth.UI/wwwroot/css/vaikunth.css", "Vaikunth.UI/wwwroot/css/workspace.css", "Vaikunth.UI/wwwroot/css/editor.css",
    "Vaikunth.UI/wwwroot/css/vk-fields.css", "Vaikunth.UI/wwwroot/css/vk-eq.css",
    "Vaikunth.UI/wwwroot/css/Theme/controls-theme.css", "Vaikunth.UI/wwwroot/css/Theme/vaikunth-controls.css", "Vaikunth.UI/wwwroot/css/Theme/flatpickr-theme.css",
] + ["Vaikunth.UI/wwwroot/css/web-control/" + f for f in sorted(os.listdir(os.path.join(UI, "wwwroot/css/web-control"))) if f.endswith(".css")] + [
    "Vaikunth.SudarshanaInbox/wwwroot/css/inbox.css", "Vaikunth.VaijayantiDays/wwwroot/css/days.css",
]
OUT = os.path.join(UI, "wwwroot/css/vk-kesari.css")
EXTRA = os.path.join(HERE, "kesari_extra.css")
ON = 'html[data-skin="kesari"]:not([data-theme="dark"])'
ON_ATTR = '[data-skin="kesari"]:not([data-theme="dark"])'
DARK = re.compile(r'data-theme\s*=\s*"?dark|vk-dark|\.dark\b|pg-darkpage|prefers-color-scheme:\s*dark|sl-dark|wb-dark', re.I)

SAFFRON_H, GREEN_H = 24 / 360, 142 / 360

def remap(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if s < .22 or l < .2 or l > .985: return None          # greys, near-black text, white
    deg = h * 360
    if 205 <= deg <= 300:                                     # indigo / blue / violet -> saffron
        if l < .3: return None                                # deep navy stays (the chakra)
        nh, ns = SAFFRON_H, min(1, max(s, .85))
        if l < .44: l = .40 + (l - .3) * .5                  # deep indigo -> deep saffron, never brown
        if l > .9: ns = min(1, max(s, .9))
    elif 160 <= deg < 205:                                    # teal / cyan -> green
        nh, ns = GREEN_H, min(1, max(s * .9, .55))
    else:
        return None
    nr, ng, nb = colorsys.hls_to_rgb(nh, l, ns)
    return round(nr * 255), round(ng * 255), round(nb * 255)

HEX = re.compile(r"#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
RGB = re.compile(r"(rgba?\(\s*)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})")

def recolour(v):
    changed = [False]
    def hx(m):
        t = m.group(1)
        if len(t) == 3: t = "".join(c * 2 for c in t)
        n = remap(int(t[0:2], 16), int(t[2:4], 16), int(t[4:6], 16))
        if not n: return m.group(0)
        changed[0] = True
        return "#%02X%02X%02X" % n + (t[6:8] if len(t) == 8 else "")
    def rg(m):
        n = remap(int(m.group(2)), int(m.group(4)), int(m.group(6)))
        if not n: return m.group(0)
        changed[0] = True
        return "%s%d%s%d%s%d" % (m.group(1), n[0], m.group(3), n[1], m.group(5), n[2])
    out = RGB.sub(rg, HEX.sub(hx, v))
    return out if changed[0] else None

def split_top(s, sep):
    out, depth, q, cur = [], 0, None, ""
    for ch in s:
        if q:
            cur += ch
            if ch == q: q = None
            continue
        if ch in "\"'": q = ch
        elif ch in "([": depth += 1
        elif ch in ")]": depth -= 1
        if ch == sep and depth == 0: out.append(cur); cur = ""
        else: cur += ch
    out.append(cur)
    return out

def wrap_sel(sel):
    sel = sel.strip()
    if not sel or "::view-transition" in sel or DARK.search(re.sub(r":not\([^)]*\)", "", sel)): return None
    if sel.startswith(":root"): return ":root:where(" + ON_ATTR + ")" + sel[5:]
    if re.match(r"html\b", sel): return "html:where(" + ON_ATTR + ")" + sel[4:]
    return ":where(" + ON + ") " + sel

def blocks(css):
    """(prelude, body) pairs at the top level of css."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    i, n, out = 0, len(css), []
    while i < n:
        j = css.find("{", i)
        if j < 0: break
        pre = css[i:j].strip()
        d, k = 1, j + 1
        while k < n and d:
            if css[k] == "{": d += 1
            elif css[k] == "}": d -= 1
            k += 1
        out.append((pre, css[j + 1:k - 1])); i = k
    return out

def process(css):
    out = []
    for pre, body in blocks(css):
        if pre.startswith("@"):
            if re.match(r"@(media|supports|container)", pre) and not DARK.search(pre):
                inner = process(body)
                if inner: out.append(pre + " {\n" + "\n".join("    " + x for x in inner) + "\n}")
            continue
        if all(DARK.search(re.sub(r":not\([^)]*\)", "", x)) for x in split_top(pre, ",")): continue
        decls = []
        for d in split_top(body, ";"):
            if ":" not in d: continue
            name, val = d.split(":", 1)
            nv = recolour(val)
            if nv is None: continue
            nm, nv = name.strip(), nv.strip()
            if nm == "background":     # longhands, so clip / size / position set elsewhere are not reset
                core = re.sub(r"\s*!important\s*$", "", nv)
                if all(re.match(r"\s*(repeating-)?(linear|radial|conic)-gradient\(", p) for p in split_top(core, ",") if p.strip()) and "gradient" in core:
                    nm = "background-image"
                elif re.fullmatch(r"(#[0-9A-Fa-f]{3,8}|rgba?\([^)]*\))", core.strip()):
                    nm = "background-color"
            decls.append(nm + ": " + nv)
        if not decls: continue
        # a "background" shorthand resets clip, size and position: carry the rule's own longhands after it
        if any(re.match(r"background\s*:", x) for x in decls):
            for d in split_top(body, ";"):
                if re.match(r"\s*(-webkit-)?background-(clip|size|position|repeat|origin|attachment|blend-mode)\s*:|\s*-webkit-text-fill-color\s*:|\s*color\s*:\s*transparent", d):
                    k = d.strip()
                    if k and k not in decls: decls.append(k)
        sels = [w for w in (wrap_sel(s) for s in split_top(pre, ",")) if w]
        if sels: out.append(", ".join(sels) + " { " + "; ".join(decls) + "; }")
    return out

parts = ["/* =====================================================================\n   Vaikunth Desk · vk-kesari.css: the \"Kesari\" theme (saffron, white and green).\n   GENERATED by src/Vaikunth.UI/tools/gen_kesari.py from the light rules + tools/kesari_extra.css at the end.\n   Regenerate after changing a style sheet. Loaded last (kesari.css bundle).\n   ===================================================================== */"]
for rel in SOURCES:
    p = os.path.join(SRC, rel)
    if not os.path.exists(p): continue
    rules = process(open(p, encoding="utf-8").read())
    if rules: parts.append("/* ---- from " + rel.split("/wwwroot/css/")[-1] + " ---- */\n" + "\n".join(rules))
parts.append("/* ---- hand-written (tools/kesari_extra.css) ---- */\n" + open(EXTRA, encoding="utf-8").read())
open(OUT, "w", encoding="utf-8").write("\n".join(parts) + "\n")
print("wrote", OUT, sum(p.count("\n") for p in parts), "lines")
