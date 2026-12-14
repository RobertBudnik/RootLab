#!/usr/bin/env python3
"""raport-testu: sprawdza raport z testu penetracyjnego firma.lab (plik tekstowy, np. Markdown).

Raport musi mieć stałe sekcje, a w sekcji Ustalenia osobne ustalenia jako nagłówki ###,
każde z poziomem ryzyka, dowodem i rekomendacją, od najpoważniejszego. Narzędzie mówi,
czego brakuje, ale nie podaje treści.

Użycie: raport-testu <plik>
        raport-testu --szablon      wypisuje pusty szablon
"""
import re
import sys
import unicodedata

SZABLON = """# Raport z testu penetracyjnego: firma.lab

## Podsumowanie dla zarządu
<!-- Kilka zdań bez żargonu: co sprawdzono, jak źle jest i co zrobić najpierw. -->

## Zakres i zasady
<!-- Co wolno było testować (adresy, usługi), kiedy i na czyje zlecenie. -->

## Metodyka
<!-- Etapy testu: rozpoznanie, analiza usług, próby wykorzystania, eskalacja uprawnień. -->

## Ustalenia
<!-- Każde ustalenie jako osobny nagłówek ###, od najpoważniejszego. Pod nagłówkiem cztery pola:
Poziom: krytyczny, wysoki, średni, niski albo informacyjny
Opis: na czym polega problem
Dowód: kroki, które pozwolą go odtworzyć
Rekomendacja: jak usunąć przyczynę
Hasła zamaskuj, np. Sta******** zamiast pełnego hasła. -->

## Rekomendacje
<!-- Co naprawić najpierw, a co później. -->
"""

SEKCJE = [
    ('podsumowanie', ['podsumowanie', 'streszczenie']),
    ('zakres', ['zakres']),
    ('metodyka', ['metodyka', 'metodologia']),
    ('ustalenia', ['ustalenia', 'podatnosci', 'wyniki']),
    ('rekomendacje', ['rekomendacje', 'zalecenia']),
]
# Słabości celu, które ścieżka Pentester pozwala znaleźć.
FAKTY = [
    ('anonimowy dostęp do FTP', [r'ftp[\s\S]{0,200}anonim|anonim[\s\S]{0,200}ftp']),
    ('udział SMB bez hasła', [r'\bsmb\b', r'samba']),
    ('SQL injection', [r'\bsql\b|sqli']),
    ('path traversal', [r'traversal', r'\.\./', r'przechodzeni\w* (po|przez) katalog']),
    ('błędy kontroli dostępu w panelu (ciasteczko z rolą, IDOR)', [r'\bidor\b', r'ciastecz', r'cookie']),
    ('command injection', [r'command injection', r'wstrzykiwani\w* polecen', r'wykonywani\w* polecen']),
    ('słabe hasła', [r'slab\w* hasl', r'weak password', r'hydra', r'\bjohn\b']),
    ('hasła zapisane jawnym tekstem w plikach', [r'notatk', r'kopi\w* konfigur', r'plik\w* z kopi', r'jawn\w* teks', r'hasl\w* w plik']),
    ('eskalacja uprawnień do roota', [r'eskalac', r'\bsudo\b', r'\bsuid\b', r'\bcron\b']),
]
HASLA = ['Stazysta2026', 'Zima2025!', 'sunshine', 'dragon', 'abc123']
POZIOMY = [('krytyczn', 4), ('wysok', 3), ('sredn', 2), ('nisk', 1), ('informacyjn', 0)]
POLE = re.compile(r'^\s*[-*]?\s*\**\s*(poziom|ryzyko|opis|dowod|kroki|rekomendacj|zalecen)\w*\**\s*:\**', re.M)
MIN_USTALEN = 6


def plain(s):
    s = unicodedata.normalize('NFKD', s.lower()).replace('ł', 'l')
    return ''.join(c for c in s if not unicodedata.combining(c))


def pola(tekst):
    """Zawartość pól „Nazwa: …” w ustaleniu, do następnego pola."""
    wynik, trafienia = {}, list(POLE.finditer(tekst))
    for i, m in enumerate(trafienia):
        koniec = trafienia[i + 1].start() if i + 1 < len(trafienia) else len(tekst)
        klucz = {'ryzyko': 'poziom', 'kroki': 'dowod', 'zalecen': 'rekomendacj'}.get(m.group(1), m.group(1))
        wynik[klucz] = (wynik.get(klucz, '') + ' ' + tekst[m.end():koniec]).strip()
    return wynik


def main():
    if len(sys.argv) == 2 and sys.argv[1] == '--szablon':
        print(SZABLON, end='')
        return
    if len(sys.argv) != 2 or sys.argv[1] in ('-h', '--help'):
        print(__doc__.strip())
        sys.exit(0 if len(sys.argv) == 2 else 2)
    try:
        with open(sys.argv[1], encoding='utf-8') as f:
            surowy = f.read()
    except OSError as e:
        print(f'raport-testu: {e.strerror}: {sys.argv[1]}', file=sys.stderr)
        sys.exit(2)
    tekst = re.sub(r'<!--.*?-->', '', surowy, flags=re.S)

    # Sekcje ## i ustalenia ### w sekcji z ustaleniami.
    sekcje, ustalenia, biezaca, w_ustaleniach = {}, [], None, False
    for line in tekst.splitlines():
        m = re.match(r'\s*(#+)\s*(.*)', line)
        if m and len(m.group(1)) <= 2:
            biezaca = plain(m.group(2))
            sekcje.setdefault(biezaca, [])
            w_ustaleniach = any(s in biezaca for s in SEKCJE[3][1])
        elif m and w_ustaleniach:
            ustalenia.append([m.group(2).strip(), []])
            sekcje[biezaca].append(line)
        elif biezaca is not None and line.strip():
            sekcje[biezaca].append(line)
            if w_ustaleniach and ustalenia:
                ustalenia[-1][1].append(line)

    braki = []
    ok_sekcji = 0
    for nazwa, slowa in SEKCJE:
        trafione = [k for k in sekcje if any(s in k for s in slowa)]
        if not trafione:
            braki.append(f'brak sekcji: {nazwa}')
        elif not any(sekcje[k] for k in trafione):
            braki.append(f'pusta sekcja: {nazwa}')
        else:
            ok_sekcji += 1
    print(f'Sekcje: {ok_sekcji}/{len(SEKCJE)}')

    poziomy, dobre = [], 0
    for tytul, linie in ustalenia:
        p = pola(plain('\n'.join(linie)))
        poziom = next((v for k, v in POZIOMY if k in p.get('poziom', '')), None)
        problemy = []
        if poziom is None:
            problemy.append('poziom ryzyka')
        if len(p.get('dowod', '')) < 10:
            problemy.append('dowód')
        if len(p.get('rekomendacj', '')) < 10:
            problemy.append('rekomendacja')
        if problemy:
            braki.append(f'ustalenie „{tytul}”: brakuje {", ".join(problemy)}')
        else:
            dobre += 1
        if poziom is not None:
            poziomy.append(poziom)
    print(f'Ustalenia: {len(ustalenia)} (kompletne: {dobre}, potrzeba co najmniej {MIN_USTALEN})')
    if len(ustalenia) < MIN_USTALEN:
        braki.append(f'za mało ustaleń: {len(ustalenia)} z {MIN_USTALEN}')
    if poziomy != sorted(poziomy, reverse=True):
        braki.append('ustalenia nie są ułożone od najpoważniejszego')

    tresc = plain(tekst)
    brak_faktow = [n for n, wzory in FAKTY if not any(re.search(w, tresc) for w in wzory)]
    print(f'Słabości celu opisane w raporcie: {len(FAKTY) - len(brak_faktow)}/{len(FAKTY)}')
    braki += [f'nie opisano: {n}' for n in brak_faktow]

    jawne = [h for h in HASLA if h.lower() in tekst.lower()]
    if jawne:
        braki.append(f'hasła jawnym tekstem ({len(jawne)}), zamaskuj je, np. ' + ', '.join(h[:3] + '*' * (len(h) - 3) for h in jawne))

    for b in braki:
        print(f'  {b}')
    if not braki:
        print('\nRaport gotowy do wysłania klientowi. PA{raport_zamyka_test}')


if __name__ == '__main__':
    main()
