import test from 'node:test';
import assert from 'node:assert/strict';
import { isOri, maakICS } from '../ics.js';

test('oriëntering is net vir eerstejaars, HK en UK', () => {
  assert.equal(isOri({ audience: 'eerstejaars' }), true);
  assert.equal(isOri({ audience: '', portfolios: ['orientering'] }), true);
  assert.equal(isOri({ audience: 'seniors', portfolios: ['orientering'] }), false);
  assert.equal(isOri({ audience: '', portfolios: { 0: 'sport' } }), false);
  assert.equal(isOri({}), false);
});

test('tye gaan in UTC, periodes en middernag klop, gekanselleerde events val uit', () => {
  const ics = maakICS([
    { id: 'a', date: '2027-01-24', time: '18:00', endTime: '20:00', title: 'Kapeldiens, aand; een', location: 'Gerhardstraat', createdAt: 0 },
    { id: 'b', date: '2027-02-28', endDate: '2027-02-28', isPeriod: true, title: 'Naweek' },
    { id: 'c', date: '2027-03-01', time: '22:00', endTime: '01:00', title: 'Laat' },
    { id: 'd', date: '2027-03-02', title: 'Weg', isCancelled: true },
  ], 'Huis Hennops');
  const plat = ics.replace(/\r\n /g, '');
  ['DTSTART:20270124T160000Z', 'DTEND:20270124T180000Z', 'SUMMARY:Kapeldiens\\, aand\\; een', 'DTSTART;VALUE=DATE:20270228', 'DTEND;VALUE=DATE:20270301', 'DTSTART:20270301T200000Z', 'DTEND:20270301T230000Z'].forEach(x => assert.ok(plat.includes(x), x));
  assert.equal(plat.match(/BEGIN:VEVENT/g).length, 3);
  assert.equal(ics, maakICS([{ id: 'a', date: '2027-01-24', time: '18:00', endTime: '20:00', title: 'Kapeldiens, aand; een', location: 'Gerhardstraat', createdAt: 0 }, { id: 'c', date: '2027-03-01', time: '22:00', endTime: '01:00', title: 'Laat' }, { id: 'b', date: '2027-02-28', endDate: '2027-02-28', isPeriod: true, title: 'Naweek' }], 'Huis Hennops'), 'selfde events gee presies dieselfde lêer');
});
