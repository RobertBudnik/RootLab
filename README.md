# Pentest Academy (macOS)
Interaktywna nauka od zera do pentestera: 25 modułów, lekcje, symulowane laby w terminalu, quizy, XP i rangi.
Uruchomienie na Macu (wymaga Node.js 22.12 lub nowszego): `npm install && npm start`
Instalator .dmg: `npm run dist`
Wszystkie laby to bezpieczne symulacje. Testuj wyłącznie za zgodą właściciela systemu.

## Lab na żywo (Apple Silicon)

Zakładka „Lab na żywo (VM)” stawia dwie maszyny wirtualne przez [Limę](https://lima-vm.io) (`vz`):
atakującą (Debian ARM64 + narzędzia Kali) i cel (Ubuntu ARM64 z DVWA).

- Pierwsze uruchomienie buduje maszyny bazowe (potrzebny internet i ok. 20 GB wolnego miejsca).
- Lab to kopie baz. „Zakończ i usuń” kasuje kopie, bazy zostają.
- Sesja trwa 2 godziny, można ją przedłużać.
- Sieć `user-v2`, bez bridge i bez przekierowań portów. Firewall w maszynach wypuszcza ruch tylko do podsieci laboratorium.
  Uczeń ma na maszynie atakującej `sudo`, więc ten firewall chroni przed pomyłką, nie przed celowym obejściem.

Bez interfejsu: `node lab/cli.js preflight|start|status|extend|destroy`.

Usunięcie maszyn bazowych (np. po zmianie szablonów): `limactl delete pa-base-target pa-base-attacker`.
