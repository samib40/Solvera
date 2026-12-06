"""Schritt 1: OSM-Auszug (Geofabrik: Regierungsbezirk Karlsruhe und Pfalz) lesen.

Liest Gebäude, Adressen, Ortsnamen, Gemeinde- und PLZ-Grenzen, große Straßen,
Bahnlinien und Flüsse und speichert sie kompakt als Pickle für Schritt 3.

    python3 osm_lesen.py filt.osm.pbf osm.pkl
"""
import pickle
import sys

import osmium
import shapely
from shapely import wkb as swkb

KA = (49.0069, 8.4037)          # Karlsruhe, Marktplatz
RADIUS_KM = 75                  # Umkreis (Pfalz bis Kaiserslautern); Feinauswahl in planen.py

WKB = osmium.geom.WKBFactory()


def nah(lat, lon):
    dy = (lat - KA[0]) * 111.2
    dx = (lon - KA[1]) * 111.2 * 0.656
    return dx * dx + dy * dy <= RADIUS_KM ** 2


def main(quelle, ziel):
    geb, adr, orte, gemeinden, plz, sperren, landuse, solar = [], [], [], [], [], [], [], []
    fp = osmium.FileProcessor(quelle).with_areas().with_locations()
    for o in fp:
        t = o.tags
        try:
            if o.is_node():
                if not nah(o.location.lat, o.location.lon):
                    continue
                if 'addr:housenumber' in t:
                    adr.append((o.location.lat, o.location.lon))
                if t.get('place') in ('city', 'town', 'village', 'suburb', 'quarter', 'hamlet') and 'name' in t:
                    orte.append((t['name'], t['place'], o.location.lat, o.location.lon))
                if t.get('generator:source') == 'solar':
                    solar.append((o.location.lat, o.location.lon))
            elif o.is_way():
                hw, rw, ww = t.get('highway'), t.get('railway'), t.get('waterway')
                if hw in ('motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link') or rw == 'rail' or ww in ('river', 'canal'):
                    if rw == 'rail' and t.get('tunnel') == 'yes':
                        continue
                    g = swkb.loads(WKB.create_linestring(o), hex=True)
                    c = g.centroid
                    if nah(c.y, c.x):
                        sperren.append((hw or rw or ww, g))
            elif o.is_area():
                if 'building' in t and t['building'] != 'no':
                    g = swkb.loads(WKB.create_multipolygon(o), hex=True)
                    c = g.centroid
                    if not nah(c.y, c.x):
                        continue
                    geb.append(dict(
                        art=t['building'], lat=c.y, lon=c.x, poly=g,
                        stock=t.get('building:levels'), wohn=t.get('building:flats'),
                        adresse='addr:housenumber' in t,
                        solar=t.get('generator:source') == 'solar' or 'roof:solar' in t,
                    ))
                elif t.get('landuse') in ('residential', 'commercial', 'industrial', 'retail', 'farmyard'):
                    g = swkb.loads(WKB.create_multipolygon(o), hex=True)
                    c = g.centroid
                    if nah(c.y, c.x):
                        landuse.append((t['landuse'], g))
                elif t.get('boundary') == 'administrative' and t.get('admin_level') in ('4', '5', '6', '8', '9', '10') and 'name' in t:
                    g = swkb.loads(WKB.create_multipolygon(o), hex=True)
                    gemeinden.append((t['admin_level'], t['name'], g))
                elif t.get('boundary') == 'postal_code' and 'postal_code' in t:
                    g = swkb.loads(WKB.create_multipolygon(o), hex=True)
                    plz.append((t['postal_code'], g))
                if t.get('generator:source') == 'solar' and 'building' not in t:
                    g = swkb.loads(WKB.create_multipolygon(o), hex=True)
                    c = g.centroid
                    solar.append((c.y, c.x))
        except Exception:   # kaputte Geometrien überspringen
            continue
    print(f'Gebäude {len(geb)}, Adressen {len(adr)}, Orte {len(orte)}, Grenzen {len(gemeinden)}, '
          f'PLZ {len(plz)}, Sperren {len(sperren)}, Landnutzung {len(landuse)}, PV in OSM {len(solar)}')
    with open(ziel, 'wb') as f:
        pickle.dump(dict(geb=geb, adr=adr, orte=orte, gemeinden=gemeinden, plz=plz, sperren=sperren,
                         landuse=landuse, solar=solar), f, protocol=5)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
