#!/usr/bin/env python3
"""Turns the e-mail code at sign-up off or on in Supabase (the "Confirm email" switch).

  python3 scripts/confirm-mode.py off    new accounts work at once, no code is sent
  python3 scripts/confirm-mode.py on     new accounts need the 6-digit e-mail code again

The Supabase token is asked for with hidden input and is never written to disk.
The same switch is in the dashboard: Authentication -> Sign In / Providers -> Email -> Confirm email.
Password reset still sends a code by e-mail either way.
"""
import getpass
import json
import sys
import urllib.error
import urllib.request

REF = 'iuqkxazqzazfzprmgocd'
URL = f'https://api.supabase.com/v1/projects/{REF}/config/auth'


def call(token, method, body=None):
    request = urllib.request.Request(
        URL, method=method, data=json.dumps(body).encode() if body else None,
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json', 'User-Agent': 'rootlab-setup'})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        sys.exit(f'Supabase {error.code}: {error.read().decode(errors="replace")}')
    except urllib.error.URLError as error:
        sys.exit(f'Brak połączenia: {error.reason}')


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ('on', 'off'):
        sys.exit(__doc__)
    auto = sys.argv[1] == 'off'
    print('Token Supabase: https://supabase.com/dashboard/account/tokens\n')
    token = getpass.getpass('Token Supabase (sbp_...): ').strip()
    call(token, 'GET')  # fail early on a wrong token
    call(token, 'PATCH', {'mailer_autoconfirm': auto})
    now = call(token, 'GET').get('mailer_autoconfirm')
    print(f'\nmailer_autoconfirm = {now} ({"bez kodu" if now else "z kodem"})')


if __name__ == '__main__':
    main()
