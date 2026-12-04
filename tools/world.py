#!/usr/bin/env python3
"""Builds the world of Guerra di Corsa (world/): Le Mude's world, copied, and the ports and sea
lanes the age of the corsairs adds to it.

1. world/mude/: Le Mude's world files (ports, coasts, rivers, lanes, powers, routes, goods,
   timeline), copied unchanged from a Lilienstern checkout (https://github.com/sirmmo/lilienstern,
   games/mude/world/), with world/mude/SOURCE.toml recording the commit and each file's sha256.
   The two games are one world: the port ids are Le Mude's, and its lanes are the network.
2. world/corsa/ports.geojson: the ports added for 1500-1650 (Livorno, Valletta, Senj, Toulon,
   Cagliari, Bona, Djerba, Valona, Santa Maura...), in Le Mude's format: Wikidata items (CC0) for
   identity, names and coordinates (P625), checked against expected points.
3. world/corsa/lanes.geojson: the sea lanes from the new ports into Le Mude's network, routed by
   Le Mude's own router (tools/mude-world.py, imported read-only from the checkout: A* over a
   raster of Natural Earth's land, straightened and smoothed), so new and old lanes look alike.

    python3 tools/world.py [path to a lilienstern checkout]   (default /srv/lilienstern, or $LILIENSTERN)
    python3 tools/world.py --copy-only                         (step 1 only)

Standard library only. Downloads (Wikidata, Natural Earth) are cached in tools/.cache/ (ignored by
git), so later builds work offline and give the same files. Nothing is written into the checkout:
the router module is loaded with bytecode writing off and its cache pointed here.
"""
import hashlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "world")
CACHE = os.path.join(ROOT, "tools", ".cache")
WIKIDATA = "https://www.wikidata.org/w/api.php"
AGENT = {"User-Agent": "world-data-script/0.1 (python-urllib; cached, run by hand)"}
MUDE_FILES = ["README.md", "ports.geojson", "coast.geojson", "rivers.geojson", "lanes.geojson",
              "powers.toml", "routes.toml", "goods.toml", "timeline.toml"]

# The ports of the corsairs' age: id, Wikidata item and its English label (checked), the expected
# point (lat, lon; checked within 6 km), modern English and Italian names, the name used in the
# 16th-17th century by Italian, Spanish or Ottoman sources with a note, the sea it lies in, and
# the years it is in the game (a port before it existed as such, Valletta before 1566, is closed).
PORTS = [
    ("livorno", "Q6761", "Livorno", (43.55, 10.31), "Livorno", "Livorno",
     "Livorno", "Medici Tuscany's port, a free port by the Livornine of 1591-93 and base of the galleys of the Knights of Santo Stefano.", "tyrrhenian", None, None),
    ("birgu", "Q752346", "Birgu", (35.888, 14.522), "Birgu", "Vittoriosa",
     "il Borgo", "The Knights' town on the Grand Harbour from 1530 (Città Vittoriosa after the siege of 1565).", "sicily", None, None),
    ("valletta", "Q23800", "Valletta", (35.898, 14.512), "Valletta", "La Valletta",
     "la Valletta", "The new city of the Order, founded on 28 March 1566 across the Grand Harbour from the Borgo.", "sicily", 1566, None),
    ("senj", "Q259466", "Senj", (44.99, 14.90), "Senj", "Segna",
     "Segna", "Italian name of the Habsburg frontier town under the Velebit, base of the Uskoks until 1618.", "adriatic", None, None),
    ("toulon", "Q44160", "Toulon", (43.12, 5.93), "Toulon", "Tolone",
     "Tolone", "French royal port; Hayreddin Barbarossa's fleet wintered there in 1543-44.", "tyrrhenian", None, None),
    ("cagliari", "Q1897", "Cagliari", (39.22, 9.11), "Cagliari", "Cagliari",
     "Caller", "Catalan and Spanish Caller, the capital of the Kingdom of Sardinia.", "tyrrhenian", None, None),
    ("trapani", "Q13664", "Trapani", (38.02, 12.51), "Trapani", "Trapani",
     "Trapani", "Sicily's western port, facing Tunis and the Sicilian channel.", "sicily", None, None),
    ("bona", "Q45942", "Annaba", (36.90, 7.76), "Annaba", "Annaba",
     "Bona", "Italian and Spanish Bona (ancient Hippo); sacked by the galleys of Santo Stefano in 1607.", "barbary", None, None),
    ("bugia", "Q59975", "Béjaïa", (36.75, 5.08), "Béjaïa", "Bugia",
     "Bugia", "Spanish 1510-1555, then taken by Salah Rais for Algiers.", "barbary", None, None),
    ("biserta", "Q189546", "Bizerte", (37.27, 9.87), "Bizerte", "Biserta",
     "Biserta", "Italian name; a corsair harbour of the Tunisian coast.", "barbary", None, None),
    ("djerba", "Q995360", "Houmt Souk", (33.88, 10.86), "Djerba (Houmt Souk)", "Gerba",
     "le Gerbe", "Italian 'le Gerbe' (the island); the battle of 1560 was fought off it. The port is Houmt Souk.", "barbary", None, None),
    ("valona", "Q159610", "Vlorë", (40.47, 19.49), "Vlorë", "Valona",
     "la Valona", "Ottoman port at the mouth of the Adriatic, a base of Barbary and Ottoman corsairs; Venice burnt the corsair galleys there in 1638.", "adriatic", None, None),
    ("durazzo", "Q83285", "Durrës", (41.32, 19.45), "Durrës", "Durazzo",
     "Durazzo", "Italian name of the Albanian port, Ottoman from 1501.", "adriatic", None, None),
    ("santa-maura", "Q941736", "Lefkada", (38.83, 20.71), "Lefkada", "Santa Maura",
     "Santa Maura", "Italian name of Lefkada and its fortress, Ottoman (Venetian 1502-03), a corsair lair.", "ionian", None, None),
    ("prevesa", "Q213898", "Preveza", (38.96, 20.75), "Preveza", "Prevesa",
     "la Prevesa", "Ottoman fortress at the mouth of the Gulf of Arta; the battle of 1538.", "ionian", None, None),
    ("lepanto", "Q782278", "Nafpaktos", (38.39, 21.83), "Nafpaktos", "Lepanto",
     "Lepanto", "Venetian until 1499, then Ottoman; the battle of 1571 was fought off the Curzolari islands to the west.", "ionian", None, None),
    ("zante", "Q144869", "Zakynthos", (37.78, 20.90), "Zakynthos", "Zante",
     "il Zante", "Venetian from 1485: 'Zante, fior di Levante'.", "ionian", None, None),
    ("cerigo", "Q11855334", "Kythera", (36.15, 22.99), "Kythira", "Cerigo",
     "Cerigo", "Venetian island between the Morea and Crete, a watch post on the corsairs' road.", "aegean", None, None),
    ("navarino", "Q7263152", "Pylos", (36.91, 21.70), "Pylos", "Navarino",
     "Navarino", "Ottoman from 1500, its bay a fleet anchorage.", "ionian", None, None),
    ("patrasso", "Q133123", "Patras", (38.25, 21.73), "Patras", "Patrasso",
     "Patrasso", "Ottoman port of the Morea; the currants and silk trade.", "ionian", None, None),
    ("mitilene", "Q189059", "Mytilene", (39.11, 26.55), "Mytilene", "Mitilene",
     "Metelino", "Italian Metelino (Lesbos); birthplace of the Barbarossa brothers.", "aegean", None, None),
    ("gallipoli", "Q216907", "Gelibolu", (40.41, 26.67), "Gelibolu", "Gallipoli",
     "Gallipoli", "The Ottoman fleet's first arsenal and anchorage at the Dardanelles.", "straits", None, None),
    ("smirne", "Q35997", "İzmir", (38.42, 27.14), "İzmir", "Smirne",
     "Smirne", "Rising in the 17th century as the great port of the Levant trade.", "aegean", None, None),
    ("canea", "Q182299", "Chania", (35.51, 24.02), "Chania", "La Canea",
     "la Canea", "Venetian until the Ottoman landing of 1645.", "aegean", None, None),
    ("ancona", "Q3415", "Ancona", (43.62, 13.51), "Ancona", "Ancona",
     "Ancona", "The Papal State's Adriatic port, where Ragusan and Ottoman merchants traded.", "adriatic", None, None),
    ("otranto", "Q52174", "Otranto", (40.15, 18.49), "Otranto", "Otranto",
     "Otranto", "Apulian port of the Kingdom of Naples, at the mouth of the Adriatic.", "adriatic", None, None),
    ("spalato", "Q1663", "Split", (43.51, 16.44), "Split", "Spalato",
     "Spalato", "Venetian; from 1592 the 'scala' where the caravans from the Ottoman Balkans met Venice's galleys.", "adriatic", None, None),
    ("cattaro", "Q171080", "Kotor", (42.42, 18.77), "Kotor", "Cattaro",
     "Cattaro", "Venetian fortress-port at the head of its bay.", "adriatic", None, None),
    ("lesina", "Q6031", "Hvar", (43.17, 16.44), "Hvar", "Lesina",
     "Lesina", "Venetian island town, a base of the Gulf's patrol galleys.", "adriatic", None, None),
    ("trieste", "Q546", "Trieste", (45.65, 13.77), "Trieste", "Trieste",
     "Trieste", "Habsburg port at the head of the Adriatic.", "adriatic", None, None),
    ("fiume", "Q1647", "Rijeka", (45.33, 14.44), "Rijeka", "Fiume",
     "Fiume", "Habsburg port of the Kvarner, near the Uskoks' Senj.", "adriatic", None, None),
    ("civitavecchia", "Q242533", "Civitavecchia", (42.09, 11.80), "Civitavecchia", "Civitavecchia",
     "Civitavecchia", "Port of Rome and of the papal galleys.", "tyrrhenian", None, None),
    ("portoferraio", "Q157856", "Portoferraio", (42.81, 10.32), "Portoferraio", "Portoferraio",
     "Cosmopoli", "Cosimo I's fortified port on Elba, from 1548.", "tyrrhenian", None, None),
    ("nizza", "Q33959", "Nice", (43.70, 7.27), "Nice", "Nizza",
     "Nizza", "Savoyard port, besieged by the French and Ottoman fleets in 1543.", "tyrrhenian", None, None),
    ("bastia", "Q134698", "Bastia", (42.70, 9.45), "Bastia", "Bastia",
     "Bastia", "Genoese capital of Corsica.", "tyrrhenian", None, None),
    ("ajaccio", "Q40104", "Ajaccio", (41.92, 8.74), "Ajaccio", "Ajaccio",
     "Aiazzo", "Genoese town on Corsica's west coast.", "tyrrhenian", None, None),
    ("cartagena", "Q162615", "Cartagena", (37.60, -0.98), "Cartagena", "Cartagena",
     "Cartagena", "Base of the galleys of Spain.", "spain", None, None),
    ("mahon", "Q49550", "Mahón", (39.89, 4.26), "Mahón", "Mahón",
     "Maone", "Minorca's harbour, sacked by Barbarossa in 1535.", "spain", None, None),
    ("ibiza", "Q473914", "Ibiza", (38.91, 1.43), "Ibiza", "Ibiza",
     "Ivizza", "The Spanish island's walled town and salt works.", "spain", None, None),
    ("sale", "Q466046", "Salé", (34.04, -6.80), "Salé", "Salé",
     "Salé", "On the Atlantic; with Rabat the corsair republic of the Bou Regreg after 1627.", "atlantic", None, None),
    ("tetuan", "Q185157", "Tétouan", (35.57, -5.37), "Tétouan", "Tetuán",
     "Tetuán", "Corsair harbour near the Strait, settled by refugees from Granada.", "spain", None, None),
    ("cherchell", "Q1617666", "Cherchell", (36.61, 2.19), "Cherchell", "Cherchell",
     "Sargel", "Spanish and Italian Sargel, west of Algiers; held by the Barbarossa brothers.", "barbary", None, None),
    ("gaeta", "Q128089", "Gaeta", (41.21, 13.57), "Gaeta", "Gaeta",
     "Gaeta", "Fortress-port of the Kingdom of Naples.", "tyrrhenian", None, None),
    ("reggio", "Q8471", "Reggio Calabria", (38.11, 15.65), "Reggio Calabria", "Reggio Calabria",
     "Reggio", "Sacked by Barbary fleets in 1543 and 1594.", "sicily", None, None),
]

# The new legs (each in a sea): new ports into Le Mude's network, and a few new crossings.
LEGS = {
    "livorno-pisa": "tyrrhenian", "livorno-genova": "tyrrhenian", "livorno-portoferraio": "tyrrhenian",
    "livorno-bastia": "tyrrhenian", "portoferraio-civitavecchia": "tyrrhenian", "civitavecchia-gaeta": "tyrrhenian",
    "gaeta-napoli": "tyrrhenian", "napoli-reggio": "tyrrhenian", "reggio-messina": "sicily",
    "genova-nizza": "tyrrhenian", "nizza-toulon": "tyrrhenian", "toulon-marsiglia": "tyrrhenian",
    "bastia-genova": "tyrrhenian", "ajaccio-toulon": "tyrrhenian", "ajaccio-cagliari": "tyrrhenian",
    "ajaccio-bastia": "tyrrhenian", "cagliari-palermo": "tyrrhenian", "cagliari-tunisi": "barbary",
    "cagliari-maiorca": "spain", "cagliari-trapani": "sicily", "cagliari-biserta": "barbary",
    "trapani-palermo": "sicily", "trapani-tunisi": "sicily", "trapani-birgu": "sicily",
    "birgu-siracusa": "sicily", "birgu-tripoli": "sicily", "valletta-siracusa": "sicily",
    "valletta-tripoli": "sicily", "valletta-trapani": "sicily", "birgu-valletta": "sicily",
    "biserta-tunisi": "barbary", "biserta-bona": "barbary", "bona-bugia": "barbary",
    "bugia-algeri": "barbary", "algeri-cherchell": "barbary", "cherchell-orano": "barbary",
    "djerba-tripoli": "barbary", "djerba-tunisi": "barbary", "djerba-birgu": "sicily",
    "tetuan-malaga": "spain", "tetuan-cadice": "spain", "sale-cadice": "atlantic", "sale-lisbona": "atlantic",
    "cartagena-valenza": "spain", "cartagena-orano": "spain", "cartagena-malaga": "spain", "cartagena-algeri": "spain",
    "mahon-maiorca": "spain", "mahon-barcellona": "spain", "mahon-algeri": "spain", "mahon-cagliari": "spain",
    "ibiza-valenza": "spain", "ibiza-maiorca": "spain", "ibiza-algeri": "spain",
    "senj-fiume": "adriatic", "fiume-trieste": "adriatic", "trieste-venezia": "adriatic", "senj-zara": "adriatic",
    "senj-parenzo": "adriatic", "trieste-parenzo": "adriatic", "lesina-spalato": "adriatic", "spalato-zara": "adriatic",
    "lesina-ragusa": "adriatic", "lesina-zara": "adriatic", "ragusa-cattaro": "adriatic", "cattaro-durazzo": "adriatic",
    "durazzo-valona": "adriatic", "valona-otranto": "adriatic", "valona-corfu": "adriatic", "ancona-venezia": "adriatic",
    "ancona-zara": "adriatic", "ancona-spalato": "adriatic", "ancona-lesina": "adriatic", "otranto-corfu": "ionian",
    "otranto-reggio": "ionian", "otranto-ragusa": "adriatic",
    "corfu-santa-maura": "ionian", "santa-maura-prevesa": "ionian", "corfu-prevesa": "ionian",
    "santa-maura-zante": "ionian", "zante-patrasso": "ionian", "patrasso-lepanto": "ionian",
    "zante-navarino": "ionian", "navarino-modone": "ionian", "modone-cerigo": "aegean", "cerigo-candia": "aegean",
    "cerigo-negroponte": "aegean", "cerigo-canea": "aegean", "canea-candia": "aegean", "canea-modone": "aegean",
    "zante-messina": "ionian", "mitilene-scio": "aegean", "mitilene-gallipoli": "straits",
    "gallipoli-costantinopoli": "straits", "smirne-scio": "aegean", "smirne-focea": "aegean",
    "negroponte-gallipoli": "straits", "rodi-smirne": "aegean", "candia-famagosta": "levant",
}


def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        print("downloading", url[:120])
        for k in range(8):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=300) as r:
                    data = r.read()
                break
            except urllib.error.HTTPError as e:
                if e.code != 429 or k == 7:
                    raise
                time.sleep(10 * (k + 1))
        with open(path + ".part", "wb") as f:
            f.write(data)
        os.replace(path + ".part", path)
        time.sleep(1.0)
    return path


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def copy_mude(lil):
    src = os.path.join(lil, "games", "mude", "world")
    if not os.path.isfile(os.path.join(src, "ports.geojson")):
        sys.exit("no Le Mude world at %s" % src)
    commit = subprocess.run(["git", "-C", lil, "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip() or "unknown"
    dirty = subprocess.run(["git", "-C", lil, "status", "--porcelain", "--", "games/mude/world"],
                           capture_output=True, text=True).stdout.strip()
    dst = os.path.join(OUT, "mude")
    os.makedirs(dst, exist_ok=True)
    lines = ["# Le Mude's world, copied unchanged by tools/world.py: do not edit these files here;",
             "# change them in Lilienstern (games/mude/world/) and copy them again.",
             'repository = "https://github.com/sirmmo/lilienstern"',
             'path = "games/mude/world"',
             'commit = "%s"' % commit,
             "uncommitted_changes = %s" % ("true" if dirty else "false"),
             'copied = "%s"' % time.strftime("%Y-%m-%d", time.gmtime()),
             "", "[sha256]"]
    for name in MUDE_FILES:
        shutil.copyfile(os.path.join(src, name), os.path.join(dst, name))
        lines.append('"%s" = "%s"' % (name, sha256(os.path.join(dst, name))))
    with open(os.path.join(dst, "SOURCE.toml"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("copied Le Mude's world from %s at %s%s" % (src, commit[:12], " (with uncommitted changes)" if dirty else ""))


def haversine(lon1, lat1, lon2, lat2):
    import math
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * 6371.0088 * math.asin(min(1.0, math.sqrt(a)))


def wikidata(qids):
    out = {}
    qids = sorted(set(qids))
    for i in range(0, len(qids), 50):
        batch = qids[i:i + 50]
        url = WIKIDATA + "?" + urllib.parse.urlencode({
            "action": "wbgetentities", "ids": "|".join(batch), "props": "labels|claims",
            "languages": "en|it", "format": "json"})
        key = hashlib.sha1(url.encode()).hexdigest()[:12]
        with open(fetch(url, "wikidata-%s.json" % key), encoding="utf-8") as f:
            data = json.load(f)
        for q in batch:
            e = data["entities"][q]
            coord = None
            for c in e.get("claims", {}).get("P625", []):
                v = c["mainsnak"].get("datavalue", {}).get("value")
                if v and c.get("rank") != "deprecated":
                    # the first statement, unless another is marked preferred
                    if coord is None or c.get("rank") == "preferred":
                        coord = (v["latitude"], v["longitude"])
                    if c.get("rank") == "preferred":
                        break
            out[q] = {"en": e.get("labels", {}).get("en", {}).get("value"),
                      "it": e.get("labels", {}).get("it", {}).get("value"), "coord": coord}
    return out


def corsa_ports(mude_ids):
    wd = wikidata([p[1] for p in PORTS])
    feats = []
    for (pid, qid, label, expect, name_en, name_it, period, note, sea, since, until) in PORTS:
        if pid in mude_ids:
            sys.exit("%s is already one of Le Mude's ports" % pid)
        item = wd[qid]
        if item["en"] != label:
            print("  warning: %s %s is labelled %r, expected %r" % (pid, qid, item["en"], label))
        if not item["coord"]:
            sys.exit("%s %s has no coordinates (P625)" % (pid, qid))
        lat, lon = item["coord"]
        off = haversine(expect[1], expect[0], lon, lat)
        if off > 6:
            sys.exit("%s %s is %.1f km from the expected point: wrong item?" % (pid, qid, off))
        feats.append({"type": "Feature", "id": pid, "geometry": {"type": "Point", "coordinates": [round(lon, 3), round(lat, 3)]},
                      "properties": {"id": pid, "name_en": name_en, "name_it": name_it, "name_period": period,
                                     "name_period_note": note, "wikidata": qid,
                                     "wikidata_label_en": item["en"], "wikidata_label_it": item["it"],
                                     "sea": sea, "from": since, "until": until,
                                     "lat": round(lat, 3), "lon": round(lon, 3), "coord_source": "Wikidata %s (P625)" % qid}})
    return feats


def load_router(lil):
    """Le Mude's tools/mude-world.py as a module, writing nothing into the checkout."""
    sys.dont_write_bytecode = True
    path = os.path.join(lil, "tools", "mude-world.py")
    spec = importlib.util.spec_from_file_location("mude_world", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    mod.CACHE = os.path.join(CACHE, "mude")
    mod.OUT = os.path.join(CACHE, "unused")
    # Natural Earth's files are big: reuse the checkout's downloads when they are there.
    os.makedirs(mod.CACHE, exist_ok=True)
    theirs = os.path.join(lil, "tools", ".cache", "mude")
    for name in ("ne_10m_land.geojson", "ne_10m_minor_islands.geojson"):
        mine = os.path.join(mod.CACHE, name)
        if not os.path.exists(mine) and os.path.exists(os.path.join(theirs, name)):
            shutil.copyfile(os.path.join(theirs, name), mine)
    return mod


def corsa_lanes(lil, all_points):
    mw = load_router(lil)
    land = mw.land_polygons()
    with open(os.path.join(OUT, "mude", "coast.geojson"), encoding="utf-8") as f:
        drawn = [f_["geometry"]["coordinates"] for f_ in json.load(f)["features"]]
    mw.LEGS = []
    grid, sea, dist, carved, _ = mw.lanes(land, drawn)
    legs = []
    for key in LEGS:
        parts = key.split("-")
        # ids may hold a hyphen (santa-maura): split where both halves are ports
        for k in range(1, len(parts)):
            a, b = "-".join(parts[:k]), "-".join(parts[k:])
            if a in all_points and b in all_points:
                legs.append((a, b))
                break
        else:
            sys.exit("leg %s: unknown ports" % key)
    feats = mw.route(sea, dist, carved, all_points, legs)
    for f in feats:
        f["properties"]["sea"] = LEGS["%s-%s" % (f["properties"]["from"], f["properties"]["to"])]
    bad = mw.check(feats, drawn, all_points)
    print("  %d new lanes touch the drawn coast" % bad)
    return feats


def write(name, features):
    path = os.path.join(OUT, "corsa", name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print("wrote %s (%d KB)" % (os.path.relpath(path, ROOT), (os.path.getsize(path) + 1023) // 1024))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    lil = args[0] if args else os.environ.get("LILIENSTERN", "/srv/lilienstern")
    copy_mude(lil)
    if "--copy-only" in sys.argv:
        return
    with open(os.path.join(OUT, "mude", "ports.geojson"), encoding="utf-8") as f:
        mude = json.load(f)["features"]
    print("ports")
    feats = corsa_ports({p["id"] for p in mude})
    write("ports.geojson", feats)
    points = {p["id"]: tuple(p["geometry"]["coordinates"]) for p in mude + feats}
    print("lanes")
    write("lanes.geojson", corsa_lanes(lil, points))


if __name__ == "__main__":
    main()
