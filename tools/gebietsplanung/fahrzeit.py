"""Schritt 4: Fahrzeit ab Karlsruhe je Gebiet, alles über 60 Minuten fällt weg.

Fragt den öffentlichen OSRM-Routendienst (router.project-osrm.org, Auto, ohne
Verkehr) nach der Fahrzeit vom Marktplatz Karlsruhe zum Mittelpunkt jedes
Gebiets, schreibt sie als Feld „f“ (Minuten) in die Datei und entfernt Gebiete
über der Grenze. Ergebnisse werden in fahrzeit-cache.json zwischengespeichert.
Es werden nur Gebiets-Mittelpunkte gesendet, keine Adressen.

    python3 fahrzeit.py ../../assets/data/gebietsplanung.json [60]
"""
import json
import os
import sys
import time
import urllib.request

KA = (49.0069, 8.4037)
OSRM = 'https://router.project-osrm.org/table/v1/driving/'
CACHE = 'fahrzeit-cache.json'


def main(datei, grenze='60'):
    grenze = float(grenze)
    d = json.load(open(datei, encoding='utf-8'))
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    schl = lambda c: f'{c[0]:.4f},{c[1]:.4f}'
    offen = [g['c'] for g in d['gebiete'] if schl(g['c']) not in cache]
    for i in range(0, len(offen), 80):
        teil = offen[i:i + 80]
        url = OSRM + ';'.join([f'{KA[1]},{KA[0]}'] + [f'{c[1]},{c[0]}' for c in teil]) + '?sources=0&annotations=duration'
        for versuch in range(5):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'gebietsplanung'}), timeout=60) as r:
                    j = json.load(r)
                break
            except Exception as e:   # Dienst überlastet → kurz warten
                print('Fehler', e, '– neuer Versuch')
                time.sleep(5 * (versuch + 1))
        else:
            raise SystemExit('OSRM nicht erreichbar')
        for c, sek in zip(teil, j['durations'][0][1:]):
            cache[schl(c)] = None if sek is None else round(sek / 60, 1)
        json.dump(cache, open(CACHE, 'w'))
        print(f'{min(i + 80, len(offen))}/{len(offen)}', flush=True)
        time.sleep(1.2)
    vorher = len(d['gebiete'])
    for g in d['gebiete']:
        g['f'] = cache.get(schl(g['c']))
    d['gebiete'] = [g for g in d['gebiete'] if g['f'] is not None and g['f'] <= grenze]
    for n, g in enumerate(d['gebiete']):
        g['i'] = n + 1
    d['fahrzeit_max'] = grenze
    json.dump(d, open(datei, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{vorher} → {len(d["gebiete"])} Gebiete (bis {grenze:.0f} Min.), empfohlen {sum(g["e"] for g in d["gebiete"])}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
