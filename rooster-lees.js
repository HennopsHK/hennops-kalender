// Lees Akademia se rooster-PDF's: klasroosters (een per kursus) en assesseringsroosters (HA's).
// Net die HK laai hierdie lêer, wanneer hulle 'n nuwe PDF oplaai. leesRooster(pdfjs, bytes) gee gewone data terug.
const MAANDE = ['januarie','februarie','maart','april','mei','junie','julie','augustus','september','oktober','november','desember'];
const DAE = ['maandag','dinsdag','woensdag','donderdag','vrydag','saterdag'];
const KODE = /\b[A-Z]{5}\d{3}\b/;

const kaal = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Akademia skryf dieselfde kursus se naam effens anders op elke rooster; bring albei na een vorm.
export function kursusSleutel(naam){
  const s = kaal(naam).replace(/[^a-z:]/g, '').replace(/:.*/, '').replace(/^nagraadsediplomain|^ngdin|^ngd/, 'ngd').replace(/^hoersertifikaatin|^hsin|^hs/, 'hs').replace(/hons/, 'hon');
  if(/legum|^llb/.test(s)) return 'llb';
  if(/^nagraadseonderwyssertifikaat|^ngos/.test(s)) return 'ngos';
  if(/skoo?lleierskap|skooleierskap/.test(s)) return 'ngdskoolleierskap';
  return s;
}

const binne = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
const opp = r => (r.x1 - r.x0) * (r.y1 - r.y0);
const kleinste = (rs, x, y) => rs.filter(r=>binne(r, x, y)).sort((a, b)=>opp(a) - opp(b))[0];
const naaste = (lys, fn) => lys.reduce((a, b)=>!a || fn(b) < fn(a) ? b : a, null);

// Een bladsy as stukkies teks (met middelpunt) en gevulde blokke. y loop van bo na onder.
async function leesBladsy(pdfjs, blad){
  const O = pdfjs.OPS, H = blad.getViewport({ scale: 1 }).height;
  const teks = (await blad.getTextContent()).items.filter(i=>i.str && i.str.trim()).map(i=>{ const g = Math.abs(i.transform[3]) || Math.abs(i.transform[0]); return { s: i.str.trim(), x: i.transform[4] + i.width / 2, x0: i.transform[4], y: H - i.transform[5] - g * .35, g }; });
  const ops = await blad.getOperatorList(), blokke = [];
  let m = [1,0,0,1,0,0]; const stapel = [], pt = (x, y)=>[m[0]*x + m[2]*y + m[4], H - (m[1]*x + m[3]*y + m[5])];
  let pad = [];
  ops.fnArray.forEach((f, n)=>{
    const a = ops.argsArray[n];
    if(f === O.save) stapel.push(m);
    else if(f === O.restore) m = stapel.pop() || m;
    else if(f === O.transform) m = [m[0]*a[0] + m[2]*a[1], m[1]*a[0] + m[3]*a[1], m[0]*a[2] + m[2]*a[3], m[1]*a[2] + m[3]*a[3], m[0]*a[4] + m[2]*a[5] + m[4], m[1]*a[4] + m[3]*a[5] + m[5]];
    else if(f === O.constructPath){
      pad = []; let k = 0, nou = null; const c = a[1], by = (x, y)=>nou && nou.push(pt(x, y));
      a[0].forEach(o=>{
        if(o === O.moveTo){ pad.push(nou = []); by(c[k], c[k+1]); k += 2; }
        else if(o === O.lineTo){ by(c[k], c[k+1]); k += 2; }
        else if(o === O.rectangle){ pad.push(nou = []); by(c[k], c[k+1]); by(c[k] + c[k+2], c[k+1] + c[k+3]); k += 4; }
        else if(o === O.curveTo){ k += 6; } else if(o === O.curveTo2 || o === O.curveTo3){ k += 4; }
      });
    }
    else if(f === O.fill || f === O.eoFill){
      pad.forEach(p=>{ const xs = p.map(q=>q[0]), ys = p.map(q=>q[1]), r = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; if(r.x1 - r.x0 > 8 && r.y1 - r.y0 > 4) blokke.push(r); });
      pad = [];
    }
    else if(f === O.endPath) pad = [];
  });
  return { teks, blokke };
}

function leesKlasse({ teks, blokke }){
  const dae = DAE.map((d, i)=>{ const t = teks.find(x=>kaal(x.s) === d); return t && { d: i + 1, ...kleinste(blokke, t.x, t.y) }; }).filter(x=>x && x.x1);
  const ure = teks.map(t=>{ const u = t.s.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/), r = u && kleinste(blokke, t.x, t.y); return r && { v: u[1].padStart(2, '0') + ':' + u[2], t: u[3].padStart(2, '0') + ':' + u[4], y0: r.y0, y1: r.y1 }; }).filter(Boolean);
  if(!dae.length || !ure.length) throw new Error('Kon nie die dae en tye op die klasrooster kry nie.');
  const gesien = new Set(), uit = [];
  teks.filter(t=>KODE.test(t.s) || /^grootboeke/i.test(t.s)).forEach(t=>{
    const r = kleinste(blokke, t.x, t.y), dag = dae.find(d=>binne({ ...d, y0: -1e9, y1: 1e9 }, t.x, 0));
    if(!r || !dag || gesien.has(r)) return; gesien.add(r);
    const reels = []; teks.filter(q=>binne(r, q.x, q.y)).sort((a, b)=>a.y - b.y || a.x - b.x).forEach(q=>{ const l = reels[reels.length - 1]; if(l && Math.abs(l.y - q.y) < 2) l.s += ' ' + q.s; else reels.push({ y: q.y, s: q.s }); });
    const lok = reels.find(l=>/\(\d+\)$/.test(l.s)), kode = (t.s.match(KODE) || [''])[0];
    const groepe = [...reels.filter(l=>l !== lok).map(l=>l.s).join(' ').replace(KODE, '').matchAll(/\b([A-Z]{2,4}) (\d(?:\.\d)?)\b/g)].map(g=>g[1] + ' ' + g[2]);
    uit.push({ k: kode, ...(kode ? {} : { n: t.s.replace(/\*$/, '') }), d: dag.d, v: naaste(ure, u=>Math.abs(u.y0 - r.y0)).v, t: naaste(ure, u=>Math.abs(u.y1 - r.y1)).t, p: lok ? lok.s.replace(/\s*\(\d+\)$/, '') : '', g: groepe.join(', ') });
  });
  return uit.sort((a, b)=>a.d - b.d || a.v.localeCompare(b.v));
}

function leesAssess({ teks, blokke }, jaar){
  const mod = teks.filter(t=>t.s === 'Module').sort((a, b)=>a.x - b.x), kop = Math.min(...mod.map(m=>m.y));
  const datums = teks.map(t=>{ const d = kaal(t.s).match(/^(\d{1,2}) ([a-z]+)/), mi = d ? MAANDE.indexOf(d[2]) : -1; return mi >= 0 && t.y < kop && kop - t.y < 40 ? { x: t.x, d: jaar + '-' + String(mi + 1).padStart(2, '0') + '-' + d[1].padStart(2, '0') } : null; }).filter(Boolean).sort((a, b)=>a.x - b.x);
  if(!mod.length || mod.length !== datums.length) throw new Error('Kon nie die datums bo-aan die assesseringsrooster kry nie.');
  const links = mod[0].x - 30, stap = (i)=>i < mod.length - 1 ? mod[i + 1].x0 - 12 : 1e9;
  // Kursusname staan links; die rye is om die beurt grys en wit, so die grys blokke gee elke kursus se grense.
  const eerste = Math.min(...blokke.filter(r=>r.y0 > kop - 8).map(r=>r.x0));
  const grys = blokke.filter(r=>r.y0 > kop + 4 && r.x0 < eerste + 6).sort((a, b)=>a.y0 - b.y0).reduce((u, r)=>{ const l = u[u.length - 1]; if(l && r.y0 < l.y1 - 1) l.y1 = Math.max(l.y1, r.y1); else u.push({ y0: r.y0, y1: r.y1 }); return u; }, []);
  const etiket = teks.filter(t=>t.x0 < links && t.x < links && t.y > kop + 3 && !/^redigeer/i.test(t.s)).sort((a, b)=>a.y - b.y);
  const band = y => { const g = grys.find(r=>y >= r.y0 && y <= r.y1); if(g) return g; const bo = grys.filter(r=>r.y1 <= y).pop(), on = grys.find(r=>r.y0 >= y); return { y0: bo ? bo.y1 : kop + 3, y1: on ? on.y0 : 1e9 }; };
  const inBand = y => { const b = band(y); return etiket.filter(t=>t.y >= b.y0 && t.y <= b.y1); };
  // 'n Kursus se gryse sel is soms in twee geverf: dan staan die naam in die naaste deel.
  const naam = y => { let e = inBand(y); if(!e.length && etiket.length) e = inBand(naaste(etiket, t=>Math.abs(t.y - y)).y); return e.map(t=>t.s).join(' ').replace(/- (?=[a-z]+onderwys)/g, '-'); };
  const uit = new Map();
  teks.filter(t=>t.y > kop + 3).forEach(t=>{
    const kodes = t.s.match(new RegExp(KODE.source, 'g')); if(!kodes) return;
    let i = mod.length - 1; while(i > 0 && t.x0 < mod[i].x0 - 12) i--;
    const kol = teks.filter(q=>q !== t && q.x > t.x && q.x < stap(i) && Math.abs(q.y - t.y) < 60);
    const tyd = naaste(kol.filter(q=>/^\d{2}:\d{2}/.test(q.s)), q=>Math.abs(q.y - t.y)); if(!tyd) return;
    const begin = kol.find(q=>/^\d{2}:\d{2}\s*-$/.test(q.s) && q.y < tyd.y && tyd.y - q.y < tyd.g * 2.5) || tyd;   // "08:00-" bo "12:00": die eerste een is die begintyd
    const plek = kol.filter(q=>q.x < tyd.x0 && /[a-z]|VTM|VM/i.test(q.s) && !/^[EH]$/.test(q.s) && !KODE.test(q.s) && Math.abs(q.y - tyd.y) < tyd.g * 1.3).sort((a, b)=>a.y - b.y).map(q=>q.s).join('').replace(/^VM$/, 'VTM');
    const eh = (t.s.match(/\b([EH])$/) || (kol.concat(teks).find(q=>/^[EH]$/.test(q.s) && Math.abs(q.x - t.x) < 25 && Math.abs(q.y - t.y) < 8) || { s: '' }).s.match(/([EH])/) || [])[1] || '';
    const r = kursusSleutel(naam(t.y));
    kodes.forEach(k=>{ const e = { k, d: datums[i].d, v: begin.s.slice(0, 5), p: plek, h: eh, r }; uit.set([k, e.d, e.v, plek, r].join('|'), e); });
  });
  return [...uit.values()];
}

export async function leesRooster(pdfjs, bytes){
  const dok = await pdfjs.getDocument({ data: bytes, verbosity: 0 }).promise, blaaie = [];
  for(let i = 1; i <= dok.numPages; i++) blaaie.push(await leesBladsy(pdfjs, await dok.getPage(i)));
  const alles = blaaie.map(b=>b.teks.map(t=>t.s).join(' ')).join(' '), hersien = ((alles.match(/(?:Geredigeer|Redigeer):?\s*([\d/]{8,10})/i) || [])[1] || '').replace(/^(\d{2})\/?(\d{2})\/?(\d{4})$/, '$3-$2-$1');
  if(/assessering\s*rooster/i.test(alles)){
    const jaar = (alles.match(/ROOSTER (\d{4})/i) || [])[1], ha = (alles.match(/HOOFASSESSERING (\d)/i) || [])[1], sem = (alles.match(/SEMESTER (\d)/i) || [])[1] || '';
    if(!jaar || !ha) throw new Error('Kon nie die jaar of die HA-nommer op die PDF kry nie.');
    const items = blaaie.flatMap(b=>leesAssess(b, jaar));
    if(!items.length) throw new Error('Geen assesserings in die PDF gekry nie.');
    return { soort: 'ass', id: 'ha' + ha + 's' + sem, naam: 'Hoofassessering ' + ha, jaar: +jaar, sem: +sem || 0, hersien, items };
  }
  const s = alles.match(/Semester (\d) (\d{4})/i), titel = blaaie[0].teks.filter(t=>/^(BCom|BA|BSc|BSocSci|BEd|LL|Bacc|Nagraadse|Ho[eë]r|HS|NG)/.test(t.s) && !KODE.test(t.s)).sort((a, b)=>b.g - a.g || a.y - b.y)[0];
  if(!s || !titel) throw new Error('Dit lyk nie soos Akademia se klasrooster of assesseringsrooster nie.');
  const items = blaaie.flatMap(leesKlasse);
  if(!items.length) throw new Error('Geen klasse in die PDF gekry nie.');
  return { soort: 'klas', id: kursusSleutel(titel.s), naam: titel.s, jaar: +s[2], sem: +s[1], hersien, items };
}

// Watter klasse is 'n man s'n? Sy vakke, en waar 'n jaargroep verdeel is (OB 1.1 / OB 1.2) net sy groep.
// vrae: die jaargroepe waar hy nog moet kies (of kan verander). Solank hy nie gekies het nie, wys al die groepe met hul naam by.
export function kiesKlasse(items, kodes, jaar, gekies){
  const lys = x => (x.g || '').split(', ').filter(Boolean), vlak = g => g.split('.')[0], tel = {};
  items.forEach(x=>new Set(lys(x).map(g=>g.split(' ')[0])).forEach(p=>{ tel[p] = (tel[p] || 0) + 1; }));
  const eie = Object.keys(tel).sort((a, b)=>tel[b] - tel[a])[0];   // die kursus se eie afkorting staan by byna elke klas
  const groepe = {}; items.forEach(x=>lys(x).filter(g=>g.startsWith(eie + ' ') && g.includes('.')).forEach(g=>{ (groepe[vlak(g)] = groepe[vlak(g)] || new Set()).add(g); }));
  const verdeel = v => groepe[v] && groepe[v].size > 1, keuse = v => gekies.find(g=>vlak(g) === v);
  const myne = items.map(x=>({ x, g: lys(x).filter(g=>g.startsWith(eie + ' ') && (x.k || vlak(g) === eie + ' ' + jaar)) })).filter(({ x, g })=>x.k ? kodes.has(x.k) : g.length);
  const net = (g, v) => { const n = g.filter(q=>vlak(q) === v).length; return n > 0 && n < groepe[v].size; };   // is die klas net vir 'n deel van die jaargroep?
  const vlakke = [...new Set(myne.flatMap(({ g })=>g.map(vlak)))].filter(v=>verdeel(v) && myne.some(({ g })=>net(g, v))).sort();
  return {
    vrae: vlakke.map(v=>({ vlak: v, groepe: [...groepe[v]].sort(), gekies: keuse(v) || '' })),
    items: myne.filter(({ g })=>!g.length || g.some(q=>!verdeel(vlak(q)) || !keuse(vlak(q)) || keuse(vlak(q)) === q)).map(({ x, g })=>({ ...x, groep: vlakke.some(v=>net(g, v) && !keuse(v)) ? g.join(' / ') : '' })),
  };
}
