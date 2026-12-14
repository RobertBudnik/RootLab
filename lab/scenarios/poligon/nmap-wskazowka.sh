#!/bin/bash
# Instalowany jako /usr/local/bin/nmap na celu i serwerze SOC, które nmapa nie mają.
# Zamiast "command not found" i rady Ubuntu "sudo apt install nmap" (do której kursant
# nie zna hasła) mówi, gdzie skanować.
cat >&2 <<EOF
nmap nie działa na tej maszynie ($(hostname), konto $(whoami)).
Skanuje się z maszyny atakującej: wpisz exit, żeby wyjść z SSH, i uruchom nmap tam.
Na maszynie atakującej sudo nie pyta o hasło.
EOF
exit 127
