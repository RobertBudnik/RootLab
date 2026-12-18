#!/usr/bin/env python3
"""Sets up RootLab e-mails in Supabase: custom SMTP, 6-digit code templates, auth options.

Run: python3 scripts/setup-mail.py
Secrets are asked for with hidden input, are never written to disk, and are sent
only to the Supabase Management API (api.supabase.com).
"""
import getpass
import json
import sys
import urllib.error
import urllib.request

PROJECT = 'iuqkxazqzazfzprmgocd'
URL = f'https://api.supabase.com/v1/projects/{PROJECT}/config/auth'


def template(title):
    return f'<h2>{title}</h2>\n<p>Twój kod / Your code: <strong>{{{{ .Token }}}}</strong></p>'


def ask(label, default=None, secret=False):
    prompt = f'{label}{f" [{default}]" if default else ""}: '
    value = (getpass.getpass(prompt) if secret else input(prompt)).strip() or default
    if not value:
        sys.exit(f'Brak wartości: {label}')
    return value


def call(token, method, body=None):
    request = urllib.request.Request(
        URL, method=method, data=json.dumps(body).encode() if body else None,
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json',
                 'User-Agent': 'rootlab-setup'})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        sys.exit(f'Supabase {error.code}: {error.read().decode(errors="replace")}')
    except urllib.error.URLError as error:
        sys.exit(f'Brak połączenia: {error.reason}')


def main():
    print('Token Supabase: https://supabase.com/dashboard/account/tokens\n')
    token = ask('Token Supabase (sbp_...)', secret=True)
    call(token, 'GET')  # fail early on a wrong token

    host = ask('Serwer SMTP', 'smtp-relay.brevo.com')
    port = ask('Port', '587')
    user = ask('Login SMTP')
    password = ask('Klucz SMTP', secret=True)
    sender = ask('Adres nadawcy (potwierdzony u dostawcy)')

    call(token, 'PATCH', {
        'external_email_enabled': True,
        'mailer_autoconfirm': False,
        'mailer_otp_length': 6,
        'external_anonymous_users_enabled': False,
        'smtp_host': host,
        'smtp_port': port,
        'smtp_user': user,
        'smtp_pass': password,
        'smtp_admin_email': sender,
        'smtp_sender_name': 'RootLab',
        'rate_limit_email_sent': 30,
        'mailer_subjects_confirmation': 'RootLab: potwierdź konto',
        'mailer_templates_confirmation_content': template('RootLab: potwierdź konto'),
        'mailer_subjects_recovery': 'RootLab: reset hasła',
        'mailer_templates_recovery_content': template('RootLab: reset hasła'),
    })

    now = call(token, 'GET')
    print('\nUstawione:')
    for key in ('smtp_host', 'smtp_admin_email', 'mailer_otp_length', 'mailer_autoconfirm',
                'external_anonymous_users_enabled', 'rate_limit_email_sent'):
        print(f'  {key} = {now.get(key)}')
    ok = all('{{ .Token }}' in (now.get(f'mailer_templates_{kind}_content') or '')
             for kind in ('confirmation', 'recovery'))
    print(f'  szablony z kodem = {"tak" if ok else "NIE"}')
    print('\nTeraz zarejestruj w apce nowy adres i sprawdź, czy przyszedł kod.')


if __name__ == '__main__':
    main()
