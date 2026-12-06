"""Schritt 3: Gebietsvorschläge für die Solvera Akademie berechnen.

Eingaben:  osm.pkl (Schritt 1, osm_lesen.py) und pv.json (Schritt 2, mastr_pv.py)
Ausgabe:   assets/data/gebietsplanung.json – wird von der Akademie
           (Admin → Gebietsplanung) geladen.

    python3 planen.py osm.pkl pv.json ../../assets/data/gebietsplanung.json

Vorgehen
  1. Wohngebäude aus OSM, Wohneinheiten (WE) je Gebäude geschätzt:
     Haus/Doppelhaushälfte = 1, große Grundfläche = 2, Mehrfamilienhaus
     (apartments, große Gebäude, viele Stockwerke) nach Fläche × Stockwerke.
  2. Gebiet: Regierungsbezirk Karlsruhe bis 42 km um Karlsruhe, dazu die Pfalz
     (Rheinland-Pfalz westlich des Rheins) bis 75 km – Wörth, Kandel, Germersheim,
     Landau, Speyer, Neustadt bis Kaiserslautern.
     Zusammenhängende Siedlungen (Gebäude höchstens 60 m auseinander);
     Weiler und Aussiedlerhöfe (unter 40 WE) fallen weg – schlecht zu laufen.
  3. Je Ort (Ortsteil laut OSM-Grenzen) und Siedlung, getrennt an Autobahnen,
     Bundesstraßen (trunk), Bahnlinien und Flüssen, in Stücke
     geteilt, jedes mit mindestens 250 Häusern (fortgesetzte Halbierung entlang
     der Längsachse → kompakte Gebiete).
  4. Bewertung je Gebiet 0–100: wenig Mehrfamilienhäuser, hohe Häuserdichte,
     wenig Photovoltaik (Marktstammdatenregister je PLZ), kurzer Laufweg.
  5. Reihenfolge: erst der Korridor südlich von Karlsruhe bis Baden-Baden
     (nach Entfernung), danach Ringe um Karlsruhe (je 5 km), im Ring im
     Uhrzeigersinn ab Süden. Ein Ort bleibt immer zusammen.
  Namen, Abzug der bestehenden CRM-Gebiete und Tagesplan macht die Akademie
  live, weil sie dafür den aktuellen Stand aus dem CRM braucht.
"""
import json
import math
import pickle
import sys
from collections import defaultdict
from datetime import date

import numpy as np
import shapely
from shapely.geometry import MultiPoint, Polygon
from shapely.ops import polygonize, unary_union

KA = (49.0069, 8.4037)                 # Karlsruhe, Marktplatz
BADEN = (48.7606, 8.2408)              # Baden-Baden, Leopoldsplatz
MIN_HAEUSER = 250                      # jedes Gebiet hat mindestens so viele Häuser
TEIL_HAEUSER = 270                     # Zielgröße beim Teilen (Puffer, damit nach dem Zuschnitt ≥ 250 bleiben)
RADIUS_BW_KM = 42                      # Regierungsbezirk Karlsruhe
RADIUS_PFALZ_KM = 75                   # Pfalz (bis Kaiserslautern/Landstuhl)
ALLGEMEIN = {'Kernstadt', 'Innenstadt', 'Stadtmitte', 'Altstadt', 'Mitte', 'Stadt', 'Zentrum', 'Kernort', 'Hauptort'}
PFALZ = {                              # Landkreise und kreisfreie Städte der Pfalz
    'Landkreis Germersheim', 'Landkreis Südliche Weinstraße', 'Landau in der Pfalz', 'Landkreis Südwestpfalz',
    'Pirmasens', 'Zweibrücken', 'Landkreis Kaiserslautern', 'Kaiserslautern', 'Landkreis Kusel',
    'Landkreis Bad Dürkheim', 'Neustadt an der Weinstraße', 'Speyer', 'Rhein-Pfalz-Kreis',
    'Ludwigshafen am Rhein', 'Frankenthal (Pfalz)', 'Donnersbergkreis',
}
MFH_GRENZE = 0.4                       # mehr als 40 % der WE in Mehrfamilienhäusern → nicht empfohlen
KOS = math.cos(math.radians(49.0))

WOHNEN = {'house', 'detached', 'semidetached_house', 'terrace', 'apartments', 'residential', 'bungalow', 'farm', 'yes'}
GEWERBE_LANDNUTZUNG = {'commercial', 'industrial', 'retail'}


def xy(lat, lon):
    """lat/lon → Meter (lokal um Karlsruhe, für Abstände und Flächen genau genug)"""
    return (np.asarray(lon) - KA[1]) * 111320 * KOS, (np.asarray(lat) - KA[0]) * 111200


def latlon(x, y):
    return KA[0] + y / 111200, KA[1] + x / (111320 * KOS)


def in_meter(g):
    return shapely.transform(g, lambda c: np.column_stack(xy(c[:, 1], c[:, 0])))


def zahl(s, std=None):
    try:
        v = float(str(s).replace(',', '.').split(';')[0])
        return v if 0 < v < 40 else std
    except (TypeError, ValueError):
        return std


def wohneinheiten(art, flaeche, stock, wohn):
    """Geschätzte Wohneinheiten eines Gebäudes"""
    if wohn:
        try:
            return max(1, int(float(wohn)))
        except ValueError:
            pass
    st = zahl(stock)
    if art in ('house', 'detached', 'bungalow', 'farm'):
        return 2 if flaeche > 260 else 1
    if art == 'semidetached_house':
        return 2 if flaeche > 220 else 1
    if art == 'terrace':
        return 1 if flaeche < 130 else max(1, round(flaeche / 75))
    if art == 'apartments':
        # in manchen Orten sind auch Ein- und Zweifamilienhäuser als „apartments“
        # eingetragen – kleine Grundfläche ohne viele Stockwerke = 2 WE
        if flaeche < 160 and (st or 2) <= 3:
            return 2
        return max(3, round(flaeche * 0.8 * (st or 3) / 80))
    # residential / yes
    if (st or 2) >= 3 and flaeche > 150:
        return max(3, round(flaeche * 0.75 * st / 85))
    if flaeche <= 200:
        return 1
    if flaeche <= 320:
        return 2
    if flaeche <= 600 and not st:
        return 3                      # großes Altbau- oder Hofgebäude
    return max(3, round(flaeche * 0.75 * (st or 2.5) / 85))


def hauptachse_teilen(px, py, we, k):
    """Teilt Punkte in k Gruppen mit ähnlich vielen WE (rekursive Halbierung)."""
    idx = np.arange(len(px))
    if k <= 1 or len(idx) < 2:
        return [idx]
    pts = np.column_stack([px, py])
    m = pts - pts.mean(axis=0)
    _, _, vt = np.linalg.svd(m, full_matrices=False)
    t = m @ vt[0]
    ordnung = np.argsort(t)
    k1 = k // 2
    kum = np.cumsum(we[ordnung])
    schnitt = int(np.searchsorted(kum, kum[-1] * k1 / k)) + 1
    schnitt = min(max(schnitt, 1), len(ordnung) - 1)
    a, b = ordnung[:schnitt], ordnung[schnitt:]
    teile = []
    for teil, kk in ((a, k1), (b, k - k1)):
        for u in hauptachse_teilen(px[teil], py[teil], we[teil], kk):
            teile.append(teil[u])
    return teile


class UnionFind:
    def __init__(self, n):
        self.p = np.arange(n)

    def finde(self, a):
        p = self.p
        while p[a] != a:
            p[a] = p[p[a]]
            a = p[a]
        return a

    def verbinde(self, a, b):
        a, b = self.finde(a), self.finde(b)
        if a != b:
            self.p[max(a, b)] = min(a, b)


def siedlungen(x, y, abstand=60.0):
    n = len(x)
    uf = UnionFind(n)
    zelle = defaultdict(list)
    gx, gy = np.floor(x / abstand).astype(int), np.floor(y / abstand).astype(int)
    for i in range(n):
        zelle[(gx[i], gy[i])].append(i)
    a2 = abstand * abstand
    for (cx, cy), liste in zelle.items():
        nachbarn = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nachbarn.extend(zelle.get((cx + dx, cy + dy), ()))
        nb = np.array(nachbarn)
        for i in liste:
            d = (x[nb] - x[i]) ** 2 + (y[nb] - y[i]) ** 2
            for j in nb[(d <= a2) & (nb > i)]:
                uf.verbinde(i, j)
    return np.array([uf.finde(i) for i in range(n)])


def wenige_punkte(poly_ll, max_punkte=36):
    tol = 0.00002
    p = poly_ll
    while len(p.exterior.coords) - 1 > max_punkte and tol < 0.003:
        p = poly_ll.simplify(tol, preserve_topology=True)
        tol *= 1.5
    return p


def main(osm_datei, pv_datei, ziel):
    d = pickle.load(open(osm_datei, 'rb'))
    pv = json.load(open(pv_datei)) if pv_datei != '-' else {'plz': {}}
    print('Gebäude gesamt', len(d['geb']))

    # ---------- 1. Wohngebäude ----------
    geb = [g for g in d['geb'] if g['art'] in WOHNEN]
    polys_m = in_meter(np.array([g['poly'] for g in geb], dtype=object))
    flaeche = shapely.area(polys_m)
    lat = np.array([g['lat'] for g in geb]); lon = np.array([g['lon'] for g in geb])
    x, y = xy(lat, lon)

    # Adressknoten im Gebäude?
    adr = np.array(d['adr']) if d['adr'] else np.zeros((0, 2))
    hat_adr = np.array([g['adresse'] for g in geb])
    if len(adr):
        baum = shapely.STRtree(polys_m)
        ax, ay = xy(adr[:, 0], adr[:, 1])
        paare = baum.query(shapely.points(ax, ay), predicate='within')
        hat_adr[np.unique(paare[1])] = True

    # Gewerbegebiete
    gew = [in_meter(g) for art, g in d['landuse'] if art in GEWERBE_LANDNUTZUNG]
    in_gewerbe = np.zeros(len(geb), bool)
    if gew:
        baum = shapely.STRtree(np.array(gew, dtype=object))
        paare = baum.query(shapely.points(x, y), predicate='within')
        in_gewerbe[np.unique(paare[0])] = True

    arten = np.array([g['art'] for g in geb])
    ok = np.ones(len(geb), bool)
    ok &= flaeche >= 40
    ok &= ~(in_gewerbe & np.isin(arten, ['yes', 'residential']))
    ok &= ~((arten == 'yes') & ~hat_adr)                 # Nebengebäude ohne Adresse
    ok &= ~((arten == 'yes') & (flaeche < 50))
    ok &= ~(np.isin(arten, ['house', 'detached', 'semidetached_house', 'bungalow', 'farm']) & ~hat_adr & (flaeche < 60))
    ok &= flaeche < 6000
    stock_bekannt = np.array([zahl(g['stock']) is not None for g in geb])
    ok &= ~(np.isin(arten, ['yes', 'residential']) & (flaeche > 1500) & ~stock_bekannt)   # Hallen
    sel = np.where(ok)[0]
    we = np.array([wohneinheiten(geb[i]['art'], flaeche[i], geb[i]['stock'], geb[i]['wohn']) for i in sel])
    x, y, lat, lon = x[sel], y[sel], lat[sel], lon[sel]
    polys_m = polys_m[sel]
    solar_geb = np.array([geb[i]['solar'] for i in sel])
    print(f'Wohngebäude {len(sel)}, WE {we.sum()}, davon in MFH {we[we >= 3].sum()}')

    # ---------- Ort, Gemeinde, PLZ je Gebäude ----------
    pkt = shapely.points(x, y)
    tiefe = np.full(len(sel), -1)
    ort = np.array([''] * len(sel), dtype=object)
    gemeinde = np.array([''] * len(sel), dtype=object)
    land = np.array([''] * len(sel), dtype=object)
    regbez = np.array([''] * len(sel), dtype=object)
    kreis = np.array([''] * len(sel), dtype=object)
    grenzen = [(int(l), n, in_meter(g)) for l, n, g in d['gemeinden']]
    baum = shapely.STRtree(np.array([g for _, _, g in grenzen], dtype=object))
    paare = baum.query(pkt, predicate='within')
    for i_p, i_g in zip(*paare):
        lvl, n, _ = grenzen[i_g]
        if lvl == 4:
            land[i_p] = n
            continue
        if lvl == 5:
            regbez[i_p] = n
            continue
        if lvl == 8 or (lvl == 6 and not gemeinde[i_p]):   # 6 = Stadtkreis (Karlsruhe, Baden-Baden …)
            gemeinde[i_p] = n
        if lvl == 6:
            kreis[i_p] = n
            if tiefe[i_p] < 6:
                tiefe[i_p], ort[i_p] = 6, n
            continue
        if lvl > tiefe[i_p]:
            tiefe[i_p] = lvl
            ort[i_p] = n
    for i in range(len(sel)):
        if not gemeinde[i]:
            gemeinde[i] = ort[i]
        if ort[i] in ALLGEMEIN:          # „Kernstadt“ → Gemeindename (Landau in der Pfalz)
            ort[i] = gemeinde[i]
    plz = np.array([''] * len(sel), dtype=object)
    if d['plz']:
        pl = [(c, in_meter(g)) for c, g in d['plz']]
        baum = shapely.STRtree(np.array([g for _, g in pl], dtype=object))
        paare = baum.query(pkt, predicate='within')
        plz[paare[0]] = [pl[j][0] for j in paare[1]]

    # Regierungsbezirk Karlsruhe bis 42 km, Pfalz (Rheinland-Pfalz) bis 65 km
    dist = np.hypot(x, y) / 1000
    bw = (regbez == 'Regierungsbezirk Karlsruhe') & (dist <= RADIUS_BW_KM)
    pfalz = np.isin(kreis, list(PFALZ)) & (dist <= RADIUS_PFALZ_KM)
    drin = (gemeinde != '') & (bw | pfalz)
    print('Regbez Karlsruhe', bw.sum(), 'Pfalz', pfalz.sum(), 'außerhalb', (~drin).sum())

    # ---------- 2. Siedlungen ----------
    sied = siedlungen(x, y)
    we_sied = defaultdict(int)
    for s, w in zip(sied, we):
        we_sied[s] += w
    drin &= np.array([we_sied[s] >= 40 for s in sied])

    # ---------- 3. Zellen zwischen Autobahn, Bahn, Fluss ----------
    linien = [in_meter(g) for art, g in d['sperren'] if art in ('motorway', 'trunk', 'motorway_link', 'trunk_link', 'rail', 'river', 'canal')]
    rahmen = shapely.box(x.min() - 500, y.min() - 500, x.max() + 500, y.max() + 500)
    netz = unary_union(linien + [rahmen.exterior])
    zellen = list(polygonize(netz))
    print('Zellen', len(zellen))
    zelle = np.full(len(sel), -1)
    baum = shapely.STRtree(np.array(zellen, dtype=object))
    paare = baum.query(pkt, predicate='within')
    zelle[paare[0]] = paare[1]

    gruppen = defaultdict(list)
    for i in np.where(drin)[0]:
        gruppen[(gemeinde[i], ort[i], sied[i], zelle[i])].append(i)
    # Gruppen unter 250 Häusern: an die nächste Gruppe desselben Orts hängen (höchstens
    # 800 m entfernt, erst dieselbe Siedlung); kleine Orte ohne Partner fallen weg
    gross = {k: list(v) for k, v in gruppen.items()}
    while True:
        klein_ = sorted([k for k in gross if len(gross[k]) < MIN_HAEUSER], key=lambda k: len(gross[k]))
        geaendert = False
        for k in klein_:
            if k not in gross or len(gross[k]) >= MIN_HAEUSER:
                continue
            idx = gross[k]
            pk = shapely.multipoints(np.column_stack([x[idx], y[idx]]))
            beste, bd = None, 1e18
            for k2, i2 in gross.items():
                if k2 == k or k2[0] != k[0] or k2[1] != k[1]:
                    continue
                dd = shapely.distance(pk, shapely.multipoints(np.column_stack([x[i2], y[i2]])))
                dd += 0 if k2[2] == k[2] else 200          # dieselbe Siedlung bevorzugen
                if dd < bd:
                    beste, bd = k2, dd
            if beste is not None and bd <= 800:
                gross[beste] = gross[beste] + idx
                del gross[k]
                geaendert = True
        if not geaendert:
            break
    weg = [k for k in gross if len(gross[k]) < MIN_HAEUSER]
    print('Orte/Teile unter', MIN_HAEUSER, 'Häusern (kein Gebiet):', len(weg), 'mit', sum(len(gross[k]) for k in weg), 'Häusern')
    for k in weg:
        del gross[k]
    drin_idx = np.where(drin)[0]

    # ---------- PV je PLZ ----------
    efh_plz = defaultdict(int)
    for i in np.where(drin)[0]:
        if we[i] <= 2:
            efh_plz[plz[i]] += 1
    pv_quote = {}
    for c, n in efh_plz.items():
        anl = pv['plz'].get(c, {}).get('dach', None) if c else None
        if anl is not None and n >= 30:
            pv_quote[c] = min(0.9, anl / n)
    mittel = float(np.median(list(pv_quote.values()))) if pv_quote else 0.25

    # OSM-PV-Punkte (wo kartiert) zusätzlich zählen
    solar = np.array(d['solar']) if d['solar'] else np.zeros((0, 2))

    # ---------- 4. Gebiete ----------
    gebiete = []
    fertig = []          # bereits vergebene Umrisse (Meter) gegen Überlappung
    fertig_baum_liste = []
    verworfen = 0
    for (gem, o, s, z), idx in sorted(gross.items(), key=lambda kv: (kv[0][0], kv[0][1])):
        idx = np.array(idx)
        k = max(1, len(idx) // TEIL_HAEUSER)
        for teil in hauptachse_teilen(x[idx], y[idx], np.ones(len(idx)), k):
            ii = idx[teil]
            ecken = shapely.get_coordinates(polys_m[ii])
            huelle = shapely.concave_hull(MultiPoint(ecken), ratio=0.2).buffer(10, join_style='mitre').simplify(3)
            if huelle.geom_type != 'Polygon':
                huelle = huelle.convex_hull
            # Überlappung mit Nachbargebieten abziehen
            hb = huelle.bounds
            for f, fb in zip(fertig, fertig_baum_liste):
                if fb[0] <= hb[2] and fb[2] >= hb[0] and fb[1] <= hb[3] and fb[3] >= hb[1] and f.intersects(huelle):
                    huelle = huelle.difference(f)
            if huelle.is_empty:
                continue
            if huelle.geom_type != 'Polygon':
                huelle = max(huelle.geoms, key=lambda g: g.area)
            huelle = Polygon(huelle.exterior)
            # gezählt wird, was im Umriss liegt (so importiert es auch das CRM)
            hb = huelle.bounds
            kand = drin_idx[(x[drin_idx] >= hb[0]) & (x[drin_idx] <= hb[2]) & (y[drin_idx] >= hb[1]) & (y[drin_idx] <= hb[3])]
            ii = kand[shapely.contains_xy(huelle, x[kand], y[kand])]
            if len(ii) < MIN_HAEUSER:
                verworfen += 1
                continue
            fertig.append(huelle)
            fertig_baum_liste.append(huelle.bounds)

            w = int(we[ii].sum())
            n_geb = len(ii)
            mfh = float(we[ii][we[ii] >= 3].sum() / w)
            ha = huelle.area / 10000
            km2 = huelle.area / 1e6
            laufweg = 0.7124 * math.sqrt(n_geb * km2) + 0.3   # Rundweg durch alle Häuser (BHH-Näherung)
            plz_l = [plz[i] for i in ii if plz[i]]
            q = [pv_quote.get(c, mittel) for c in plz_l] or [mittel]
            pvq = float(np.mean(q))
            haupt_plz = max(set(plz_l), key=plz_l.count) if plz_l else ''
            osm_pv = int(solar_geb[ii].sum())
            if len(solar):
                sx, sy = xy(solar[:, 0], solar[:, 1])
                b = huelle.bounds
                m = (sx >= b[0]) & (sx <= b[2]) & (sy >= b[1]) & (sy <= b[3])
                if m.any():
                    osm_pv += int(shapely.contains_xy(huelle, sx[m], sy[m]).sum())

            # Bewertung (0–1 je Kriterium)
            # Häuserdichte und Laufweg zählen Häuser, nicht Wohnungen – sonst
            # sähen Hochhaussiedlungen „dicht“ aus
            s_mfh = max(0.0, 1 - mfh / MFH_GRENZE)
            s_dichte = min(1.0, max(0.0, (n_geb / ha - 4) / (16 - 4)))
            s_pv = min(1.0, max(0.0, (0.45 - pvq) / (0.45 - 0.12)))
            s_lauf = min(1.0, max(0.0, (8.0 - laufweg) / (8.0 - 4.0)))
            note = round(100 * (0.30 * s_mfh + 0.25 * s_dichte + 0.25 * s_pv + 0.20 * s_lauf))
            empfohlen = mfh <= MFH_GRENZE and n_geb / ha >= 5 and note >= 35

            ll = shapely.transform(huelle, lambda c: np.column_stack(latlon(c[:, 0], c[:, 1])[::-1]))
            ll = wenige_punkte(ll)
            ring = [[round(c[1], 5), round(c[0], 5)] for c in list(ll.exterior.coords)[:-1]]
            # Stichproben-Häuser für den Abgleich mit bestehenden CRM-Gebieten
            rng = np.random.default_rng(len(gebiete))
            stich = rng.choice(len(ii), size=min(24, len(ii)), replace=False)
            punkte = [[round(lat[ii[j]], 5), round(lon[ii[j]], 5)] for j in stich]
            c = huelle.centroid
            clat, clon = latlon(c.x, c.y)
            gebiete.append(dict(
                o=o, g=gem, plz=haupt_plz, we=w, h=n_geb, mfh=round(mfh, 3), pv=round(pvq, 3), opv=osm_pv,
                d=round(n_geb / ha, 1), km=round(laufweg, 1), ha=round(ha, 1), s=note,
                sk=[round(s_mfh * 100), round(s_dichte * 100), round(s_pv * 100), round(s_lauf * 100)],
                e=1 if empfohlen else 0, c=[round(clat, 5), round(clon, 5)], p=ring, pt=punkte,
            ))
    print('Gebiete', len(gebiete), '· nach dem Zuschnitt unter', MIN_HAEUSER, 'Häusern verworfen:', verworfen)

    # ---------- 5. Reihenfolge ----------
    kx, ky = 0.0, 0.0
    bx, by = xy(BADEN[0], BADEN[1])
    bx, by = float(bx), float(by)
    laenge = math.hypot(bx, by)
    ux, uy = bx / laenge, by / laenge
    orte = defaultdict(list)
    for i, g in enumerate(gebiete):
        orte[(g['g'], g['o'])].append(i)
    ort_info = []
    for key, liste in orte.items():
        gx, gy = xy(np.array([gebiete[i]['c'][0] for i in liste]), np.array([gebiete[i]['c'][1] for i in liste]))
        mx, my = float(np.median(gx)), float(np.median(gy))
        t = (mx * ux + my * uy) / laenge          # 0 = Karlsruhe, 1 = Baden-Baden
        quer = abs(-mx * uy + my * ux) / 1000     # km seitlich der Linie
        dist = math.hypot(mx, my) / 1000
        winkel = (math.degrees(math.atan2(mx, -my)) + 360) % 360   # 0 = Süden, 90 = Westen, 180 = Norden …
        sued = 0.08 <= t <= 1.08 and quer <= 7.5 and my < -2500 and key[0] != 'Karlsruhe'
        ort_info.append(dict(key=key, liste=liste, t=t, dist=dist, winkel=winkel, sued=sued))
    sued = sorted([o for o in ort_info if o['sued']], key=lambda o: o['t'])
    rest = sorted([o for o in ort_info if not o['sued']], key=lambda o: (int(o['dist'] // 5), o['winkel']))
    reihe = []
    for phase, liste in (('sued', sued), ('ring', rest)):
        for o in liste:
            # innerhalb des Orts: Kette der nächsten Nachbarn, beginnend im Norden (Richtung Karlsruhe)
            offen = list(o['liste'])
            aktuell = max(offen, key=lambda i: gebiete[i]['c'][0])
            while offen:
                offen.remove(aktuell)
                gebiete[aktuell]['ph'] = phase
                gebiete[aktuell]['r'] = int(o['dist'] // 5)
                reihe.append(aktuell)
                if offen:
                    c0 = gebiete[aktuell]['c']
                    aktuell = min(offen, key=lambda i: (gebiete[i]['c'][0] - c0[0]) ** 2 + ((gebiete[i]['c'][1] - c0[1]) * KOS) ** 2)
    # nur empfohlene Gebiete ausgeben – mit zu vielen Mehrfamilienhäusern o. Ä. ergibt ein Gebiet keinen Sinn
    aus = [gebiete[i] for i in reihe if gebiete[i]['e']]
    for n, g in enumerate(aus):
        g['i'] = n + 1

    erg = dict(
        stand=date.today().isoformat(),
        quellen=dict(
            osm='OpenStreetMap-Mitwirkende (ODbL), Geofabrik-Auszug Regierungsbezirk Karlsruhe, Stand ' + d.get('stand', ''),
            mastr='Marktstammdatenregister der Bundesnetzagentur (dl-de/by-2-0), Gesamtdatenexport ' + pv.get('stand', ''),
        ),
        ka=list(KA), baden=list(BADEN), min_haeuser=MIN_HAEUSER, pv_mittel=round(mittel, 3),
        gebiete=aus,
    )
    with open(ziel, 'w', encoding='utf-8') as f:
        json.dump(erg, f, ensure_ascii=False, separators=(',', ':'))
    ss = np.array([g['s'] for g in aus])
    print(f"geschrieben: {len(aus)} Gebiete, Süd-Korridor {sum(1 for g in aus if g['ph'] == 'sued')}, "
          f"empfohlen {sum(g['e'] for g in aus)}, Note Median {np.median(ss):.0f}, Häuser Median {np.median([g['h'] for g in aus]):.0f}, Minimum {min(g['h'] for g in aus)}")


if __name__ == '__main__':
    main(*sys.argv[1:4])
