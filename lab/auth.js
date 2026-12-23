'use strict';
// Supabase Auth over fetch, no library. Email + password with a 6-digit email code
// for verifying sign-up and for resetting the password. Passwords are only ever
// sent to Supabase, which hashes them; we never store or handle a raw password.
// Only the refresh token and the user id are kept on disk, in sesja.json. The token is
// encrypted with the system keychain (Electron safeStorage) when it is available.
const fs = require('fs');
const path = require('path');

const TIMEOUT = 12000;

// A network/offline problem, as opposed to a rejected credential. The UI shows a
// retry screen for these and never signs the user out because of one.
class Offline extends Error {
  constructor(cause) { super('offline'); this.name = 'Offline'; this.cause = cause; }
}

// Supabase refused the session itself. Its answers carry an error code; a wrong API key or a page
// from a company proxy does not, and those must not sign anyone out.
const rejected = (e) => [400, 401, 403].includes(e.status) && !!e.code;

function loadConfig() {
  const env = { url: process.env.ROOTLAB_SUPABASE_URL, key: process.env.ROOTLAB_SUPABASE_KEY };
  if (env.url && env.key) return env;
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'cloud-config.json'), 'utf8')); } catch { return {}; }
}

class Auth {
  constructor({ url, key, dir, fetchImpl = fetch, safe = null } = {}) {
    const cfg = loadConfig();
    this.url = String(url ?? cfg.url ?? '').replace(/\/+$/, '');
    this.key = String(key ?? cfg.key ?? '');
    this.fetch = fetchImpl;
    this.file = path.join(dir, 'sesja.json');
    this.session = null; // { access, refresh, exp, user: { id, email, nick } }
    this.safe = safe && safe.isEncryptionAvailable() ? safe : null;
    this.saved = this._read();
  }

  // The stored session: { refresh, id }. An encrypted token that cannot be decrypted (another
  // keychain, a copied file) counts as no session, so the user just signs in again.
  _read() {
    try {
      const f = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (f.enc) return this.safe ? { refresh: this.safe.decryptString(Buffer.from(f.enc, 'base64')), id: f.id } : null;
      return f.refresh ? f : null; // an older plain file: it is encrypted at the next sign-in
    } catch { return null; }
  }

  get configured() { return /^https:\/\//.test(this.url) && this.key.length > 20; }
  get user() { return this.session?.user || null; }

  async call(method, route, { body, token } = {}) {
    let res, text;
    try {
      res = await this.fetch(this.url + route, {
        method,
        headers: { apikey: this.key, Authorization: `Bearer ${token || this.key}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      text = await res.text();
    } catch (e) { throw new Offline(e); } // DNS, timeout, no internet, a connection cut in the middle
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      if (res.status >= 500) throw new Offline(new Error(`HTTP ${res.status}`));
      const code = data?.error_code || data?.error || '';
      const msg = data?.msg || data?.message || data?.error_description || code || `HTTP ${res.status}`;
      const err = new Error(String(msg));
      err.status = res.status;
      err.code = String(code || '');
      throw err;
    }
    return data;
  }

  _store(auth) {
    if (!auth?.access_token || !auth.user) throw new Offline(new Error('unexpected answer')); // e.g. a Wi-Fi login page
    this.session = {
      access: auth.access_token,
      refresh: auth.refresh_token,
      exp: Date.now() + ((auth.expires_in || 3600) - 60) * 1000,
      user: { id: auth.user.id, email: auth.user.email, nick: auth.user.user_metadata?.nick || null },
    };
    this.saved = { refresh: this.session.refresh, id: this.session.user.id };
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const file = this.safe ? { enc: this.safe.encryptString(this.saved.refresh).toString('base64'), id: this.saved.id } : this.saved;
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(file), { mode: 0o600 });
      fs.renameSync(`${this.file}.tmp`, this.file);
    } catch { /* a full disk: the session works until the app closes */ }
    return this.session;
  }

  _forget() {
    this.session = null;
    this.saved = null;
    try { fs.unlinkSync(this.file); } catch { /* none */ }
  }

  // Sign up. Returns the user when the account is usable at once (email confirmation is
  // off in Supabase), or { verify: true } when Supabase still wants an email code first.
  // When the signup gave no session, one sign-in is tried: with confirmation off this is
  // what makes the account usable; with it on, Supabase refuses and the code screen shows.
  // { created: true } = the account exists, but the connection was lost before the sign-in.
  async signUp(email, password, nick, tier) {
    const data = await this.call('POST', '/auth/v1/signup', { body: { email, password, data: { nick, tier } } });
    if (data?.access_token) return { user: this._store(data).user };
    try {
      return await this.signIn(email, password);
    } catch (e) {
      if (e instanceof Offline) return { created: true };
      if (e.code === 'email_not_confirmed' || /not confirmed/i.test(e.message)) return { verify: true };
      throw e;
    }
  }

  async verifySignup(email, token) {
    const data = await this.call('POST', '/auth/v1/verify', { body: { type: 'signup', email, token } });
    return { user: this._store(data).user };
  }

  async resend(email) { await this.call('POST', '/auth/v1/resend', { body: { type: 'signup', email } }); }

  async signIn(email, password) {
    const data = await this.call('POST', '/auth/v1/token?grant_type=password', { body: { email, password } });
    return { user: this._store(data).user };
  }

  async recover(email) { await this.call('POST', '/auth/v1/recover', { body: { email } }); }

  // Verify the recovery code, then set the new password with the session it gives. The code works
  // only once, so the session is kept in memory for another try when the password is refused.
  // The user is signed in only after the password has been changed.
  async resetPassword(email, token, password) {
    const key = `${email}\n${token}`;
    if (this.recovery?.key !== key) {
      const data = await this.call('POST', '/auth/v1/verify', { body: { type: 'recovery', email, token } });
      if (!data?.access_token) throw new Offline(new Error('unexpected answer'));
      this.recovery = { key, data, sent: null };
    }
    const r = this.recovery;
    try {
      await this.call('PUT', '/auth/v1/user', { token: r.data.access_token, body: { password } });
    } catch (e) {
      if (e instanceof Offline) r.sent = password; // the answer was lost, the change may have been made
      if (e.status === 401 || e.status === 403) this.recovery = null;
      if (!(e.code === 'same_password' && r.sent === password)) throw e;
    }
    this.recovery = null;
    return { user: this._store(r.data).user };
  }

  // Check the current password by signing in again (Supabase has no
  // "verify current password" endpoint). Throws badPass on a wrong one; any
  // other error (offline, too many attempts) goes on unchanged.
  async verifyPassword(password) {
    if (!this.user?.email) await this.token(); // after an offline start only the saved token is known
    const email = this.user?.email;
    if (!email) throw Object.assign(new Error('badPass'), { status: 401 });
    try {
      await this.call('POST', '/auth/v1/token?grant_type=password', { body: { email, password } });
    } catch (e) {
      if (e.code !== 'invalid_credentials' && !/invalid login/i.test(e.message)) throw e;
      throw Object.assign(new Error('badPass'), { status: 401 });
    }
  }

  // Change the password of the signed-in user, after checking the old one.
  async changePassword(oldPassword, newPassword) {
    await this.verifyPassword(oldPassword);
    const token = await this.token();
    await this.call('PUT', '/auth/v1/user', { token, body: { password: newPassword } });
  }

  async signOut() {
    const token = this.session?.access;
    if (token) await this.call('POST', '/auth/v1/logout?scope=local', { token }).catch(() => {});
    this._forget();
  }

  // Best-effort sign-in from a stored refresh token. null = no/expired session
  // (show the login screen). Throws Offline when the server cannot be reached
  // (show the retry screen; keep the stored token).
  async restore() {
    if (!this.saved?.refresh) return null;
    try {
      const data = await this.call('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: this.saved.refresh } });
      return this._store(data).user;
    } catch (e) {
      if (!rejected(e)) throw e instanceof Offline ? e : new Offline(e); // too many attempts and the like: keep the token
      this._forget(); // token rejected: a real logout
      return null;
    }
  }

  // A fresh access token for authenticated requests; refreshes when near expiry. When the server
  // refuses the refresh token, it is forgotten and noSession tells the caller to ask for a sign-in.
  async token() {
    if (this.session && this.session.exp > Date.now()) return this.session.access;
    const refresh = this.session?.refresh || this.saved?.refresh;
    if (!refresh) throw Object.assign(new Error('noSession'), { status: 401 });
    try {
      const data = await this.call('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: refresh } });
      return this._store(data).access;
    } catch (e) {
      if (!rejected(e)) throw e;
      this._forget();
      throw Object.assign(new Error('noSession'), { status: 401 });
    }
  }

  // Delete the account for good, through the delete-account edge function
  // (service_role stays on the server). The old password is verified first.
  async deleteAccount(password) {
    await this.verifyPassword(password);
    const token = await this.token();
    await this.call('POST', '/functions/v1/delete-account', { token, body: { password } });
    this._forget();
  }
}

module.exports = { Auth, Offline, loadConfig };
