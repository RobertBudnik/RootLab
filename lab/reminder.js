'use strict';
// Wieczorne przypomnienie o serii nauki. Działa, dopóki aplikacja jest uruchomiona (na macOS także po
// zamknięciu okna). Najwyżej jedno powiadomienie dziennie i tylko wtedy, gdy dziś nie było zadania.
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

// Co powiedzieć użytkownikowi o tej porze, albo null. Czyste, żeby dało się to przetestować.
function check(u, hour, now = new Date()) {
  if (!u || !hour || now.getHours() < hour) return null;
  if (activeDays(u).has(day(now))) return null;
  const n = streak(u, now);
  if (!n) return null;
  const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(12, 0, 0, 0);
  return { kind: streak(u, tomorrow) < n ? 'lose' : 'grace', n };
}

function start({ store, settings, Notification, onClick, every = 5 * 60 * 1000 }) {
  let shown = null; // dzień, w którym już przypomniano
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
