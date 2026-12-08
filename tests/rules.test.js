// Toetse vir database.rules.json. Loop met: npm install && npm test  (het Node en Java nodig).
// Elke toets beskryf iets wat NOOIT mag gebeur nie (of altyd moet werk). As iemand die reëls breek, faal 'n toets.
import { readFileSync } from 'node:fs';
import { test, before, after, beforeEach } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

let env;
const KODE = 'vuurvas';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hennops',
    database: { rules: readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9000 }
  });
});
after(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async ctx => {
    await ctx.database().ref().set({
      settings: { huiskode: { value: KODE } },
      roles: { hk1: { hk: true }, prim1: { prim: true } },
      kodetoets: { lid1: { kode: KODE }, lid2: { kode: KODE }, lid3: { kode: KODE }, hk1: { kode: KODE } },
      events: { e1: { id: 'e1', title: 'Huisvergadering', date: '2026-02-01' } },
      kamers: {
        men: {
          m_jan: { name: 'Jan Botha', group: 'ou' }, m_piet: { name: 'Piet Nel', group: 'ou', uid: 'lid2' },
          m_lid1: { name: 'Lid Een', group: 'ou', uid: 'lid1' }, m_lid2: { name: 'Lid Twee', group: 'ou', uid: 'lid2' },
          m_klein: { name: 'Klein Kind', group: 'klein', uid: 'lid3' }
        },
        phases: { ou: true, klein: false }
      },
      medies: { lid1: { allergie: 'bye' } },
      qr: { e1: { code: 'AB12', prev: 'ZZ99' } }
    });
  });
});

const db = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).database();

test('enigiemand kan die kalender lees, maar net die HK kan events skryf', async () => {
  await assertSucceeds(db(null).ref('events').once('value'));
  await assertFails(db('lid1').ref('events/e2').set({ id: 'e2', title: 'X', date: '2026-03-01' }));
  await assertSucceeds(db('hk1').ref('events/e2').set({ id: 'e2', title: 'X', date: '2026-03-01' }));
});

test('aansluit werk net met die regte huiskode', async () => {
  await assertFails(db('nuut').ref('kodetoets/nuut').set({ kode: 'verkeerd' }));
  await assertSucceeds(db('nuut').ref('kodetoets/nuut').set({ kode: KODE }));
  await assertFails(db('nuut').ref('kodetoets/ander').set({ kode: KODE }));
});

test('niemand kan homself HK maak nie, en prim kan nie stelsel uitdeel nie', async () => {
  await assertFails(db('lid1').ref('roles/lid1').update({ hk: true }));
  await assertSucceeds(db('prim1').ref('roles/lid1').update({ hk: true }));
  await assertFails(db('prim1').ref('roles/lid1').update({ stelsel: true }));
});

const kies = (uid, bed) => db(uid).ref('kamers').update({ ['beds/' + bed]: { manId: 'm_' + uid, name: uid, at: 1, uid }, ['pick/' + uid]: bed });

test('twee manne kan nie dieselfde bed kry nie', async () => {
  await assertSucceeds(kies('lid1', '5_1'));
  await assertFails(kies('lid2', '5_1'));
});

test("'n man kan net een bed kies (tot hy dit los)", async () => {
  await assertSucceeds(kies('lid1', '5_1'));
  await assertFails(kies('lid1', '6_1'));
  await assertSucceeds(db('lid1').ref().update({ 'kamers/beds/5_1': null, 'kamers/pick/lid1': null }));
  await assertSucceeds(kies('lid1', '6_1'));
});

test("'n man kan nie 'n bed vir iemand anders kies nie, of voor sy fase oop is", async () => {
  await assertFails(db('lid1').ref('kamers').update({ 'beds/5_1': { manId: 'm_lid2', name: 'x', at: 1, uid: 'lid1' }, 'pick/lid1': '5_1' }));
  await assertFails(db('lid3').ref('kamers').update({ 'beds/5_1': { manId: 'm_klein', name: 'x', at: 1, uid: 'lid3' }, 'pick/lid3': '5_1' }));
});

test("'n man kan net sy eie bed leegmaak, nie aan iemand anders gee nie", async () => {
  await assertSucceeds(kies('lid1', '5_1'));
  await assertFails(db('lid1').ref('kamers/beds/5_1').set({ manId: 'm_lid2', name: 'x', at: 1, uid: 'lid2' }));
  await assertSucceeds(db('lid1').ref('kamers/beds/5_1').remove());
});

test("'n bed wat vir jou gehou word, kan jy vat", async () => {
  await assertSucceeds(db('lid1').ref('kamers/beds/7_1').set({ reservedFor: 'm_lid2', reservedName: 'Lid Twee', byId: 'm_lid1', uid: 'lid1' }));
  await assertFails(db('lid3').ref('kamers').update({ 'beds/7_1': { manId: 'm_klein', name: 'x', at: 1, uid: 'lid3' }, 'pick/lid3': '7_1' }));
  await assertSucceeds(db('lid2').ref('kamers').update({ 'beds/7_1': { manId: 'm_lid2', name: 'Lid Twee', at: 1, uid: 'lid2' }, 'pick/lid2': '7_1' }));
});

test('ruil werk net as die ander man dit gevra het', async () => {
  await assertSucceeds(kies('lid1', '5_1'));
  await assertSucceeds(kies('lid2', '6_1'));
  const ruil = { 'kamers/beds/5_1': { manId: 'm_lid2', name: 'Lid Twee', at: 2, uid: 'lid2' }, 'kamers/beds/6_1': { manId: 'm_lid1', name: 'Lid Een', at: 2, uid: 'lid1' }, 'kamers/swaps/s_m_lid1': null };
  await assertFails(db('lid2').ref().update(ruil));
  await assertSucceeds(db('lid1').ref('kamers/swaps/s_m_lid1').set({ fromId: 'm_lid1', toId: 'm_lid2', fromBed: '5_1', toBed: '6_1', fromUid: 'lid1', toUid: 'lid2', at: 1 }));
  await assertSucceeds(db('lid2').ref().update(ruil));
});

test('as die lys gesluit is, kan niemand kies nie', async () => {
  await env.withSecurityRulesDisabled(ctx => ctx.database().ref('kamers/lock').set(true));
  await assertFails(kies('lid1', '5_1'));
});

test('jou rekening koppel net een keer aan jou naam, en niemand kan dit oorvat nie', async () => {
  await assertSucceeds(db('lid1').ref('kamers/men/m_jan/uid').set('lid1'));
  await assertFails(db('lid1').ref('kamers/men/m_piet/uid').set('lid1'));
  await assertFails(db('niklid').ref('kamers/men/m_jan/uid').set('niklid'));
});

test('mediese inligting: net jyself, of die HK nadat die toegang gelog is', async () => {
  await assertSucceeds(db('lid1').ref('medies/lid1').once('value'));
  await assertFails(db('lid2').ref('medies/lid1').once('value'));
  await assertFails(db('hk1').ref('medies/lid1').once('value'));
  await assertSucceeds(db('hk1').ref('noodtoegang/hk1/lid1').set({ at: { '.sv': 'timestamp' }, wie: 'HK', vir: 'Jan' }));
  await assertSucceeds(db('hk1').ref('medies/lid1').once('value'));
});

test('opkoms met QR werk net met die huidige (of vorige) kode', async () => {
  await assertFails(db('lid1').ref('opkoms/e1/lid1').set({ name: 'Jan', at: 1, how: 'qr', c: 'XXXX' }));
  await assertSucceeds(db('lid1').ref('opkoms/e1/lid1').set({ name: 'Jan', at: 1, how: 'qr', c: 'AB12' }));
  await assertFails(db('lid1').ref('opkoms/e1/lid2').set({ name: 'Piet', at: 1, how: 'qr', c: 'AB12' }));
});

test('net die HK ken kentekens toe; jy sien net joune', async () => {
  await assertFails(db('lid1').ref('kentekens/lid1/trapdag-wenners').set({ at: 1, by: 'self' }));
  await assertSucceeds(db('hk1').ref('kentekens/lid1/trapdag-wenners').set({ at: 1, by: 'HK' }));
  await assertSucceeds(db('lid1').ref('kentekens/lid1').once('value'));
  await assertFails(db('lid2').ref('kentekens/lid1').once('value'));
});

test('Die Slurp: lede like en lewer kommentaar net as hulself; net die HK skrap ander se kommentaar', async () => {
  await assertFails(db('vreemd').ref('slurp').once('value'));
  await assertSucceeds(db('lid1').ref('slurp/likes/storie_lid1').set({ story: 'storie', uid: 'lid1', at: 1 }));
  await assertFails(db('lid1').ref('slurp/likes/storie_lid2').set({ story: 'storie', uid: 'lid2', at: 1 }));
  await assertSucceeds(db('lid1').ref('slurp/kommentaar/k1').set({ story: 'storie', uid: 'lid1', teks: 'Lekker', at: 1 }));
  await assertFails(db('lid2').ref('slurp/kommentaar/k2').set({ story: 'storie', uid: 'lid1', teks: 'Vals', at: 1 }));
  await assertSucceeds(db('lid2').ref('slurp/kommentaar/k1').update({ gerapporteer: true }));
  await assertFails(db('lid2').ref('slurp/kommentaar/k1').remove());
  await assertSucceeds(db('hk1').ref('slurp/kommentaar/k1').remove());
  await assertFails(db('lid2').ref('slurplees/lid1').once('value'));
});

test('nie-lede sien nie die ledelys nie', async () => {
  await assertFails(db('vreemd').ref('profiles').once('value'));
  await assertSucceeds(db('lid1').ref('profiles').once('value'));
});
