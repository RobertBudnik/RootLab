#!/bin/bash
# Przygotowanie celu "poligon": CELOWO SŁABE konta i usługi. Uruchamiane raz, w izolowanej VM.
set -eux -o pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y docker.io docker-compose-v2 nftables curl python3 vsftpd samba cron tcpdump dnsmasq-base openssl

konto() { id "$1" >/dev/null 2>&1 || useradd -m -s /bin/bash "$1"; echo "$1:$2" | chpasswd; }
konto kursant kursant
konto anna sunshine
konto stazysta 'Stazysta2026'
echo 'PasswordAuthentication yes' > /etc/ssh/sshd_config.d/00-pa.conf
systemctl restart ssh

# --- Linux: dom kursanta ---
H=/home/kursant
install -d "$H/dokumenty" "$H/logi" "$H/projekty/stare/2024"
echo 'Witaj na poligonie. Rozejrzyj się: nie wszystko widać zwykłym ls.' > "$H/czytaj.txt"
echo 'PA{ukryte_pliki_zaczynaja_sie_kropka}' > "$H/.ukryta_flaga"
for i in $(seq 1 400); do echo "10.0.0.$((i % 40)) GET /strona$i 200"; done > "$H/logi/access.log"
sed -i '237a 10.0.0.66 GET /admin?token=PA{grep_znajdzie_wszystko} 403' "$H/logi/access.log"
echo 'PA{find_szuka_po_nazwie}' > "$H/projekty/stare/2024/zgubiony_klucz.key"
echo 'PA{uprawnienia_maja_znaczenie}' > "$H/dokumenty/zamkniety.txt"
chmod 000 "$H/dokumenty/zamkniety.txt"
chown -R kursant:kursant "$H"
echo 'Raport dla Anny. PA{hydra_odgadla_haslo}' > /home/anna/raport.txt
chown anna:anna /home/anna/raport.txt
chmod 600 /home/anna/raport.txt
chmod 750 /home/anna /home/stazysta

# --- Eskalacja uprawnień ---
echo 'PA{sudo_find_daje_roota}' > /root/flaga_sudo.txt
echo 'PA{suid_czyta_jak_root}' > /root/flaga_suid.txt
echo 'PA{cron_wykonal_moj_skrypt}' > /root/flaga_cron.txt
chmod 600 /root/flaga_*.txt
echo 'stazysta ALL=(root) NOPASSWD: /usr/bin/find' > /etc/sudoers.d/pa-stazysta
chmod 440 /etc/sudoers.d/pa-stazysta
install -m 4755 /usr/bin/base64 /usr/local/bin/koder
install -d /opt/kopie
printf '#!/bin/bash\n# kopia zapasowa - uruchamiana przez cron jako root\ntar -czf /var/tmp/kopia.tgz /etc/hostname 2>/dev/null\n' > /opt/kopie/backup.sh
chown stazysta:stazysta /opt/kopie/backup.sh
chmod 755 /opt/kopie/backup.sh
echo '* * * * * root /opt/kopie/backup.sh' > /etc/cron.d/pa-kopie

# --- FTP anonimowy ---
cat > /etc/vsftpd.conf <<'CONF'
listen=YES
listen_ipv6=NO
anonymous_enable=YES
local_enable=NO
write_enable=NO
anon_root=/srv/ftp
no_anon_password=YES
ftpd_banner=Serwer plikow Firmy Kowalski (vsftpd)
CONF
install -d /srv/ftp
echo 'PA{anonimowy_ftp_to_otwarte_drzwi}' > /srv/ftp/flaga.txt
printf 'Od: IT\nKonto testowe na SSH nadal działa: stazysta / Stazysta2026\nUsunąć po praktykach!\n' > /srv/ftp/notatka_it.txt
printf '%s\n' 123456 password qwerty abc123 letmein monkey football iloveyou admin welcome shadow master trustno1 princess dragon sunshine baseball superman michael charley > /srv/ftp/hasla.txt
printf 'marek:%s\n' "$(printf dragon | md5sum | cut -d' ' -f1)" > /srv/ftp/hash_marek.txt
printf '%s\n' "UEF7YmFzZTY0X3RvX25pZV9zenlmcm93YW5pZX0=" > /srv/ftp/wiadomosc.b64
systemctl restart vsftpd

# --- SMB ---
install -d -m 755 /srv/smb/publiczny
echo 'PA{smb_bez_hasla}' > /srv/smb/publiczny/flaga.txt
echo 'Plan urlopów 2027. Nic ciekawego.' > /srv/smb/publiczny/urlopy.txt
cat > /etc/samba/smb.conf <<'CONF'
[global]
  workgroup = KOWALSKI
  server string = Serwer plikow
  map to guest = Bad User
[publiczny]
  comment = Udzial dla wszystkich
  path = /srv/smb/publiczny
  guest ok = yes
  read only = yes
CONF
systemctl restart smbd

# --- Własna aplikacja web (8000) i usługi netcat (1337, 31337) ---
id paweb >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin paweb
install -d /opt/pa-web/pliki
echo 'Regulamin: nie atakuj cudzych systemów.' > /opt/pa-web/pliki/regulamin.txt
echo 'PA{wyjscie_poza_katalog}' > /opt/pa-web/sekret.txt
usluga() {
  cat > "/etc/systemd/system/$1.service" <<UNIT
[Unit]
Description=Pentest Academy $1
After=network.target
[Service]
User=paweb
ExecStart=/usr/bin/python3 /opt/pa-web/$2
Restart=always
MemoryMax=200M
[Install]
WantedBy=multi-user.target
UNIT
  systemctl enable --now "$1.service"
}
usluga pa-web web.py
usluga pa-netcat netcat.py

# --- Podstawy: procesy i usługi ---
cat > /opt/pa-web/straznik.py <<'PY2'
import time
time.sleep(10 ** 9)
PY2
cat > /opt/pa-web/zegar.py <<'PY2'
import signal, time
def sygnal(*_):
    with open('/tmp/pa-zegar.txt', 'w') as f:
        f.write('PA{sygnal_dotarl}\n')
signal.signal(signal.SIGUSR1, sygnal)
while True:
    time.sleep(3600)
PY2
cat > /etc/systemd/system/pa-straznik.service <<'UNIT'
[Unit]
Description=Straznik kopii zapasowych
After=network.target
[Service]
User=nobody
ExecStart=/usr/bin/python3 /opt/pa-web/straznik.py --klucz PA{ps_widzi_argumenty}
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/pa-zegar.service <<'UNIT'
[Unit]
Description=Zegar kursanta (reaguje na SIGUSR1)
After=network.target
[Service]
User=kursant
ExecStart=/usr/bin/python3 /opt/pa-web/zegar.py
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl enable --now pa-straznik.service pa-zegar.service

# --- Podstawy: skrypty bash ---
B=/home/kursant/bash
install -d "$B/dane"
for i in $(seq -w 1 200); do
  n=$((10#$i))
  { echo "raport $n"; if [ $((n % 15)) -eq 0 ]; then echo ALARM; fi; echo koniec; } > "$B/dane/raport_$i.txt"
done
seq 1 100 > "$B/liczby.txt"
printf '#!/bin/bash\necho "PA{skrypt_ruszyl}"\n' > "$B/policz.sh"
chmod 644 "$B/policz.sh"
printf '#!/bin/bash\nif [ "$KLUCZ" = "otworz" ]; then echo "PA{zmienne_srodowiskowe}"; else echo "Brak zmiennej KLUCZ o wlasciwej wartosci."; fi\n' > "$B/sekret.sh"
printf '#!/bin/bash\necho "Sprawdzam..."\nexit 42\n' > "$B/sprawdz.sh"
chmod 755 "$B/sekret.sh" "$B/sprawdz.sh"
chown -R kursant:kursant "$B"

# --- Podstawy: DNS (dnsmasq tylko dla strefy firma.lab) ---
cat > /etc/pa-dns.conf <<'CONF'
port=53
bind-dynamic
except-interface=lo
no-resolv
no-hosts
user=nobody
group=nogroup
local=/firma.lab/
address=/intranet.firma.lab/10.20.30.40
host-record=serwer.firma.lab,10.20.30.50
cname=www.firma.lab,serwer.firma.lab
host-record=poczta.firma.lab,10.20.30.60
mx-host=firma.lab,poczta.firma.lab,10
txt-record=flaga.firma.lab,"PA{dns_txt_mowi_wiecej}"
CONF
cat > /etc/systemd/system/pa-dns.service <<'UNIT'
[Unit]
Description=Pentest Academy DNS (firma.lab)
After=network-online.target
[Service]
ExecStart=/usr/sbin/dnsmasq -k --conf-file=/etc/pa-dns.conf
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl enable --now pa-dns.service

# --- Podstawy: usługa UDP (4040) ---
cat > /opt/pa-web/udp.py <<'PY2'
import socket
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.bind(('0.0.0.0', 4040))
while True:
    data, addr = s.recvfrom(512)
    s.sendto(b'PA{udp_bez_polaczenia}\n' if data.strip().lower() == b'hej' else b'Powiedz hej.\n', addr)
PY2

# --- Podstawy: HTTPS z certyfikatem (8443) ---
install -d -o paweb /opt/pa-web/tls
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -keyout /opt/pa-web/tls/sklep.key -out /opt/pa-web/tls/sklep.crt \
  -subj "/O=Firma Kowalski/OU=PA{certyfikat_mowi_kim_jestem}/CN=sklep.firma.lab"
chown paweb /opt/pa-web/tls/sklep.key /opt/pa-web/tls/sklep.crt
cat > /opt/pa-web/tls.py <<'PY2'
import http.server, ssl
class H(http.server.BaseHTTPRequestHandler):
    server_version = 'SklepKowalski/0.9'
    sys_version = ''
    def do_GET(self):
        body = '<!doctype html><meta charset="utf-8"><h1>Sklep Firmy Kowalski</h1><p>W budowie.</p>'.encode()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *args):
        pass
srv = http.server.ThreadingHTTPServer(('0.0.0.0', 8443), H)
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain('/opt/pa-web/tls/sklep.crt', '/opt/pa-web/tls/sklep.key')
srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
srv.serve_forever()
PY2
usluga pa-udp udp.py

# --- Podstawy: poczta (SMTP 25, POP3 110, tylko lokalnie dla firma.lab) ---
cat > /etc/systemd/system/pa-poczta.service <<'UNIT'
[Unit]
Description=Pentest Academy poczta (SMTP i POP3)
After=network.target
[Service]
User=paweb
AmbientCapabilities=CAP_NET_BIND_SERVICE
StateDirectory=pa-poczta
ExecStart=/usr/bin/python3 /opt/pa-web/poczta.py
Restart=always
MemoryMax=200M
[Install]
WantedBy=multi-user.target
UNIT
systemctl enable --now pa-poczta.service
usluga pa-tls tls.py

# --- Nagrany ruch z jawnym hasłem (do analizy) ---
sleep 2
tcpdump -i lo -w /tmp/ruch.pcap -U 'tcp port 8000' &
CAP=$!
sleep 2
curl -s -o /dev/null http://127.0.0.1:8000/
curl -s -o /dev/null -d 'login=ksiegowa&haslo=PA{http_leci_otwartym_tekstem}' http://127.0.0.1:8000/login || true
sleep 2
kill $CAP
wait $CAP || true
install -m 644 /tmp/ruch.pcap /srv/ftp/ruch.pcap

# --- DVWA (port 80) ---
install -d /opt/dvwa
echo 'PA{pierwsza_powloka_na_celu}' > /opt/dvwa/flag.txt
chmod 644 /opt/dvwa/flag.txt
cd /opt/dvwa
docker compose up -d
for i in $(seq 1 60); do
  token=$(curl -fsS -c /tmp/j http://127.0.0.1/setup.php | grep -oP "user_token' value='\K[0-9a-f]+" || true)
  if [ -n "$token" ] && curl -fsS -b /tmp/j -L --data-urlencode "create_db=Create / Reset Database" --data "user_token=$token" http://127.0.0.1/setup.php | grep -q "Setup successful"; then
    ok=1; break
  fi
  sleep 5
done
[ "${ok:-}" = 1 ]
rm -f /tmp/j
