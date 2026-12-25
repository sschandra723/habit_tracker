"""Builds the sky data for the frontend from the d3-celestial catalogue (BSD-3-Clause, (c) 2015 Olaf Frohn).

  constellations.json  the 11 constellations. Each has exactly as many real stars as it has days,
                       in the order they light up, plus the lines of its figure.
  field.bin            every star down to magnitude 6, and a few thousand specks for the Milky Way.
"""
import collections, json, math, pathlib, struct, sys
import numpy as np
from scipy.optimize import linear_sum_assignment
from PIL import Image, ImageChops, ImageDraw, ImageFilter

D = pathlib.Path(__file__).parent / "node_modules/d3-celestial/data"
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
load = lambda name: json.loads((D / name).read_text())

CONSTELLATIONS = [  # abbreviation, name, genitive, days
    ("Cru", "Crux", "Crucis", 5), ("Tri", "Triangulum", "Trianguli", 7), ("Ari", "Aries", "Arietis", 10),
    ("Lyr", "Lyra", "Lyrae", 14), ("Cas", "Cassiopeia", "Cassiopeiae", 21), ("Ori", "Orion", "Orionis", 30),
    ("Sco", "Scorpius", "Scorpii", 45), ("Her", "Hercules", "Herculis", 60), ("Per", "Perseus", "Persei", 90),
    ("And", "Andromeda", "Andromedae", 120), ("Oph", "Ophiuchus", "Ophiuchi", 150)]

# Names approved by the International Astronomical Union. The catalogue mixes in old and informal ones, so only these are used.
PROPER = {677: "Alpheratz", 5447: "Mirach", 6411: "Adhil", 7513: "Titawin", 7607: "Nembus", 9640: "Almach", 116076: "Veritate",
          8832: "Mesarthim", 8903: "Sheratan", 9884: "Hamal", 13061: "Lilii Borea", 13209: "Bharani", 14838: "Botein",
          746: "Caph", 2920: "Fulu", 3179: "Schedar", 3821: "Achird", 4422: "Castula", 6686: "Ruchbah", 8886: "Segin",
          59747: "Imai", 60260: "Ginan", 60718: "Acrux", 61084: "Gacrux", 62434: "Mimosa",
          79043: "Marsic", 80463: "Cujam", 80816: "Kornephoros", 84345: "Rasalgethi", 84379: "Sarin", 85693: "Maasym",
          90191: "Alathfar", 91262: "Vega", 92420: "Sheliak", 93194: "Sulafat", 94481: "Aladfar",
          79593: "Yed Prior", 79882: "Yed Posterior", 80883: "Marfik", 84012: "Sabik", 84405: "Guniibuu", 86032: "Rasalhague", 86742: "Cebalrai",
          22449: "Tabit", 24436: "Rigel", 25336: "Bellatrix", 25930: "Mintaka", 26207: "Meissa", 26241: "Hatysa", 26311: "Alnilam",
          26727: "Alnitak", 27366: "Saiph", 27989: "Betelgeuse",
          13268: "Miram", 14576: "Algol", 14668: "Misam", 15863: "Mirfak", 17448: "Atik", 18614: "Menkib",
          78104: "Iklil", 78265: "Fang", 78401: "Dschubba", 78820: "Acrab", 79374: "Jabbah", 80112: "Alniyat", 80763: "Antares",
          81266: "Paikauhale", 82396: "Larawag", 82514: "Xamidimura", 82545: "Pipirima", 85696: "Lesath", 85927: "Shaula", 86228: "Sargas", 87261: "Fuyue",
          8796: "Mothallah"}
GREEK = dict(zip("αβγδεζηθικλμνξοπρστυφχψω", "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi Psi Omega".split()))

Star = collections.namedtuple("Star", "hip ra dec mag bv")
def number(text, default=0.6):
    try: return float(text)
    except (TypeError, ValueError): return default
def stars_from(name):
    return [Star(f["id"], f["geometry"]["coordinates"][0], f["geometry"]["coordinates"][1], f["properties"]["mag"], number(f["properties"]["bv"]))
            for f in load(name)["features"]]
names = load("starnames.json")
GENITIVE = {f["id"]: f["properties"]["gen"] for f in load("constellations.json")["features"]}
faint = [s for s in stars_from("stars.8.json") if s.mag <= 6.6]

def vec(ra, dec):
    a, d = math.radians(ra), math.radians(dec)
    return (math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d))
def sep(p, q): return math.degrees(math.acos(max(-1, min(1, sum(a * b for a, b in zip(vec(*p), vec(*q)))))))

# ── Which stars belong to a constellation ─────────────────────────────
def inside(ra, dec, ring):
    pts = [((x - ra + 180) % 360 - 180, y) for x, y in ring]
    hit = False
    for (xi, yi), (xj, yj) in zip(pts, pts[-1:] + pts[:-1]):
        if abs(xi - xj) < 180 and (yi > dec) != (yj > dec) and 0 < (xj - xi) * (dec - yi) / (yj - yi) + xi: hit = not hit
    return hit
bounds = {f["id"]: f["geometry"]["coordinates"][0] for f in load("constellations.bounds.json")["features"] if f["id"] in {c[0] for c in CONSTELLATIONS}}
lines = {f["id"]: f["geometry"]["coordinates"] for f in load("constellations.lines.json")["features"]}

def members(code):
    ring = bounds[code]
    m = np.mean([vec(*p) for p in ring], axis=0); m /= np.linalg.norm(m)
    middle = (math.degrees(math.atan2(m[1], m[0])), math.degrees(math.asin(m[2])))
    # Where the catalogue says which constellation a star is in, believe it over the boundary test
    return [s for s in faint if names.get(str(s.hip), {}).get("c", code) == code and sep((s.ra, s.dec), middle) < 45 and inside(s.ra, s.dec, ring)]

def label(s):
    n = names.get(str(s.hip), {})
    genitive, bayer, designation = GENITIVE.get(n.get("c")), n.get("bayer", ""), None
    if bayer and bayer[0] in GREEK: designation = f"{GREEK[bayer[0]]}{bayer[1:]} {genitive}"
    elif n.get("flam"): designation = f"{n['flam']} {genitive}"
    elif bayer: designation = f"{bayer} {genitive}"
    elif n.get("var"):
        v = n["var"]; designation = f"{'V' + v[1:].lstrip('0') if v[0] == 'V' and v[1:].isdigit() else v} {genitive}"
    designation = designation or f"HIP {s.hip}"
    return PROPER.get(s.hip, designation), designation

def middle_of(stars):
    v = np.array([vec(s.ra, s.dec) for s in stars])
    c = (v.max(0) + v.min(0)) / 2; c /= np.linalg.norm(c)
    return math.degrees(math.atan2(c[1], c[0])) % 360, math.degrees(math.asin(c[2]))

# ── The order the stars light up in ───────────────────────────────────
def ordered(code, days):
    everyone = sorted(members(code), key=lambda s: s.mag)
    nearest = lambda v: min(faint, key=lambda s: sep((s.ra, s.dec), v))
    figure, edges = [], []
    for run in lines[code]:
        ids = [nearest(tuple(v)) for v in run]
        for s in ids:
            if s not in figure: figure.append(s)
        edges += [(a, b) for a, b in zip(ids, ids[1:]) if a != b and (b, a) not in edges and (a, b) not in edges]
    assert len(figure) <= days, (code, len(figure))

    # Walk the figure from its brightest star, always stepping to a star joined to one already lit,
    # so every new star of the figure can draw a line back to the rest.
    links = collections.defaultdict(list)
    for a, b in edges: links[a].append(b); links[b].append(a)
    walk, seen = [], set()
    def visit(s):
        walk.append(s); seen.add(s)
        for t in sorted(links[s], key=lambda t: (-len(links[t]), t.mag)):
            if t not in seen: visit(t)
    for s in sorted(figure, key=lambda s: s.mag):
        if s not in seen: visit(s)

    # Space the figure evenly over the goal, first star on the first day and last star on the last.
    # The days between go to the brightest remaining stars, each placed in the gap whose line it sits
    # closest to, so the light seems to travel along the figure.
    # Stars far from the figure are only used when there aren't enough near it.
    m = middle_of(figure)
    size = max(sep(m, (s.ra, s.dec)) for s in figure)
    extra, limit = [], 1.4
    while len(extra) < days - len(figure):
        extra = [s for s in everyone if s not in seen and sep(m, (s.ra, s.dec)) <= size * limit][:days - len(figure)]
        limit += 0.05
    due = [round(i * (days - 1) / (len(walk) - 1)) for i in range(len(walk))]
    slots = [i for i in range(1, len(walk)) for _ in range(due[i] - due[i - 1] - 1)]
    parent = [None] + [min((p for p in range(i) if walk[p] in links[walk[i]]), key=lambda p: i - p, default=i - 1) for i in range(1, len(walk))]
    def along(s, i):
        """How far along line i the star is (0 to 1), and how far away from it."""
        p, q, x = (np.array(vec(t.ra, t.dec)) for t in (walk[parent[i]], walk[i], s))
        t = float(np.clip(np.dot(x - p, q - p) / np.dot(q - p, q - p), 0, 1))
        return t, float(np.linalg.norm(x - (p + t * (q - p))))
    order = [None] * days
    for i, s in zip(due, walk): order[i] = s
    if slots:
        rows, cols = linear_sum_assignment([[along(s, i)[1] for i in slots] for s in extra])
        filled = collections.defaultdict(list)
        for r, c in zip(rows, cols): filled[slots[c]].append(extra[r])
        for i, group in filled.items():
            for day, s in zip(range(due[i - 1] + 1, due[i]), sorted(group, key=lambda s: along(s, i)[0])): order[day] = s
    return order, edges, everyone

result = []
for code, name, genitive, days in CONSTELLATIONS:
    order, edges, everyone = ordered(code, days)
    assert len(order) == len(set(order)) == days
    figure = {s for e in edges for s in e}
    ra, dec = middle_of(figure)
    spread = max(sep((ra, dec), (s.ra, s.dec)) for s in figure)
    reach = max(sep((ra, dec), (s.ra, s.dec)) for s in order)
    rank = {s: i + 1 for i, s in enumerate(everyone)}
    stars = []
    for s in order:
        title, designation = label(s)
        stars.append([round(s.ra % 360, 3), round(s.dec, 3), round(s.mag, 2), round(s.bv, 2), rank.get(s, 0), title] + ([designation] if designation != title else []))
    index = {s: i for i, s in enumerate(order)}
    result.append({"id": name.lower(), "name": name, "days": days, "ra": round(ra, 2), "dec": round(dec, 2), "radius": round(reach, 1),
                   "lines": sorted([sorted((index[a], index[b])) for a, b in edges], key=lambda e: e[1]), "stars": stars})
    marks = sorted(index[s] + 1 for s in figure)
    print(f"{name:12s} {days:3d} days, figure radius {spread:.1f}, all stars {reach:.1f}, faintest {max(s.mag for s in order):.2f}, figure stars on days {marks}")
(OUT / "constellations.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")).replace('{"id"', '\n{"id"').replace("}]", "}\n]") + "\n")

# ── Milky Way ─────────────────────────────────────────────────────────
W, H = 1440, 720
level = np.zeros((H, W))
for f in load("mw.json")["features"]:
    layer = np.zeros((H, W), bool)
    for ring in (r for poly in f["geometry"]["coordinates"] for r in poly):
        u = [ring[0][0]]
        for a, b in zip(ring, ring[1:]): u.append(u[-1] + ((b[0] - a[0] + 180) % 360 - 180))
        pts = list(zip(u, [p[1] for p in ring]))
        if abs(u[-1] - u[0]) > 1: pts += [(u[-1], -91), (u[0], -91)]  # goes all the way round: take everything south of it
        for off in (-360, 0, 360):
            one = Image.new("1", (W, H))
            ImageDraw.Draw(one).polygon([((x + off + 180) / 360 * W, (90 - y) / 180 * H) for x, y in pts], fill=1)
            layer ^= np.array(one)
    level += layer
wide = np.concatenate([level, level, level], axis=1) * 45
soft = np.array(Image.fromarray(wide.clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(5)))[:, W:2 * W] / 45.0
Image.fromarray((soft * 50).clip(0, 255).astype("uint8")).save(pathlib.Path(__file__).parent / "mw_check.png")
rng = np.random.default_rng(20261225)
specks = []
while len(specks) < 6500:
    ra, dec = rng.uniform(-180, 180), math.degrees(math.asin(rng.uniform(-1, 1)))
    d = soft[min(H - 1, int((90 - dec) / 180 * H)), min(W - 1, int((ra + 180) / 360 * W))]
    if rng.uniform(0, 4.5) < d ** 1.15: specks.append((ra % 360, dec))

field = sorted(stars_from("stars.6.json"), key=lambda s: s.mag)
blob = struct.pack("<HH", len(field), len(specks))
blob += b"".join(struct.pack("<HhBB", round(s.ra % 360 / 360 * 65535), round(s.dec / 90 * 32767), round((min(s.mag, 6.5) + 2) * 30), round((max(-0.4, min(2.1, s.bv)) + 0.4) * 100)) for s in field)
blob += b"".join(struct.pack("<Hh", round(ra / 360 * 65535), round(dec / 90 * 32767)) for ra, dec in specks)
(OUT / "field.bin").write_bytes(blob)
print("field stars", len(field), "| specks", len(specks), "| field.bin", len(blob), "bytes | constellations.json", (OUT / "constellations.json").stat().st_size, "bytes")
