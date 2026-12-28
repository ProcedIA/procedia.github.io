// Suivi des modifications d'une fiche de garde à vue, relu du coffre ou d'un autre appareil : seules les formes attendues
// sont gardées. À part de fusion.js, car registre.js s'en sert aussi. Le sens de ces données est expliqué dans fusion.js.
export const MAX_SUPPRIMEES = 500;
export const RE_ELEMENT = /^[chmop]:[\w-]{1,60}$/, RE_APPAREIL = /^[a-z0-9]{6,12}$/, RE_FICHE = /^[\w-]{1,60}$/, RE_TRACE = /^[a-z0-9]{6,12}\.\d{1,16}$/;
// « undefined » passerait pour un numéro : le type d'abord.
export const estAppareil = v => typeof v === "string" && RE_APPAREIL.test(v);
export const moment = m => Number.isSafeInteger(m) && m > 0;
export const estObjet = o => !!o && typeof o === "object" && !Array.isArray(o);

export function controlerSuivi(v) {
  if (!estObjet(v)) return null;
  const marque = x => Array.isArray(x) && moment(x[0]) && estAppareil(x[1]) && (x[2] === undefined || (typeof x[2] === "string" && x[2].length <= 16));
  const trier = (o, ok) => Object.fromEntries(Object.entries(estObjet(o) ? o : {}).filter(ok).slice(0, 2000));
  const s = { d: trier(v.d, ([k, x]) => RE_ELEMENT.test(k) && marque(x)), vu: trier(v.vu, ([k, m]) => estAppareil(k) && moment(m)),
    garde: Array.isArray(v.garde) ? v.garde.filter(x => typeof x === "string" && RE_TRACE.test(x)).slice(0, 50) : [] };
  return Object.keys(s.d).length || Object.keys(s.vu).length || s.garde.length ? s : null;
}
// Suppression : jamais le nom. s : trace unique ; refus : l'autre appareil l'a gardée, et l'on n'en veut pas ici.
export function controlerSupprimees(l) {
  const vus = new Set();
  return (Array.isArray(l) ? l : []).filter(x => estObjet(x) && typeof x.id === "string" && RE_FICHE.test(x.id) && RE_TRACE.test(x.s) && !vus.has(x.id) && vus.add(x.id)).slice(0, MAX_SUPPRIMEES)
    .map(x => ({ id: x.id, s: x.s, quand: typeof x.quand === "string" ? x.quand.slice(0, 40) : "", ...(x.refus === true ? { refus: true } : {}) }));
}
