// Toets die roosterleser met 'n nagemaakte PDF-bladsy. Die regte PDF's bly uit die repo, want dosente se name is daarop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kursusSleutel, kiesKlasse, leesRooster } from '../rooster-lees.js';

test('kursusname op die rooster en in die app kry dieselfde sleutel', () => {
  const gelyk = [
    ['HS Rekeningkunde', 'Hoër Sertifikaat in Rekeningkunde'], ['LLB', 'Baccalaureus Legum (LLB)'], ['NGOS', 'Nagraadse Onderwyssertifikaat (SF en VOO)'],
    ['BComHon (Ondernemingsbestuur)', 'BComHons (Ondernemingsbestuur)'], ['NGD Belasting', 'Nagraadse Diploma in Belasting'],
    ['BCom (Finansiële- en Bestuursrekeningkunde)', 'BCom (Finansiële en Bestuursrekeningkunde)'],
  ];
  gelyk.forEach(([a, b]) => assert.equal(kursusSleutel(a), kursusSleutel(b)));
  assert.notEqual(kursusSleutel('BCom (Ekonomie)'), kursusSleutel('BCom (Ekonomie en Regte)'));
});

test('elke man sien net sy vakke en sy groep', () => {
  const items = [
    { k: 'AAAAA100', d: 1, v: '08:00', t: '09:00', p: 'X', g: 'OB 1.1, REK 1' }, { k: 'AAAAA100', d: 2, v: '08:00', t: '09:00', p: 'X', g: 'LLB 1, OB 1.2' },
    { k: 'BBBBB100', d: 3, v: '08:00', t: '09:00', p: 'X', g: 'OB 1.1, OB 1.2' }, { k: 'CCCCC300', d: 4, v: '08:00', t: '09:00', p: 'X', g: 'OB 3' },
    { k: '', n: 'Fontie-welstand', d: 5, v: '08:00', t: '10:00', p: '', g: 'OB 1.1, OB 1.2' },
  ];
  const eerste = new Set(['AAAAA100', 'BBBBB100']), dae = r => r.items.map(x => x.d);
  const geen = kiesKlasse(items, eerste, '1', []);
  assert.deepEqual(dae(geen), [1, 2, 3, 5]);
  assert.deepEqual(geen.vrae, [{ vlak: 'OB 1', groepe: ['OB 1.1', 'OB 1.2'], gekies: '' }]);
  assert.deepEqual(geen.items.map(x => x.groep), ['OB 1.1', 'OB 1.2', '', '']);
  assert.deepEqual(dae(kiesKlasse(items, eerste, '1', ['OB 1.2'])), [2, 3, 5]);
  const derde = kiesKlasse(items, new Set(['CCCCC300']), '3', []);
  assert.deepEqual(dae(derde), [4]); assert.deepEqual(derde.vrae, []);
});

test('lees dag, tyd, lokaal en groep van \'n klasrooster', async () => {
  const OPS = { save: 1, restore: 2, transform: 3, constructPath: 4, fill: 5, eoFill: 6, endPath: 7, moveTo: 13, lineTo: 14, curveTo: 15, curveTo2: 16, curveTo3: 17, closePath: 18, rectangle: 19 };
  const blok = [[0, 700, 60, 20], [60, 700, 100, 20], [160, 700, 100, 20], [0, 660, 60, 40], [0, 620, 60, 40], [160, 620, 100, 80]];   // Tyd | Maandag | Dinsdag, twee ure, een blok van twee ure
  const teks = [['BCom (Ondernemingsbestuur)', 80, 750], ['Maandag', 70, 708], ['Dinsdag', 170, 708], ['08:00-09:00', 5, 680], ['09:00-10:00', 5, 640], ['EPRBS372', 170, 680], ['Me. Iemand', 170, 668], ['OB 3', 170, 656], ['GH117 C (100)', 170, 644], ['Semester 1 2027', 80, 600], ['Geredigeer: 31012027', 5, 590]];
  const blad = {
    getViewport: () => ({ height: 842 }),
    getTextContent: async () => ({ items: teks.map(([str, x, y]) => ({ str, width: 30, transform: [6, 0, 0, 6, x, y] })) }),
    getOperatorList: async () => ({ fnArray: blok.flatMap(() => [OPS.constructPath, OPS.fill]), argsArray: blok.flatMap(b => [[[OPS.rectangle], b], null]) }),
  };
  const r = await leesRooster({ OPS, getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => blad }) }) }, new Uint8Array());
  assert.deepEqual(r, { soort: 'klas', id: 'bcomondernemingsbestuur', naam: 'BCom (Ondernemingsbestuur)', jaar: 2027, sem: 1, hersien: '2027-01-31', items: [{ k: 'EPRBS372', d: 2, v: '08:00', t: '10:00', p: 'GH117 C', g: 'OB 3' }] });
});
