#!/bin/bash
# Uruchamia (albo uruchamia ponownie) Twoją kopię sklepu z ~/sklep/sklep.py na porcie 8001.
pkill -u "$(id -u)" -f 'python3 sklep.py' 2>/dev/null
sleep 0.5
cd ~/sklep || exit 1
setsid nohup python3 sklep.py > sklep.log 2>&1 < /dev/null &
pid=$!
for _ in $(seq 1 30); do
  if (exec 3<>/dev/tcp/127.0.0.1/8001) 2>/dev/null; then
    echo "Sklep działa na porcie 8001."
    exit 0
  fi
  kill -0 "$pid" 2>/dev/null || break
  sleep 0.5
done
echo "Sklep się nie uruchomił. Koniec logu (~/sklep/sklep.log):"
tail -n 8 sklep.log
exit 1
