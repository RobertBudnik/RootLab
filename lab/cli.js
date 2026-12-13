'use strict';
// Sterowanie labem z terminala: node lab/cli.js preflight|start|status|extend|destroy
const { Lab } = require('./orchestrator');
const lab = new Lab();
const stamp = () => new Date().toISOString().slice(11, 19);
lab.on('log', (l) => console.log(stamp(), l));
const cmd = process.argv[2] || 'status';
(async () => {
  if (cmd === 'extend') { await lab.recover(); console.log(lab.extend()); return; }
  if (!['preflight', 'start', 'status', 'destroy'].includes(cmd)) throw new Error(`Nieznane polecenie: ${cmd}`);
  const out = await lab[cmd]();
  if (out) console.log(JSON.stringify(out, null, 2));
  if (cmd === 'start') process.exit(0); // licznik pilnuje aplikacja
})().catch((e) => { console.error(e.message); process.exit(1); });
