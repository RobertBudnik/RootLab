#!/usr/bin/env python3
# Usługi tekstowe do nauki netcat: 1337 (dialog) i 31337 (banner na wysokim porcie).
import socketserver
import threading


class Dialog(socketserver.StreamRequestHandler):
    timeout = 60

    def handle(self):
        self.wfile.write('Portier 1.0. Podaj hasło (podpowiedź: czym otwiera się drzwi po angielsku?):\n'.encode())
        ok = self.rfile.readline(64).strip().lower() == b'key'
        self.wfile.write(b'Witaj. PA{netcat_to_scyzoryk}\n' if ok else b'Zle haslo.\n')


class Banner(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b'TajnaUsluga 4.2 - PA{skanuj_wszystkie_porty}\n')


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


threading.Thread(target=Server(('0.0.0.0', 31337), Banner).serve_forever, daemon=True).start()
Server(('0.0.0.0', 1337), Dialog).serve_forever()
