'use strict';
// Badges: calculated from progress every time the profile is read, not stored separately.
// This way nobody can add them to the accounts file without solving the tasks.

const DEFS = [
  ['flaga', '🚩', ['Pierwsza flaga', 'Rozwiąż pierwsze zadanie.'], ['First flag', 'Solve your first task.'], (c) => c.solved >= 1],
  ['pokoj', '🚪', ['Pierwszy pokój', 'Ukończ cały pokój.'], ['First room', 'Finish a whole room.'], (c) => c.roomsDone >= 1],
  ['piec', '🏅', ['Pięć pokoi', 'Ukończ pięć pokoi.'], ['Five rooms', 'Finish five rooms.'], (c) => c.roomsDone >= 5],
  ['dziesiec', '🏆', ['Dziesięć pokoi', 'Ukończ dziesięć pokoi.'], ['Ten rooms', 'Finish ten rooms.'], (c) => c.roomsDone >= 10],
  ['czysto', '🧠', ['Bez podpowiedzi', 'Ukończ pokój bez żadnej podpowiedzi.'], ['No hints', 'Finish a room without any hint.'], (c) => c.cleanRooms >= 1],
  ['seria7', '🔥', ['Tydzień nauki', 'Seria 7 dni.'], ['A week of learning', 'A 7-day streak.'], (c) => c.streak >= 7],
  ['seria30', '☄️', ['Miesiąc nauki', 'Seria 30 dni.'], ['A month of learning', 'A 30-day streak.'], (c) => c.streak >= 30],
  ['xp500', '⭐', ['500 XP', 'Zdobądź 500 XP.'], ['500 XP', 'Earn 500 XP.'], (c) => c.xp >= 500],
  ['xp1000', '🌟', ['1000 XP', 'Zdobądź 1000 XP.'], ['1000 XP', 'Earn 1000 XP.'], (c) => c.xp >= 1000],
  ['test', '🎓', ['Znam podstawy', 'Zdaj test z Podstaw.'], ['I know the basics', 'Pass the Fundamentals test.'], (c) => c.skipped.includes('podstawy')],
  ['sowa', '🦉', ['Nocna zmiana', 'Rozwiąż zadanie między północą a piątą rano.'], ['Night shift', 'Solve a task between midnight and 5 am.'], (c) => c.night],
  ['soc', '📡', ['Pierwszy alarm', 'Ukończ pokój na serwerze SOC.'], ['First alert', 'Finish a room on the SOC server.'], (c) => c.socRooms >= 1],
  ['sciezka-podstawy', '🧱', ['Podstawy', 'Ukończ ścieżkę Podstawy.'], ['Fundamentals', 'Finish the Fundamentals path.'], (c) => c.paths.includes('podstawy')],
  ['sciezka-pentester', '⚔️', ['Junior Pentester', 'Ukończ ścieżkę Junior Pentester.'], ['Junior Pentester', 'Finish the Junior Pentester path.'], (c) => c.paths.includes('pentester')],
  ['sciezka-soc', '🛡️', ['Obrońca', 'Ukończ ścieżkę Obrona / SOC.'], ['Defender', 'Finish the Defence / SOC path.'], (c) => c.paths.includes('soc')],
  ['sciezka-forensics', '🔍', ['Tropiciel', 'Ukończ ścieżkę Web i forensics.'], ['Tracker', 'Finish the Web and forensics path.'], (c) => c.paths.includes('forensics')],
];

// rooms: Map id → room from content.js; paths: [{id, rooms: [id]}] from the map (finished rooms only).
function earned(u, { rooms, paths, streak, xp }) {
  const solved = Object.keys(u.solved).filter((id) => [...rooms.values()].some((r) => r.tasks.some((t) => t.id === id)));
  const finished = [...rooms.values()].filter((r) => r.tasks.every((t) => u.solved[t.id]));
  const c = {
    solved: solved.length,
    roomsDone: finished.length,
    cleanRooms: finished.filter((r) => r.tasks.every((t) => !u.hints?.[t.id])).length,
    socRooms: finished.filter((r) => r.machine === 'soc').length,
    paths: paths.filter((p) => p.rooms.length && p.rooms.every((id) => finished.some((r) => r.id === id))).map((p) => p.id),
    night: Object.values(u.solved).some((s) => new Date(s.at).getHours() < 5),
    skipped: u.skipped || [],
    streak,
    xp,
  };
  return DEFS.filter((d) => d[4](c)).map((d) => d[0]);
}

const list = (lang) => DEFS.map(([id, icon, pl, en]) => ({ id, icon, name: (lang === 'en' ? en : pl)[0], desc: (lang === 'en' ? en : pl)[1] }));

module.exports = { earned, list };
