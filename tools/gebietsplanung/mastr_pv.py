"""Schritt 2: Photovoltaik je PLZ aus dem Marktstammdatenregister.

Liest die Dateien EinheitenSolar_*.xml direkt aus dem Gesamtdatenexport (ZIP,
https://www.marktstammdatenregister.de/MaStR/Datendownload) und zählt je
Postleitzahl die Dachanlagen bis 30 kWp (in Betrieb oder in Planung) – das
sind praktisch die Anlagen auf Ein- und Zweifamilienhäusern. Steckersolar-
geräte (Balkonkraftwerke) zählen nicht.

    python3 mastr_pv.py Gesamtdatenexport_JJJJMMTT_xx.zip pv.json [PLZ-Anfänge]
"""
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
import xml.etree.ElementTree as ET

BETRIEB = {'35', '31'}            # 35 = in Betrieb, 31 = in Planung
LAGE_DACH = {'852'}               # Bauliche Anlagen (Hausdach, Gebäude und Fassade)


def main(zip_datei, ziel, anfaenge='7'):
    praefixe = tuple(anfaenge.split(','))
    plz = defaultdict(lambda: {'dach': 0, 'kwp': 0.0, 'alle': 0})
    lagen, status, steck = Counter(), Counter(), 0
    stand = re.search(r'(\d{8})', zip_datei)
    with zipfile.ZipFile(zip_datei) as z:
        dateien = sorted(n for n in z.namelist() if re.match(r'EinheitenSolar(_\d+)?\.xml$', n))
        print(len(dateien), 'Dateien')
        for n in dateien:
            with z.open(n) as f:
                for _, el in ET.iterparse(f, events=('end',)):
                    if el.tag != 'EinheitSolar':
                        continue
                    werte = {c.tag: (c.text or '') for c in el}
                    el.clear()
                    p = werte.get('Postleitzahl', '')
                    if not p.startswith(praefixe):
                        continue
                    st = werte.get('EinheitBetriebsstatus', '')
                    lage = werte.get('Lage', '')
                    lagen[lage] += 1
                    status[st] += 1
                    if st not in BETRIEB:
                        continue
                    z_ = plz[p]
                    z_['alle'] += 1
                    try:
                        kw = float(werte.get('Bruttoleistung', '0').replace(',', '.'))
                    except ValueError:
                        kw = 0.0
                    if werte.get('SteckerfertigeErzeugungsanlage') in ('1', 'true') or werte.get('Steckerfertig') in ('1', 'true'):
                        steck += 1
                        continue
                    if lage in LAGE_DACH and 0.8 < kw <= 30:
                        z_['dach'] += 1
                        z_['kwp'] += kw
            print(n, 'fertig, PLZ bisher', len(plz))
    print('Lage-Codes', lagen.most_common(8))
    print('Status-Codes', status.most_common(8))
    print('Steckersolar übersprungen', steck)
    erg = {'stand': f'{stand.group(1)[6:8]}.{stand.group(1)[4:6]}.{stand.group(1)[:4]}' if stand else '',
           'plz': {k: {'dach': v['dach'], 'kwp': round(v['kwp']), 'alle': v['alle']} for k, v in sorted(plz.items())}}
    json.dump(erg, open(ziel, 'w'), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main(*sys.argv[1:4])
