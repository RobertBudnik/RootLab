'use strict';
// Password strength, shared by the window (meter + messages) and the main process
// (a final guard before sign-up / reset). Loaded as a <script> in the window and
// required() in Node, so it exports to both.
(function (root) {
  // A short list of the most common passwords. Not a full dictionary: it only stops
  // the worst, obvious choices. Supabase's leaked-password protection (HaveIBeenPwned)
  // is the real defence and is enabled in the dashboard.
  var COMMON = new Set([
    'password', 'password1', 'password123', 'passw0rd', 'haslo123', 'qwerty', 'qwerty123',
    'qwertyuiop', '1234567890', '123456789', '12345678', '123123123', 'abc123456',
    'iloveyou', 'admin123', 'administrator', 'letmein123', 'welcome123', 'zaq12wsx',
    'qazwsxedc', '1q2w3e4r5t', 'q1w2e3r4t5', 'asdfghjkl', 'football1', 'superman1',
    'dragon123', 'monkey123', 'trustno1', 'sunshine1', 'princess1', 'baseball1',
    'rootlab123', 'rootroot', 'toor', 'kalilinux', 'changeme123', 'secret123',
  ]);

  // An error key (for i18n) when the password is too weak, or null when it passes.
  function weakReason(pw, opts) {
    opts = opts || {};
    pw = String(pw == null ? '' : pw);
    if (pw.length < 10) return 'passShort';
    var low = pw.toLowerCase();
    if (COMMON.has(low)) return 'passCommon';
    var nick = String(opts.nick || '');
    if (nick.length >= 3 && low.indexOf(nick.toLowerCase()) !== -1) return 'passPersonal';
    var local = String(opts.email || '').split('@')[0];
    if (local.length >= 3 && low.indexOf(local.toLowerCase()) !== -1) return 'passPersonal';
    var classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(function (r) { return r.test(pw); }).length;
    if (classes < 2) return 'passSimple';
    return null;
  }

  // A 0..4 bar for the meter. 0 = fails the rules above, 4 = long and varied.
  function score(pw, opts) {
    pw = String(pw == null ? '' : pw);
    if (weakReason(pw, opts)) return 0;
    var classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(function (r) { return r.test(pw); }).length;
    var s = 1;
    if (pw.length >= 12) s++;
    if (pw.length >= 16) s++;
    if (classes >= 3) s++;
    return Math.min(4, s);
  }

  root.weakReason = weakReason;
  root.score = score;
  root.COMMON = COMMON;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.Pass = {}));
