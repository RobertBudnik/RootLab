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
