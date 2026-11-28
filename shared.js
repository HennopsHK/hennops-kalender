// Kode wat die kalender (index.html) en die kamerkies (kamers.html) deel.
// Verander dit net hier, dan bly albei bladsye dieselfde.

// Die apiKey is nie 'n geheim nie: die Firebase-reëls (database.rules.json) is die slot.
export const firebaseConfig = {
  apiKey: "AIzaSyAnD6HlukBh10Vghx4Mr60u4XsIvEJD_SI",
  authDomain: "huis-hennops.firebaseapp.com",
  databaseURL: "https://huis-hennops-default-rtdb.firebaseio.com",
  projectId: "huis-hennops",
  storageBucket: "huis-hennops.firebasestorage.app",
  messagingSenderId: "1025223700383",
  appId: "1:1025223700383:web:1d87ba93e2555d5b6517aa"
};

// localStorage kan in sommige foon-blaaiers/voorskou-vensters 'n fout gooi — daarom altyd in try/catch.
export function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
export function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
export function lsDel(k){ try{ localStorage.removeItem(k); }catch(e){} }

// Wie tel as HK (mag events, kamers en ledes bestuur)? Hou dit gelyk met isHK() in database.rules.json.
export function isHK(role){
  const r = role || {};
  return !!(r.hk || r.prim || r.stelsel || r.onderprim || r.pa);
}

export function registerSW(){
  if('serviceWorker' in navigator){
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
}
