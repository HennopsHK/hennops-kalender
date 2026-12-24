// Kalenderlêers (.ics). Die app gebruik dit vir "Laai af", en tools/maak-ics.mjs maak elke uur die intekenskakels daarmee.

// Oriëntering is net vir die eerstejaars en die mense wat help (HK en Uitvoerende Komitees).
export function isOri(e){
  const p = Object.values((e && e.portfolios) || {}), a = (e && e.audience) || '';
  return a === 'eerstejaars' || p.includes('eerstejaars') || (!a && !p.includes('seniors') && p.includes('orientering'));
}

const pad = n => String(n).padStart(2, '0');
const teks = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const dag = (d, plus) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + (plus || 0)); return x.toISOString().slice(0, 10).replace(/-/g, ''); };
const utc = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
// Suid-Afrika is altyd UTC+2. Ons skryf UTC, want Google lees 'n tyd sonder sone verkeerd.
const sast = (d, t) => Date.parse(d + 'T' + t + ':00+02:00');

export function maakICS(events, naam, etikette){
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Huis Hennops//Kalender//AF', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + teks(naam), 'X-WR-TIMEZONE:Africa/Johannesburg', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  events.filter(e=>e && !e.isCancelled && /^\d{4}-\d{2}-\d{2}$/.test(e.date)).sort((a, b)=>(a.date + a.id).localeCompare(b.date + b.id)).forEach(e=>{
    const periode = e.isPeriod && e.endDate, tyd = !periode && /^\d{2}:\d{2}$/.test(e.time || '');
    // 'n Vaste stempel uit die event self: die lêer verander net as 'n event verander.
    L.push('BEGIN:VEVENT', 'UID:' + e.id + '@huishennops', 'DTSTAMP:' + utc(Math.max(+e.createdAt || 0, +e.movedAt || 0)));
    if(tyd){
      const b = sast(e.date, e.time); let t = e.endTime ? sast(e.date, e.endTime) : b + 36e5; if(t < b) t += 864e5;   // eindig ná middernag
      L.push('DTSTART:' + utc(b), 'DTEND:' + utc(t));
    } else L.push('DTSTART;VALUE=DATE:' + dag(e.date), 'DTEND;VALUE=DATE:' + dag(periode ? e.endDate : e.date, 1));
    L.push('SUMMARY:' + teks(e.title));
    if(e.location) L.push('LOCATION:' + teks(e.location));
    if(e.notes) L.push('DESCRIPTION:' + teks(e.notes));
    if(etikette) L.push('CATEGORIES:' + etikette(e).map(teks).join(','));
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Herinnering', 'TRIGGER:' + (tyd ? '-PT30M' : '-P1D'), 'END:VALARM', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(l=>l.replace(/(.{60})(?=.)/gu, '$1\r\n ')).join('\r\n') + '\r\n';   // lang reëls moet gevou wees
}
