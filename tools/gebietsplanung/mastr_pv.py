"""Schritt 2: Photovoltaik je PLZ aus dem Marktstammdatenregister.

Liest die Dateien EinheitenSolar_*.xml direkt aus dem Gesamtdatenexport (ZIP,
https://www.marktstammdatenregister.de/MaStR/Datendownload) und zählt je
Postleitzahl die Dachanlagen bis 30 kWp (in Betrieb oder in Planung) – das
sind praktisch die Anlagen auf Ein- und Zweifamilienhäusern. Steckersolar-
geräte (Balkonkraftwerke) zählen nicht.

    python3 mastr_pv.py Gesamtdatenexport_JJJJMMTT_xx.zip pv.json 6,7   # PLZ-Anfänge
"""
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
from multiprocessing import Pool

try:
    from lxml import etree as ET   # deutlich schneller
except ImportError:
    import xml.etree.ElementTree as ET

BETRIEB = {'35', '31'}            # 35 = in Betrieb, 31 = in Planung
LAGE_DACH = {'853'}               # ArtDerSolaranlage 853 = Gebäudesolaranlage (Dach, Fassade)


def datei_lesen(arg):
    zip_datei, n, praefixe = arg
    plz = defaultdict(lambda: {'dach': 0, 'kwp': 0.0, 'alle': 0})
    arten = defaultdict(list)
    status = Counter()
    with zipfile.ZipFile(zip_datei) as z, z.open(n) as f:
        for _, el in ET.iterparse(f, events=('end',), tag='EinheitSolar') if ET.__name__ == 'lxml.etree' else ET.iterparse(f):
            if el.tag != 'EinheitSolar':
                continue
            werte = {c.tag: (c.text or '') for c in el}
            el.clear()
            p = werte.get('Postleitzahl', '')
            if not p.startswith(praefixe):
                continue
            st = werte.get('EinheitBetriebsstatus', '')
            art = werte.get('ArtDerSolaranlage') or werte.get('Lage', '')
            status[st] += 1
            if st not in BETRIEB:
                continue
            try:
                kw = float(werte.get('Bruttoleistung', '0').replace(',', '.'))
            except ValueError:
                kw = 0.0
            if len(arten[art]) < 5000:
                arten[art].append(kw)
            z_ = plz[p]
            z_['alle'] += 1
            if art in LAGE_DACH and 0.8 < kw <= 30:   # bis 0,8 kW = Steckersolar (Balkon)
                z_['dach'] += 1
                z_['kwp'] += kw
    return dict(plz), dict(arten), status


def main(zip_datei, ziel, anfaenge='6,7'):
    praefixe = tuple(anfaenge.split(','))
    stand = re.search(r'(\d{8})', zip_datei)
    with zipfile.ZipFile(zip_datei) as z:
        dateien = sorted(n for n in z.namelist() if re.match(r'EinheitenSolar(_\d+)?\.xml$', n))
    print(len(dateien), 'Dateien')
    plz = defaultdict(lambda: {'dach': 0, 'kwp': 0.0, 'alle': 0})
    arten, status = defaultdict(list), Counter()
    with Pool(4) as pool:
        for i, (p, a, s) in enumerate(pool.imap_unordered(datei_lesen, [(zip_datei, n, praefixe) for n in dateien])):
            for k, v in p.items():
                for f in v:
                    plz[k][f] += v[f]
            for k, v in a.items():
                arten[k].extend(v)
            status.update(s)
            print(f'{i + 1}/{len(dateien)}', flush=True)
    for k, v in sorted(arten.items(), key=lambda kv: -len(kv[1])):
        v = sorted(v)
        print('Art', k, 'Stichprobe', len(v), 'Median kW', v[len(v) // 2] if v else '-')
    print('Status-Codes', status.most_common(8))
    erg = {'stand': f'{stand.group(1)[6:8]}.{stand.group(1)[4:6]}.{stand.group(1)[:4]}' if stand else '',
           'plz': {k: {'dach': v['dach'], 'kwp': round(v['kwp']), 'alle': v['alle']} for k, v in sorted(plz.items())}}
    json.dump(erg, open(ziel, 'w'), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main(*sys.argv[1:4])
