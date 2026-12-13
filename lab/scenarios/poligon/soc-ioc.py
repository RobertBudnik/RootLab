#!/usr/bin/env python3
"""ioc: ocenia listę wskaźników włamania (IOC) dla incydentu na web01.

Plik z listą: jeden wskaźnik w linii (adres IP, domena, ścieżka pliku, nazwa konta,
komentarz klucza SSH). Linie zaczynające się od # są pomijane.

Użycie: ioc <plik z listą>
"""
import sys

# Wskaźniki tego włamania (z logów, kopii serwera i nagrania ruchu).
WYMAGANE = {
    '203.0.113.45': 'adres atakującego',
    'kowalski-wsparcie.example': 'domena do wynoszenia danych',
    'serwis2': 'konto założone przez atakującego',
    '/var/tmp/.cache/aktualizuj.sh': 'skrypt atakującego',
    '/etc/cron.d/aktualizacja': 'zadanie cron atakującego',
    'kali@atak': 'klucz SSH atakującego',
}
# Prawdziwe, ale niewinne: ich zablokowanie zaszkodzi firmie.
NIEWINNE = {'10.0.0.23', '10.0.0.5', '10.0.0.2', 'jan', 'ewa', 'deploy', 'root', 'firma.lab', 'api.firma.lab',
            'archive.ubuntu.com', 'ntp.ubuntu.com', '/etc/cron.d/sysstat', '/home/backup/kopia.sh'}
DODATKOWE = {'backup', '192.0.2.77', 'tani-hosting.example', '198.51.100.99', '/home/backup/.ssh/authorized_keys',
             'narzedzia.tar.gz', '/var/tmp/.cache', '/var/tmp/.cache/z.sh'}


def norm(s):
    s = s.strip().lower().rstrip('/')
    for pre in ('http://', 'https://'):
        if s.startswith(pre):
            s = s[len(pre):]
    return s.split(':')[0] if s.count('.') == 3 and ':' in s else s


def main():
    if len(sys.argv) != 2 or sys.argv[1] in ('-h', '--help'):
        print(__doc__.strip())
        sys.exit(0 if len(sys.argv) == 2 else 2)
    try:
        with open(sys.argv[1], encoding='utf-8') as f:
            lista = [norm(l) for l in f if l.strip() and not l.strip().startswith('#')]
    except OSError as e:
        print(f'ioc: {e.strerror}: {sys.argv[1]}', file=sys.stderr)
        sys.exit(2)
    wym = {norm(k): v for k, v in WYMAGANE.items()}
    trafione = [k for k in wym if k in lista]
    brak = [v for k, v in wym.items() if k not in lista]
    zle = [x for x in lista if x in {norm(n) for n in NIEWINNE}]
    nieznane = [x for x in lista if x not in wym and x not in {norm(n) for n in NIEWINNE} and x not in {norm(d) for d in DODATKOWE}]
    print(f'Wskaźników na liście: {len(lista)}')
    print(f'Kluczowe wskaźniki: {len(trafione)}/{len(wym)}')
    for opis in brak:
        print(f'  brakuje: {opis}')
    if zle:
        print(f'Niewinne wpisy (fałszywe alarmy): {len(zle)}. Zablokowanie ich zaszkodzi firmie.')
    if nieznane:
        print(f'Wpisy, których nie ma w dowodach: {len(nieznane)}')
    if not brak and not zle:
        print('\nLista kompletna i bez fałszywych alarmów. PA{lista_ioc_kompletna}')


if __name__ == '__main__':
    main()
