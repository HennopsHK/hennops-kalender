// Sif vir alles wat uit die databasis kom. 'n Lid kan enigiets in sy eie rekords skryf; hierdie velde en sleutels
// gaan reguit in die HTML in, so HTML-tekens daarin is altyd kwaad. Gewone teks (naam, titel, teks) gaan deur escapeHtml.
const KODEVELDE = new Set(['id', 'uid', 'status', 'st', 'tipe', 'type', 'cat', 'gang', 'jaar', 'yr', 'd', 'm', 'vd', 'vm', 'at', 'exp', 'date', 'tot', 'phone',
  'manId', 'byId', 'reservedFor', 'fromId', 'toId', 'fromBed', 'toBed', 'fromUid', 'toUid']);
const HTML = /[<>"]/;
export function skoon(v){
  if(v && typeof v === 'object') for(const k of Object.keys(v)){
    const x = v[k];
    if(HTML.test(k) || (KODEVELDE.has(k) && (typeof x === 'object' || HTML.test(x)))) delete v[k]; else skoon(x);
  }
  return v;
}
// Een plek vir get() en onValue(): elke .val() kom skoon terug.
export function siftData(DataSnapshot){
  const val = DataSnapshot.prototype.val;
  DataSnapshot.prototype.val = function(){ return skoon(val.call(this)); };
}
export function isFoto(s){ return typeof s === 'string' && /^data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+$/.test(s); }
