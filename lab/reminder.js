'use strict';
// Evening reminder about the learning streak. It works while the app is running (on macOS also after
// the window is closed). At most one notification a day, and only if no task was solved today.
const { streak, day, activeDays } = require('./store');

const TEXT = {
  pl: {
    title: 'RootLab: seria nauki',
    lose: (n) => `Twoja seria ${n} dni przepadnie o północy. Jedno zadanie wystarczy, żeby ją utrzymać.`,
    grace: (n) => `Dziś jeszcze nic. Seria ${n} dni przetrwa na dniu przerwy, ale ten masz jeden na tydzień.`,
  },
  en: {
    title: 'RootLab: learning streak',
    lose: (n) => `Your ${n}-day streak ends at midnight. One task is enough to keep it.`,
    grace: (n) => `Nothing yet today. Your ${n}-day streak will survive on a rest day, but you get one a week.`,
  },
};

// What to tell the user at this hour, or null. A pure function, so that it can be tested.
function check(u, hour, now = new Date()) {
  if (!u || !hour || now.getHours() < hour) return null;
  if (activeDays(u).has(day(now))) return null;
  const n = streak(u, now);
  if (!n) return null;
  const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(12, 0, 0, 0);
  return { kind: streak(u, tomorrow) < n ? 'lose' : 'grace', n };
}

function start({ store, settings, Notification, onClick, every = 5 * 60 * 1000 }) {
  let shown = null; // the day of the last reminder
  const tick = () => {
    const now = new Date(), today = day(now);
    if (shown === today || !Notification.isSupported()) return;
    const res = check(store.user, settings.data.reminder, now);
    if (!res) return;
    shown = today;
    const t = TEXT[settings.data.lang] || TEXT.pl;
    const n = new Notification({ title: t.title, body: t[res.kind](res.n) });
    n.on('click', onClick);
    n.show();
  };
  const timer = setInterval(tick, every);
  timer.unref?.();
  setTimeout(tick, 15000).unref?.();
  return { tick, stop: () => clearInterval(timer) };
}

module.exports = { check, start, TEXT };
