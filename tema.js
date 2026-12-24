// Voorkoms op hierdie foon: donker modus en groter letters (Ek → Voorkoms). Loop voor die bladsy teken, sodat niks flits nie.
// Gewone skrip, nie 'n module nie: die kalender en die kamerkies laai dit in die <head>.
window.hhVoorkoms = function(){
  var kry = function(k){ try{ return localStorage.getItem('hennops-' + k); }catch(e){ return null; } }, t = kry('tema');
  var donker = t === 'donker' || (t === 'foon' && matchMedia('(prefers-color-scheme:dark)').matches), d = document.documentElement;
  d.dataset.tema = donker ? 'donker' : 'lig';
  d.dataset.letters = kry('letters') === 'groot' ? 'groot' : 'gewoon';
  var m = document.querySelector('meta[name=theme-color]');
  if(m){ m.dataset.lig = m.dataset.lig || m.content; m.content = donker ? '#101A1C' : m.dataset.lig; }
};
window.hhVoorkoms();
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', window.hhVoorkoms);
