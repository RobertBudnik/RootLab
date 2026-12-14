#!/usr/bin/env python3
"""raport: sprawdza raport z incydentu na web01 (plik tekstowy, np. Markdown).

Raport musi mieć sekcje (nagłówki zaczynające się od #) i zawierać kluczowe fakty
ze sprawy. Narzędzie mówi, czego brakuje, ale nie podaje gotowych odpowiedzi.

Użycie: raport <plik>
"""
import re
import sys
import unicodedata

SEKCJE = [
    ('podsumowanie', ['podsumowanie', 'streszczenie']),
    ('oś czasu', ['os czasu', 'chronologia', 'przebieg']),
    ('wskaźniki (IOC)', ['wskazniki', 'ioc']),
    ('wpływ', ['wplyw', 'skutki']),
    ('działania', ['dzialania', 'reakcja', 'naprawa']),
    ('rekomendacje', ['rekomendacje', 'zalecenia', 'wnioski']),
]
FAKTY = [
    ('data włamania', [r'2026-12-03', r'3 grudnia 2026', r'03\.12\.2026']),
    ('adres atakującego', [r'203\.0\.113\.45']),
    ('przejęte konto', [r'\bbackup\b']),
    ('sposób wejścia', [r'zgad', r'brute', r'slab\w* hasl', r'sprawdzani\w* hasel']),
    ('konto założone przez atakującego', [r'serwis2']),
    ('zadanie cron', [r'\bcron']),
    ('klucz SSH atakującego', [r'authorized_keys', r'klucz\w* ssh']),
    ('wyciek danych', [r'klienci\.csv']),
    ('kanał wycieku', [r'\bdns\b']),
]


def plain(s):
    s = unicodedata.normalize('NFKD', s.lower()).replace('ł', 'l')
    return ''.join(c for c in s if not unicodedata.combining(c))


def main():
    if len(sys.argv) != 2 or sys.argv[1] in ('-h', '--help'):
        print(__doc__.strip())
        sys.exit(0 if len(sys.argv) == 2 else 2)
    try:
        with open(sys.argv[1], encoding='utf-8') as f:
            text = f.read()
    except OSError as e:
        print(f'raport: {e.strerror}: {sys.argv[1]}', file=sys.stderr)
        sys.exit(2)
    lines = text.splitlines()
    # Treść każdej sekcji: linie między jej nagłówkiem a następnym nagłówkiem.
    sekcje, biezaca = {}, None
    for line in lines:
        if line.lstrip().startswith('#'):
            biezaca = plain(line.strip('# \t'))
            sekcje[biezaca] = []
        elif biezaca is not None and line.strip() and not line.strip().startswith('<!--'):
            sekcje[biezaca].append(line)
    brak_sekcji, puste = [], []
    for nazwa, slowa in SEKCJE:
        trafione = [k for k in sekcje if any(s in k for s in slowa)]
        if not trafione:
            brak_sekcji.append(nazwa)
        elif not any(sekcje[k] for k in trafione):
            puste.append(nazwa)
    tresc = plain(text)
    brak_faktow = [n for n, wzory in FAKTY if not any(re.search(w, tresc) for w in wzory)]
    print(f'Sekcje: {len(SEKCJE) - len(brak_sekcji) - len(puste)}/{len(SEKCJE)}')
    for s in brak_sekcji:
        print(f'  brak sekcji: {s}')
    for s in puste:
        print(f'  pusta sekcja: {s}')
    print(f'Fakty ze sprawy: {len(FAKTY) - len(brak_faktow)}/{len(FAKTY)}')
    for n in brak_faktow:
        print(f'  brakuje: {n}')
    if not (brak_sekcji or puste or brak_faktow):
        print('\nRaport kompletny. PA{raport_domyka_sprawe}')


if __name__ == '__main__':
    main()
