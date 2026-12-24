// Maak die twee intekenskakels uit die lewendige kalender. Loop elke uur op GitHub (.github/workflows/kalender.yml).
import { writeFileSync } from 'node:fs';
import { firebaseConfig } from '../shared.js';
import { isOri, maakICS } from '../ics.js';

const r = await fetch(firebaseConfig.databaseURL + '/events.json');
if(!r.ok) throw new Error('Firebase gee ' + r.status);
const events = Object.values(await r.json() || {}).filter(e=>e && e.audience !== 'hk');
if(!events.length) throw new Error('Geen events gekry nie; die ou lêers bly net so.');
writeFileSync('hennops.ics', maakICS(events.filter(e=>!isOri(e)), 'Huis Hennops'));
writeFileSync('hennops-orientering.ics', maakICS(events, 'Huis Hennops'));
console.log(events.length + ' events');
