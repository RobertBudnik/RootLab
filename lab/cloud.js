'use strict';
// Cloud data for a signed-in user: private progress, the public leaderboard row,
// and nick-availability checks. No library; PostgREST and RPC over fetch.
// The key is the public anon/publishable key by design. Every write is guarded by
// Row Level Security, so a user can only touch their own rows. Access tokens come
// from the Auth module and are passed in per call.
const { Offline, loadConfig } = require('./auth');

const TIMEOUT = 10000;

class Cloud {
  constructor({ url, key, fetchImpl = fetch } = {}) {
    const cfg = loadConfig();
    this.url = String(url ?? cfg.url ?? '').replace(/\/+$/, '');
    this.key = String(key ?? cfg.key ?? '');
    this.fetch = fetchImpl;
  }

  get configured() { return /^https:\/\//.test(this.url) && this.key.length > 20; }

  async call(method, route, { body, token, headers = {} } = {}) {
    let res, text;
    try {
      res = await this.fetch(this.url + route, {
        method,
        headers: { apikey: this.key, Authorization: `Bearer ${token || this.key}`, 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      text = await res.text();
    } catch (e) { throw new Offline(e); }
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      if (res.status >= 500) throw new Offline(new Error(`HTTP ${res.status}`));
      const msg = data?.msg || data?.message || data?.error_description || data?.error || `HTTP ${res.status}`;
      const err = new Error(String(msg));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // Is the nick free? Uses the public anon key (runs before sign-up). citext in the
  // DB makes this case-insensitive, so we compare lowercased here too.
  async nickTaken(nick) {
    const q = encodeURIComponent(String(nick).trim().toLowerCase());
    const rows = await this.call('GET', `/rest/v1/profiles?select=id&nick=eq.${q}&limit=1`);
    return Array.isArray(rows) && rows.length > 0;
  }

  // The private progress row, or null for a brand-new account before its row exists.
  async loadProgress(token, id) {
    const rows = await this.call('GET', `/rest/v1/progress?select=*&id=eq.${encodeURIComponent(id)}&limit=1`, { token });
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  }

  // A database without the newer `reviews` column refuses the whole row. Then the rest is
  // saved without it (reviews stay on this Mac), so sign-in and sync keep working.
  async saveProgress(token, id, data) {
    const push = ({ reviews, ...rest }) => this.call('POST', '/rest/v1/progress?on_conflict=id', {
      token,
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: { id, ...rest, ...(this.noReviews ? {} : { reviews }), updated_at: new Date().toISOString() },
    });
    try { await push(data); } catch (e) {
      if (this.noReviews || !/'reviews' column|progress\.reviews/.test(e.message)) throw e;
      this.noReviews = true;
      await push(data);
    }
  }

  async pushRanking(token, id, row) {
    await this.call('POST', '/rest/v1/ranking?on_conflict=id', {
      token,
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: { id, ...row, updated_at: new Date().toISOString() },
    });
  }

  async leaveRanking(token, id) {
    await this.call('DELETE', `/rest/v1/ranking?id=eq.${encodeURIComponent(id)}`, { token });
  }

  async view(token) {
    return this.call('POST', '/rest/v1/rpc/ranking_widok', { token, body: {} });
  }
}

module.exports = { Cloud, loadConfig };
