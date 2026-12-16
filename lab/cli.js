'use strict';
// Controlling the lab from a terminal: node lab/cli.js preflight|start|status|extend|soc|destroy
const { Lab } = require('./orchestrator');
const lab = new Lab();
const stamp = () => new Date().toISOString().slice(11, 19);
lab.on('log', (l) => console.log(stamp(), l));
const cmd = process.argv[2] || 'status';
(async () => {
  if (cmd === 'soc') { await lab.recover(); console.log(JSON.stringify(await lab.enableSoc(), null, 2)); process.exit(0); }
  if (cmd === 'extend') { await lab.recover(); console.log(lab.extend()); return; }
  if (!['preflight', 'start', 'status', 'destroy'].includes(cmd)) throw new Error(`Unknown command: ${cmd}`);
  const out = await lab[cmd]();
  if (out) console.log(JSON.stringify(out, null, 2));
  if (cmd === 'start') process.exit(0); // the app watches the timer
})().catch((e) => { console.error(e.message); process.exit(1); });
