import re, sys, pathlib
root = pathlib.Path(sys.argv[1])
files = [p for p in root.rglob("*") if p.suffix in (".css", ".js", ".html") and "vendor" not in p.parts and p.name != "sw.js"]
HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")
FUNC = re.compile(r"\b(rgba?|hsla?)\(")
UNIT = re.compile(r"(?<![\w.-])(\d*\.?\d+)(px|rem|em|ms|s|pt)\b")
ALLOW_LINE = [re.compile(r'<meta name="theme-color" content="#0e1116">'), re.compile(r"@font-face")]
ALLOW_UNIT = [re.compile(r"\b(border(-top|-bottom|-left|-right)?(-width)?):\s*[12]px\b"), re.compile(r"letter-spacing:\.06em")]
problems = 0
for f in files:
    for n, line in enumerate(f.read_text().splitlines(), 1):
        if any(a.search(line) for a in ALLOW_LINE):
            continue
        hits = []
        if f.suffix != ".js" or "style" in line or "color" in line:
            hits += [m.group(0) for m in HEX.finditer(line) if f.suffix != ".js" or re.search(r"['\"]#[0-9a-fA-F]{3,8}['\"]", line)]
        hits += [m.group(0) for m in FUNC.finditer(line)]
        if f.suffix in (".css", ".html") or "style=" in line:
            clean = line
            for a in ALLOW_UNIT:
                clean = a.sub("", clean)
            hits += [m.group(0) for m in UNIT.finditer(clean) if float(m.group(1)) != 0]
        for h in hits:
            problems += 1
            print(f"{f.relative_to(root)}:{n}: literal {h}")
print(f"{len(files)} files checked, {problems} literal values found")
sys.exit(1 if problems else 0)
