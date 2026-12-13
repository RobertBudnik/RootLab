#!/usr/bin/env python3
# Generuje nagrane logi do pokoi SOC. Ziarno stałe: liczby w zadaniach zawsze się zgadzają.
import json, random, sys
from datetime import datetime, timedelta

out = sys.argv[1]
rnd = random.Random(2026)
USERS = ['root', 'admin', 'test', 'oracle', 'ubuntu', 'postgres', 'guest', 'pi', 'ftp', 'user']


def syslog(t, host, proc, msg):
    return f"{t.strftime('%b')} {t.day:2d} {t.strftime('%H:%M:%S')} {host} {proc}[{rnd.randint(1000, 60000)}]: {msg}"


# --- auth.log: dwa ataki na SSH, jeden udany ---
ev = []
day = datetime(2026, 12, 3, 0, 0, 0)
for h in range(0, 24):  # zwykły ruch: logowania kluczem z sieci firmy
    for _ in range(3):
        t = day + timedelta(hours=h, minutes=rnd.randint(0, 59), seconds=rnd.randint(0, 59))
        who = rnd.choice(['jan', 'ewa', 'deploy'])
        ev.append((t, 'sshd', f'Accepted publickey for {who} from 10.0.0.{rnd.randint(10, 30)} port {rnd.randint(40000, 65000)} ssh2'))
for i in range(3):  # pomyłka pracownika
    t = day + timedelta(hours=9, minutes=4, seconds=10 + i * 7)
    ev.append((t, 'sshd', f'Failed password for ewa from 10.0.0.23 port {50100 + i} ssh2'))
t = day + timedelta(hours=1, minutes=40)
for i in range(25):  # krótki atak z drugiego adresu
    t += timedelta(seconds=rnd.randint(2, 6))
    ev.append((t, 'sshd', f'Failed password for root from 192.0.2.77 port {rnd.randint(30000, 60000)} ssh2'))
t = day + timedelta(hours=2, minutes=13, seconds=5)
for i in range(137):  # główny atak
    t += timedelta(seconds=rnd.randint(1, 4))
    u = rnd.choice(USERS)
    pre = '' if u in ('root', 'admin') else 'invalid user '
    ev.append((t, 'sshd', f'Failed password for {pre}{u} from 203.0.113.45 port {rnd.randint(30000, 60000)} ssh2'))
hit = day + timedelta(hours=2, minutes=21, seconds=37)
ev.append((hit, 'sshd', 'Accepted password for backup from 203.0.113.45 port 51234 ssh2'))
ev.append((hit + timedelta(seconds=1), 'sshd', 'pam_unix(sshd:session): session opened for user backup(uid=1001) by (uid=0)'))
ev.append((hit + timedelta(minutes=2, seconds=4), 'sudo', 'backup : TTY=pts/0 ; PWD=/home/backup ; USER=root ; COMMAND=/usr/sbin/useradd -m serwis2'))
ev.append((hit + timedelta(minutes=2, seconds=4), 'useradd', 'new user: name=serwis2, UID=1002, GID=1002, home=/home/serwis2, shell=/bin/sh, from=/dev/pts/0'))
ev.append((hit + timedelta(minutes=3), 'sshd', 'Disconnected from user backup 203.0.113.45 port 51234'))
ev.sort(key=lambda e: e[0])
with open(f'{out}/auth.log', 'w') as f:
    for t, proc, msg in ev:
        f.write(syslog(t, 'web01', proc, msg) + '\n')

# --- access.log: zwykli goście, skaner katalogów, potem sqlmap ---
PAGES = ['/', '/oferta', '/kontakt', '/o-nas', '/produkt?id=1', '/produkt?id=2', '/css/styl.css', '/img/logo.png']
BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
lines = []
day = datetime(2026, 12, 4, 0, 0, 0)


def access(t, ip, req, code, size, ua):
    return (t, f'{ip} - - [{t.strftime("%d/%b/%Y:%H:%M:%S")} +0100] "{req} HTTP/1.1" {code} {size} "-" "{ua}"')


for _ in range(600):
    t = day + timedelta(seconds=rnd.randint(0, 86399))
    lines.append(access(t, f'10.0.{rnd.randint(1, 9)}.{rnd.randint(2, 250)}', 'GET ' + rnd.choice(PAGES), 200, rnd.randint(800, 9000), BROWSER))
words = [w.strip() for w in 'admin backup.zip login images uploads config test old dev api panel .git cgi-bin wp-admin phpmyadmin server-status'.split()]
words += [f'katalog{i}' for i in range(380)]
t = day + timedelta(hours=14, minutes=2)
for w in words:
    t += timedelta(milliseconds=rnd.randint(40, 160))
    code, size = (301, 0) if w == 'admin' else (200, 48213) if w == 'backup.zip' else (404, 196)
    lines.append(access(t, '198.51.100.23', f'GET /{w}', code, size, 'gobuster/3.6'))
t = day + timedelta(hours=14, minutes=31)
for i in range(60):
    t += timedelta(seconds=rnd.randint(1, 3))
    payload = rnd.choice(['1%20AND%201%3D1', '1%27', '1%20UNION%20SELECT%20NULL--', '1%20UNION%20SELECT%20login%2Chaslo%20FROM%20uzytkownicy--', '1%20AND%20SLEEP(5)'])
    lines.append(access(t, '198.51.100.23', f'GET /produkt?id={payload}', rnd.choice([200, 500]), rnd.randint(200, 3000), 'sqlmap/1.8.11#stable (https://sqlmap.org)'))
lines.sort(key=lambda e: e[0])
with open(f'{out}/access.log', 'w') as f:
    f.write('\n'.join(l for _, l in lines) + '\n')

# --- Pokoje o wykrywaniu. Osobne ziarno: dane wyżej zostają bez zmian. ---
rnd = random.Random(7)

# zapora.log: szybki skan, powolny skan, zwykły ruch i jeden bardzo aktywny klient
fw = []
day = datetime(2026, 12, 5, 0, 0, 0)


def zapora(t, src, dpt, ok):
    up = int((t - day).total_seconds()) + 86400 * 3
    act = 'ACCEPT' if ok else 'DROP'
    return (t, f"{t.strftime('%b')} {t.day:2d} {t.strftime('%H:%M:%S')} fw01 kernel: [{up}.{rnd.randint(0, 999999):06d}] pa-zapora {act} IN=eth0 OUT= SRC={src} DST=10.0.0.5 PROTO=TCP SPT={rnd.randint(30000, 65000)} DPT={dpt} SYN")


OPEN = (22, 80, 443)
for _ in range(400):  # zwykli goście strony
    t = day + timedelta(seconds=rnd.randint(0, 86399))
    fw.append(zapora(t, f'100.64.{rnd.randint(1, 6)}.{rnd.randint(2, 250)}', rnd.choice((80, 443)), True))
for _ in range(300):  # jeden bardzo aktywny, ale zwyczajny klient
    t = day + timedelta(seconds=rnd.randint(0, 86399))
    fw.append(zapora(t, '100.64.7.7', 443, True))
for h in range(8, 17):  # administrator
    fw.append(zapora(day + timedelta(hours=h, minutes=rnd.randint(0, 59)), '10.0.0.23', 22, True))
ports = list(range(1, 1001))
rnd.shuffle(ports)
t = day + timedelta(hours=10, minutes=15, seconds=3)
for p in ports:  # szybki skan
    t += timedelta(milliseconds=rnd.randint(5, 15))
    fw.append(zapora(t, '198.51.100.66', p, p in OPEN))
SLOW = [21, 23, 25, 53, 110, 111, 135, 139, 143, 161, 389, 445, 465, 587, 631, 993, 995, 1080, 1433, 1521,
        2049, 2375, 3000, 3306, 3389, 5000, 5432, 5900, 5985, 6379, 8000, 8008, 8080, 8443, 8888, 9000, 9090, 9200, 11211, 27017]
for i, p in enumerate(SLOW):  # powolny skan: jeden port co 30 minut
    fw.append(zapora(day + timedelta(minutes=10 + 30 * i, seconds=rnd.randint(0, 9)), '192.0.2.200', p, False))
fw.sort(key=lambda e: e[0])
with open(f'{out}/zapora.log', 'w') as f:
    f.write('\n'.join(l for _, l in fw) + '\n')

# poczta-auth.log: password spraying z pięciu adresów i pracownik z wciśniętym Caps Lockiem
NAMES = ['adam', 'agata', 'aleksander', 'alicja', 'anna', 'bartek', 'beata', 'damian', 'dorota', 'ewelina',
         'filip', 'grzegorz', 'hanna', 'igor', 'iwona', 'jakub', 'joanna', 'julia', 'karol', 'karolina',
         'krzysztof', 'lena', 'lukasz', 'magda', 'marcin', 'marek', 'marta', 'michal', 'monika', 'natalia',
         'oliwia', 'patryk', 'paulina', 'piotr', 'rafal', 'sebastian', 'szymon', 'tomasz', 'weronika', 'zofia']
ev = []
day = datetime(2026, 12, 6, 0, 0, 0)
for _ in range(50):  # zwykłe logowania w dzień
    t = day + timedelta(hours=rnd.randint(7, 17), minutes=rnd.randint(0, 59), seconds=rnd.randint(0, 59))
    ev.append((t, f'Accepted password for {rnd.choice(NAMES)} from 10.0.1.{rnd.randint(10, 90)} port {rnd.randint(40000, 65000)} ssh2'))
t = day + timedelta(hours=8, minutes=2)
for i in range(20):  # Caps Lock
    t += timedelta(seconds=rnd.randint(3, 9))
    ev.append((t, f'Failed password for kamil from 10.0.0.31 port {rnd.randint(40000, 65000)} ssh2'))
ev.append((t + timedelta(seconds=40), f'Accepted password for kamil from 10.0.0.31 port {rnd.randint(40000, 65000)} ssh2'))
for r, start in enumerate((day + timedelta(hours=3), day + timedelta(hours=4, minutes=30))):
    t = start
    for i, name in enumerate(NAMES):
        t += timedelta(seconds=rnd.randint(20, 40))
        ip = f'203.0.113.{10 + (i + r) % 5}'
        if r == 1 and name == 'marta':
            ev.append((t, f'Accepted password for marta from {ip} port {rnd.randint(30000, 60000)} ssh2'))
            ev.append((t + timedelta(seconds=1), 'pam_unix(sshd:session): session opened for user marta(uid=1027) by (uid=0)'))
        else:
            ev.append((t, f'Failed password for {name} from {ip} port {rnd.randint(30000, 60000)} ssh2'))
ev.sort(key=lambda e: e[0])
with open(f'{out}/poczta-auth.log', 'w') as f:
    for t, msg in ev:
        f.write(syslog(t, 'mail01', 'sshd', msg) + '\n')
