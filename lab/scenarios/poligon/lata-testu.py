#!/usr/bin/env python3
"""lata-testu: sprawdza, czy logowanie w sklepie (port 8001) jest odporne na SQL injection i nadal działa."""
import sys
import urllib.error
import urllib.parse
import urllib.request

ATAKI = [  # (login, hasło, opis)
    ("' OR 1=1 -- ", 'x', "klasyczny atak ' OR 1=1 --"),
    ("admin' -- ", 'x', 'ucięcie sprawdzania hasła po loginie admin'),
    ('jan', "x' OR '1'='1", 'warunek zawsze prawdziwy w haśle'),
]
POPRAWNE = [
    ('jan', 'Lato2026', 'zwykłe logowanie jana'),
    ("o'neil", 'Zima2026', 'login z apostrofem (filtr apostrofów go zepsuje)'),
]


def loguj(adres, login, haslo):
    dane = urllib.parse.urlencode({'login': login, 'haslo': haslo}).encode()
    try:
        with urllib.request.urlopen(adres, dane, timeout=5) as r:
            return r.status, r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace')


def main():
    if len(sys.argv) != 2 or sys.argv[1] in ('-h', '--help'):
        print('Użycie: lata-testu ADRES_CELU   (np. lata-testu 192.168.104.5)')
        sys.exit(0 if len(sys.argv) == 2 else 2)
    adres = f'http://{sys.argv[1]}:8001/login'
    print(f'Sprawdzam {adres}\n')
    wszystko = True
    try:
        for login, haslo, opis in ATAKI:
            kod, tresc = loguj(adres, login, haslo)
            ok = kod == 401 and 'Zalogowano' not in tresc
            wszystko &= ok
            print(('✓ odparty: ' if ok else '✗ dziura nadal działa: ') + opis + ('' if ok or kod != 500 else ' (sklep zwraca błąd SQL)'))
        for login, haslo, opis in POPRAWNE:
            kod, tresc = loguj(adres, login, haslo)
            ok = kod == 200 and f'Zalogowano jako {login}' in tresc
            wszystko &= ok
            print(('✓ działa: ' if ok else '✗ sklep nie wpuszcza prawdziwego użytkownika: ') + opis)
    except (urllib.error.URLError, OSError):
        print('Sklep nie odpowiada. Uruchom na celu polecenie sklep-start i sprawdź ~/sklep/sklep.log.')
        sys.exit(2)
    if wszystko:
        print('\nDziura załatana, a sklep nadal działa. PA{dziura_zalatana}')
    else:
        print('\nJeszcze nie. Popraw ~/sklep/sklep.py, uruchom sklep-start na celu i sprawdź ponownie.')
        sys.exit(1)


main()
