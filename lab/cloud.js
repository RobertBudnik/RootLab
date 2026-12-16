'use strict';
// Global leaderboard in Supabase. No library: Auth and PostgREST through fetch.
// Every local account has its own anonymous identity in Supabase (id + refresh token in konta.json).
// We send only: the account name, XP, number of tasks and streak. The key is the anon key, which is public by design.
const fs = require('fs');
const path = require('path');

const TIMEOUT = 6000;

function loadConfig() {
  const env = { url: process.env.ROOTLAB_SUPABASE_URL, key: process.env.ROOTLAB_SUPABASE_KEY };
  if (env.url && env.key) return env;
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'cloud-config.json'), 'utf8')); } catch { return {}; }
}

class Cloud {
  constructor({ url, key, fetchImpl = fetch } = loadConfig()) {
    this.url = String(url || '').replace(/\/+$/, '');
    this.key = String(key || '');
    this.fetch = fetchImpl;
    this.tokens = new Map(); // identity id -> { access, exp }
  }

  get configured() { return /^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(this.url) && this.key.length > 20; }

  async call(method, route, { body, token, headers = {} } = {}) {
    const res = await this.fetch(this.url + route, {
      method,
      headers: { apikey: this.key, Authorization: `Bearer ${token || this.key}`, 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      const msg = data?.msg || data?.message || data?.error_description || data?.error || `HTTP ${res.status}`;
      const err = new Error(String(msg));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  remember(auth) {
    this.tokens.set(auth.user.id, { access: auth.access_token, exp: Date.now() + (auth.expires_in - 60) * 1000 });
    return { id: auth.user.id, refresh: auth.refresh_token };
  }

  // Returns { identity, token }. identity is what has to be saved with the account (it can change after a refresh).
  async session(identity) {
    if (identity?.id) {
      const t = this.tokens.get(identity.id);
      if (t && t.exp > Date.now()) return { identity, token: t.access };
      try {
        const auth = await this.call('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: identity.refresh } });
        return { identity: this.remember(auth), token: auth.access_token };
      } catch (e) {
        if (![400, 401, 403].includes(e.status)) throw e; // network or rate limit: try later, do not create a new identity
      }
    }
    const auth = await this.call('POST', '/auth/v1/signup', { body: { data: {} } });
    return { identity: this.remember(auth), token: auth.access_token };
  }

  async push(identity, row) {
    const s = await this.session(identity);
    await this.call('POST', '/rest/v1/ranking?on_conflict=id', {
      token: s.token,
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: { id: s.identity.id, ...row, updated_at: new Date().toISOString() },
    });
    return s.identity;
  }

  async view(identity) {
    const s = identity?.id ? await this.session(identity) : null;
    const data = await this.call('POST', '/rest/v1/rpc/ranking_widok', { token: s?.token, body: {} });
    return { identity: s?.identity || identity, data };
  }

  async remove(identity) {
    if (!identity?.id) return;
    const s = await this.session(identity);
    await this.call('DELETE', `/rest/v1/ranking?id=eq.${encodeURIComponent(s.identity.id)}`, { token: s.token });
    this.tokens.delete(s.identity.id);
  }
}

module.exports = { Cloud, loadConfig };
