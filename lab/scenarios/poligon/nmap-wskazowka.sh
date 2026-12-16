#!/bin/bash
# Installed as /usr/local/bin/nmap on the target and the SOC server, which do not have nmap.
# Instead of "command not found" and Ubuntu's advice "sudo apt install nmap" (the learner
# does not know that password), it says where to scan.
cat >&2 <<EOF
nmap nie działa na tej maszynie ($(hostname), konto $(whoami)).
Skanuje się z maszyny atakującej: wpisz exit, żeby wyjść z SSH, i uruchom nmap tam.
Na maszynie atakującej sudo nie pyta o hasło.
EOF
exit 127
