#!/bin/bash
# Przygotowanie serwera SOC: centralny rsyslog + nagrane logi do analizy. Uruchamiane raz, w izolowanej VM.
set -eux -o pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y rsyslog jq python3 nftables file unzip xxd binutils tcpdump
id analityk >/dev/null 2>&1 || useradd -m -s /bin/bash -G adm analityk
echo 'analityk:analityk' | chpasswd
echo 'PasswordAuthentication yes' > /etc/ssh/sshd_config.d/00-pa.conf
systemctl restart ssh

# Centralne logi: każda maszyna laboratorium do osobnego pliku w /var/log/zdalne.
install -d -o syslog -g adm -m 2750 /var/log/zdalne
cat > /etc/rsyslog.d/10-pa-zdalne.conf <<'CONF'
module(load="imudp")
input(type="imudp" port="514" ruleset="zdalne")
module(load="imtcp")
input(type="imtcp" port="514" ruleset="zdalne")
template(name="PlikZdalny" type="string" string="/var/log/zdalne/%HOSTNAME%.log")
ruleset(name="zdalne") {
  action(type="omfile" dynaFile="PlikZdalny" fileCreateMode="0640" fileGroup="adm" dirCreateMode="02750")
}
CONF
systemctl restart rsyslog

# Nagrane logi do pokoi (zawsze takie same).
install -d -o analityk -g analityk /home/analityk/sprawy
python3 /opt/pa-soc-logs.py /home/analityk/sprawy
chown -R analityk:analityk /home/analityk/sprawy
# Reguły wykrywania: przykład do przerobienia w pokoju o regułach.
install -d -o analityk -g analityk /home/analityk/reguly
cat > /home/analityk/reguly/przyklad.reg <<'REG'
# Przykładowa reguła: za dużo nieudanych logowań z jednego adresu.
nazwa: zgadywanie hasel SSH
plik: sprawy/auth.log
szukaj: Failed password
grupuj: from
licz: linie
prog: 1000
REG
chown analityk:analityk /home/analityk/reguly/przyklad.reg
# Szablon raportu z incydentu.
install -d -o analityk -g analityk /home/analityk/raport
cat > /home/analityk/raport/szablon.md <<'MD'
# Raport z incydentu: serwer web01

## Podsumowanie
<!-- 3-4 zdania dla zarządu: co się stało, kiedy, jakie skutki. Bez żargonu. -->

## Oś czasu
<!-- Zdarzenia po kolei, z datą i godziną. -->

## Wskaźniki (IOC)
<!-- Adresy, domeny, pliki, konta, klucze atakującego. -->

## Wpływ
<!-- Co atakujący przejął, co wyniósł, kogo to dotyczy. -->

## Działania
<!-- Co zrobiono: powstrzymanie, usunięcie, odzyskiwanie. -->

## Rekomendacje
<!-- Co poprawić, żeby to się nie powtórzyło. -->
MD
chown analityk:analityk /home/analityk/raport/szablon.md
# Dowody do pokoi forensics.
install -d -o analityk -g analityk /home/analityk/dowody
python3 /opt/pa-soc-dowody.py /home/analityk/dowody
python3 /opt/pa-soc-ruch.py /home/analityk/dowody
chown -R analityk:analityk /home/analityk/dowody
echo 'Sprawy do analizy są w katalogu sprawy/. Logi z innych maszyn: /var/log/zdalne/' > /home/analityk/czytaj.txt
chown analityk:analityk /home/analityk/czytaj.txt
