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

test('ander se profiel (selfoon, kamer, verjaardag) is net vir die HK', async () => {
  await assertFails(db('vreemd').ref('profiles').once('value'));
  await assertFails(db('lid1').ref('profiles').once('value'));
  await assertFails(db('lid1').ref('profiles/lid2').once('value'));
  await assertSucceeds(db('lid1').ref('profiles/lid1').once('value'));
  await assertSucceeds(db('hk1').ref('profiles').once('value'));
});

const PROFIEL = { naam: 'Jan', van: 'Botha', tel: '27821234567', studie: 'BCom', jaar: '1e jaar', sedert: 2027, vd: 3, vm: 4, wys: true, kamer: '', status: 'lid', bevestig: 2027, at: 1, consent: { at: 1, v: 1 } };
const nuweMan = uid => ({ ['profiles/' + uid]: PROFIEL, ['nood/' + uid]: { k1: { naam: 'Ma', verw: '', tel: '27821234567' } },
  ['medies/' + uid]: { allergie: '', toestande: '', medikasie: '', dokter: '', fonds: '', plan: '', fondsnr: '', at: 1 },
  ['verjaar/' + uid]: { id: uid, name: 'Jan Botha', d: 3, m: 4, type: 'lid', yr: '' } });

test('\'n vreemdeling sonder die huiskode kan niks stoor nie', async () => {
  await assertFails(db(null).ref('rsvp/e1/d1234567').set({ name: 'x', at: 1 }));
  await assertFails(db('vreemd').ref('rsvp/e1/vreemd').set({ name: 'x', at: 1 }));
  await assertFails(db('vreemd').ref().update(nuweMan('vreemd')));
  for (const p of ['rooster/vreemd/k1', 'modules/vreemd', 'mvnom/vreemd', 'ledegids/vreemd', 'slurplees/vreemd/s1', 'mygedagtes/vreemd/g1', 'instand/vreemd/i1'])
    await assertFails(db('vreemd').ref(p).set({ teks: 'x', status: 'oop' }));
  await assertSucceeds(db('vreemd').ref('kodetoets/vreemd').set({ kode: KODE }));
  await assertSucceeds(db('vreemd').ref().update(nuweMan('vreemd')));
});

test('wat die app vandag stoor, werk nog', async () => {
  const l = db('lid1'), h = db('hk1'), goed = async (d, p, v) => assertSucceeds(d.ref(p).set(v));
  await goed(l, 'rsvp/e1/lid1', { name: 'Jan Botha', at: 1 });
  await goed(l, 'pfoto/lid1', 'data:image/jpeg;base64,/9j/4AAQ+Sk==');
  await goed(l, 'albumfoto/a1/p1', { d: 'data:image/jpeg;base64,/9j/4AAQ+Sk==', by: 'Jan', uid: 'lid1', at: 1 });
  await goed(l, 'ledegids/lid1', { naam: 'Jan', van: 'Botha', at: 1, jaar: '1e jaar', gang: 'tetra', oor: 'Hallo', stok: 'braai' });
  await goed(l, 'modules/lid1', { p: 'BCom', y: '1', c: 'EFIRK150,EKON151', at: 1 });
  await assertSucceeds(l.ref('rooster/lid1').update({ k_a0: { klas: 1, pdf: 'semester 1 van 2027', kode: '', vak: 'Ekonomie', dag: 1, van: '08:00', tot: '09:00', plek: 'VTM 1' } }));
  await goed(l, 'rooster/lid1/r_a', { vak: 'Ekonomie', soort: 'Toets', datum: '2027-03-01', tyd: '', plek: '' });
  await goed(l, 'mvnom/lid1', { name: 'Piet', why: 'help', by: 'Jan', at: 1 });
  await goed(l, 'betrokke/lid1/b1', { titel: 'Sport', tipe: 'komitee', jaar: 2027, st: 'voorgestel', at: 1 });
  await assertSucceeds(h.ref('betrokke/lid1/b1').set({ titel: 'Sport', tipe: 'komitee', jaar: 2027, st: 'bevestig', by: 'HK', at: 1 }));
  await goed(l, 'instand/lid1/i1', { teks: 'Kraan lek', kamer: '27', naam: 'Jan', status: 'oop', at: 1 });
  await assertSucceeds(h.ref('instand/lid1/i1').update({ status: 'klaar' }));
  await assertSucceeds(l.ref().update({ 'gedagtes/g1': { soort: 'Idee', teks: 'Meer braai', status: 'ontvang', at: 1, uid: 'lid1', name: 'Jan' }, 'mygedagtes/lid1/g1': { soort: 'Idee', teks: 'Meer braai', status: 'ontvang', at: 1 } }));
  await assertSucceeds(h.ref().update({ 'gedagtes/g1/status': 'besig', 'mygedagtes/lid1/g1/status': 'besig' }));
  await goed(l, 'bord/b_1', { id: 'b_1', cat: 'koop', title: 'Fiets', text: 'Amper nuut', name: 'Jan', phone: '27821234567', at: 1, status: 'wag', exp: 0, uid: 'lid1' });
  await assertSucceeds(h.ref('bord/b_1').update({ status: 'oop', exp: 5 }));
  await goed(h, 'verjaar/vj_1_0', { id: 'vj_1_0', name: 'Oom Koos', d: 1, m: 2, type: 'alumnus', yr: 2024 });
  await goed(h, 'poot/lid1', { t: 'groot', at: 1 });
  await goed(l, 'slurplees/lid1/derby-karoo', { uid: 'lid1', story: 'derby-karoo', seksie: 'sport', at: 1 });
  await assertSucceeds(l.ref('profiles/lid1').set(PROFIEL));
  await assertSucceeds(l.ref().update({ 'profiles/lid1/bevestig': 2028, 'medies/lid1/at': 2 }));
  await assertSucceeds(l.ref().update({ 'profiles/lid1/status': 'alumnus', 'nood/lid1': null, 'medies/lid1': null }));
});

test('net die Prim besluit oor \'n aansoek', async () => {
  const wag = { type: 'oorslaap', date: '2027-02-01', gast: 'Piet', kamer: '', rede: '', status: 'wag', naam: 'Jan', at: 1 };
  await assertFails(db('lid1').ref('aansoeke/lid1/a_1').set({ ...wag, status: 'goedgekeur' }));
  await assertSucceeds(db('lid1').ref('aansoeke/lid1/a_1').set(wag));
  await assertFails(db('lid1').ref('aansoeke/lid1/a_1').update({ status: 'goedgekeur' }));
  await assertFails(db('lid1').ref('aansoeke/lid1').set({ a_1: { ...wag, status: 'goedgekeur' } }));
  await assertSucceeds(db('prim1').ref('aansoeke/lid1/a_1').set({ ...wag, status: 'goedgekeur', besluit: '', deur: 'Prim', bat: 2 }));
  await assertFails(db('lid1').ref('aansoeke/lid1/a_1/gast').set('Iemand anders'));
  await assertSucceeds(db('lid1').ref('aansoeke/lid1/a_1').remove());
});

test('kode kan nie in foto\'s, id\'s of status-velde versteek word nie', async () => {
  const kwaad = '"><img src=x onerror=alert(1)>', l = db('lid1');
  await assertFails(l.ref('pfoto/lid1').set('data:image/png;base64,' + kwaad));
  await assertFails(l.ref('pfoto/lid1').set('javascript:alert(1)'));
  await assertFails(l.ref('albumfoto/a1/p1').set({ d: 'data:image/png' + kwaad, uid: 'lid1', at: 1 }));
  await assertFails(l.ref('aansoeke/lid1/<b>').set({ type: 'kuier', date: '2027-02-01', gast: 'x', status: 'wag', at: 1 }));
  await assertFails(l.ref('aansoeke/lid1/a_1').set({ type: 'kuier', date: kwaad, gast: 'x', status: 'wag', at: 1 }));
  await assertFails(l.ref('betrokke/lid1/b1').set({ titel: 'x', tipe: 'rol', jaar: kwaad, st: 'voorgestel', at: 1 }));
  await assertFails(l.ref('bord/b1').set({ id: 'b1', cat: 'koop', title: 'x', text: 'x', phone: kwaad, status: 'wag', uid: 'lid1', at: 1 }));
  await assertFails(l.ref('poot/lid1').set({ t: 'ou', at: 1 }));
});

test('rekords het \'n grootste grootte', async () => {
  const groot = 'x'.repeat(5000), l = db('lid1');
  await assertFails(l.ref('profiles/lid1').set({ ...PROFIEL, studie: groot }));
  await assertFails(l.ref('rooster/lid1/k1').set({ vak: groot }));
  await assertFails(l.ref('modules/lid1').set({ c: groot }));
  await assertFails(l.ref('rsvp/e1/lid1').set({ name: 'Jan', at: 1, ekstra: groot }));
  await assertFails(l.ref('rsvp/bestaan-nie/lid1').set({ name: 'Jan', at: 1 }));
  await assertFails(l.ref('mvnom/lid1').set({ name: { diep: groot } }));
});

const VAN_MY = ['profiles', 'nood', 'medies', 'verjaar', 'kodetoets', 'instand', 'ledegids', 'betrokke', 'poot', 'pfoto', 'modules', 'mvnom', 'aansoeke', 'mygedagtes', 'rooster'];
const vee = (uid, ...x) => Object.fromEntries([...VAN_MY, ...x].map(k => [k + '/' + uid, null]));

test('\'n man kan sy eie rekening uitvee, maar nie iemand anders s\'n nie', async () => {
  await assertFails(db('lid2').ref().update(vee('lid1')));
  await assertFails(db('hk1').ref().update(vee('lid1')));
  await assertSucceeds(db('lid1').ref().update({ ...vee('lid1'), 'opkoms/e1/lid1': null, 'rsvp/e1/lid1': null }));
});

test('as die Prim iemand verwyder, is sy toegang weg', async () => {
  await assertSucceeds(db('hk1').ref('rsvp').once('value'));
  await assertSucceeds(db('prim1').ref().update(vee('hk1', 'roles')));
  await assertFails(db('hk1').ref('rsvp').once('value'));
  await assertFails(db('hk1').ref('profiles').once('value'));
  await assertFails(db('prim1').ref('kodetoets/lid1').set({ kode: 'iets anders' }));
});
