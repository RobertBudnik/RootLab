#!/usr/bin/env python3
"""regula: uruchamia prostą regułę wykrywania na pliku logu i ocenia wynik.

Format pliku reguły (linie klucz: wartość, # zaczyna komentarz):
  nazwa:   opis reguły
  plik:    ścieżka do logu (względem katalogu domowego)
  szukaj:  tekst, który musi być w linii (puste = każda linia)
  grupuj:  skąd wziąć wartość grupy: słowo, po którym ona stoi (np. from),
           albo przedrostek zakończony znakiem = (np. SRC=)
  licz:    linie (domyślnie) albo to samo co w grupuj, ale dla innej wartości:
           wtedy liczy RÓŻNE wartości w grupie (np. DPT=)
  prog:    alarm, gdy wynik grupy jest co najmniej taki
"""
import os
import sys

# Prawdziwe ataki w nagranych logach i flagi za regułę bez pomyłek.
WZORCE = {
    'auth.log': ({'203.0.113.45', '192.0.2.77'}, 'PA{prog_oddziela_atak_od_pomylki}'),
    'zapora.log': ({'198.51.100.66', '192.0.2.200'}, 'PA{licz_rozne_porty}'),
    'poczta-auth.log': ({f'203.0.113.{i}' for i in range(10, 15)}, 'PA{jedno_haslo_wiele_kont}'),
}


def blad(msg):
    print(f'regula: {msg}', file=sys.stderr)
    sys.exit(2)


def wczytaj(sciezka):
    r = {'nazwa': os.path.basename(sciezka), 'szukaj': '', 'licz': 'linie'}
    with open(sciezka, encoding='utf-8') as f:
        for nr, linia in enumerate(f, 1):
            linia = linia.split('#', 1)[0].strip()
            if not linia:
                continue
            if ':' not in linia:
                blad(f'linia {nr}: brakuje dwukropka')
            k, v = (s.strip() for s in linia.split(':', 1))
            if k not in ('nazwa', 'plik', 'szukaj', 'grupuj', 'licz', 'prog'):
                blad(f'linia {nr}: nieznany klucz „{k}”')
            r[k] = v
    for k in ('plik', 'grupuj', 'prog'):
        if not r.get(k):
            blad(f'brak klucza „{k}”')
    try:
        r['prog'] = int(r['prog'])
    except ValueError:
        blad('prog musi być liczbą')
    return r


def wartosc(slowa, klucz):
    if klucz.endswith('='):
        for s in slowa:
            if s.startswith(klucz):
                return s[len(klucz):]
        return None
    for i, s in enumerate(slowa[:-1]):
        if s == klucz:
            return slowa[i + 1]
    return None


def main():
    if len(sys.argv) != 2 or sys.argv[1] in ('-h', '--help'):
        print(__doc__.strip())
        print('\nUżycie: regula <plik reguły>')
        sys.exit(0 if len(sys.argv) == 2 else 2)
    r = wczytaj(sys.argv[1])
    log = os.path.expanduser(os.path.join('~', r['plik'])) if not r['plik'].startswith('/') else r['plik']
    if not os.path.exists(log):
        blad(f'nie ma pliku {r["plik"]}')
    grupy = {}
    with open(log, encoding='utf-8', errors='replace') as f:
        for linia in f:
            if r['szukaj'] and r['szukaj'] not in linia:
                continue
            slowa = linia.split()
            g = wartosc(slowa, r['grupuj'])
            if g is None:
                continue
            if r['licz'] == 'linie':
                grupy[g] = grupy.get(g, 0) + 1
            else:
                v = wartosc(slowa, r['licz'])
                if v is not None:
                    grupy.setdefault(g, set()).add(v)
    wynik = {g: (v if isinstance(v, int) else len(v)) for g, v in grupy.items()}
    alarmy = sorted((g for g, n in wynik.items() if n >= r['prog']), key=lambda g: -wynik[g])
    print(f'Reguła: {r["nazwa"]}')
    for g in alarmy:
        print(f'  ALARM  {g:<18} {wynik[g]}')
    print(f'Alarmów: {len(alarmy)}')
    wzorzec = WZORCE.get(os.path.basename(log))
    if not wzorzec:
        return
    ataki, flaga = wzorzec
    przegapione = len(ataki - set(alarmy))
    falszywe = len(set(alarmy) - ataki)
    print()
    if not przegapione and not falszywe:
        print(f'Ocena: wszystkie ataki wykryte, zero fałszywych alarmów. {flaga}')
    else:
        print(f'Ocena: przegapione ataki: {przegapione}, fałszywe alarmy: {falszywe}.')


if __name__ == '__main__':
    main()
