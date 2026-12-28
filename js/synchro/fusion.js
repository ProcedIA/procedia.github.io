// Fusion sans perte de fiches saisies sur plusieurs appareils : gardes à vue, caméras. Aucun accès à la page, au stockage
// ni au réseau. Une fiche est faite d'éléments (un champ, une photo, une ligne…). Chaque élément modifié porte une marque
// [moment, appareil, empreinte de la première valeur remplacée], et la fiche retient le dernier moment vu de chaque appareil
// (« vu »). Un moment ne se compare qu'à ceux du même appareil : une horloge décalée ne fausse rien.
// suivi : { d: { [élément]: marque }, vu: { [appareil]: moment }, garde: [suppressions refusées] }.
import { estAppareil, RE_FICHE, MAX_SUPPRIMEES, moment, estObjet, controlerSupprimees } from "./suivi.js";

const a = (o, k) => Object.hasOwn(o, k);
export const nouvelAppareil = () => [...crypto.getRandomValues(new Uint8Array(10))].map(o => "abcdefghijklmnopqrstuvwxyz0123456789"[o % 36]).join("");
const suiviDe = f => f.suivi || { d: {}, vu: {}, garde: [] };
const avecSuivi = f => (f.suivi ||= { d: {}, vu: {}, garde: [] });
export function empreinte(t) {
  let x = 0xdeadbeef, y = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); x = Math.imul(x ^ c, 2654435761); y = Math.imul(y ^ c, 1597334677); }
  x = Math.imul(x ^ (x >>> 16), 2246822507) ^ Math.imul(y ^ (y >>> 13), 3266489909); y = Math.imul(y ^ (y >>> 16), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909);
  return (4294967296 * (2097151 & y) + (x >>> 0)).toString(36);
}
// Moments d'un appareil : toujours croissants, même si l'horloge recule. h.dernier est gardé avec les fiches.
export const battre = h => (h.dernier = Math.max(Date.now(), (h.dernier || 0) + 1));
export const trace = h => `${h.id}.${battre(h)}`;
export const POIDS_PAR_FICHIER = 12 * 1024 * 1024;
const MAX_LUES = 200;   // par message, quelle que soit la sorte

const connait = (s, d) => (s.vu[d[1]] || 0) >= d[0];
const plusRecente = (x, y) => (x[0] !== y[0] ? x[0] > y[0] : x[1] > y[1]);
// « ici », « venu » ou « conflit » pour deux valeurs différentes.
function departager(vi, vv, di, dv, si, sv) {
  if (di && dv) { const i = connait(si, dv), v = connait(sv, di); return i && !v ? "ici" : v && !i ? "venu" : "conflit"; }
  // Un seul côté porte une marque : l'autre a la valeur d'origine, ou vient d'un appareil qui ne marque rien.
  if (di) return !vv || di[2] === empreinte(vv) ? "ici" : "conflit";
  if (dv) return !vi || dv[2] === empreinte(vi) ? "venu" : "conflit";
  return !vi ? "venu" : !vv ? "ici" : "conflit";
}
const deuxTextes = (x, y) => (x.includes(y) ? x : y.includes(x) ? y : `${x}\n${y}`);

// Une sorte de fiche ne dit ici que ce qu'elle a de propre :
//   nature, liste : nature du message et nom de sa liste ; mots : { un, des } ; max : fiches gardées ; parFichier : par message
//   controler(brut) : fiche contrôlée, suivi compris, ou null ; lisible(brut, fiche) : faux si cette version n'en comprend pas tout
//   valeurs(f) : Map { [élément]: texte }, un vide n'y figure pas ; recopier(vers, de, élément) ; montrer(f, élément) : { texte } ou
//   { photo } ; titre(élément) ; longs : { [élément]: taille } des textes qu'on peut garder tous les deux, poser(f, élément, texte)
//   nomDe(f) ; et, s'il y a lieu : trancher(élément, ici, venue, r) : règle propre, qui revoit « ici », « venu » ou « conflit » ;
//   finir(f, ici, venue, retirer) : après une fusion sans question.
//   lues : versions de message lues ici (par défaut, la sienne). Lire une version plus ancienne est sans perte si elle ne sait pas
//   marquer ce qui a été ajouté depuis : un élément absent et sans marque ne l'emporte jamais.
// Une donnée ajoutée plus tard à une sorte de fiche est inconnue d'un appareil resté à l'ancienne version, qui la viderait en
// renvoyant la fiche : passer alors sa « version » à 2, il demandera sa mise à jour au lieu de fusionner.
export function creerFusion(genre) {
  const { valeurs, recopier, montrer, longs = {}, version = 1, lues = [version] } = genre;
  function marquer(f, k, ancienne, h) {
    const s = avecSuivi(f), o = s.d[k]?.[2] ?? (s.d[k] || !ancienne ? undefined : empreinte(ancienne)), m = battre(h);
    s.d[k] = o === undefined ? [m, h.id] : [m, h.id, o]; s.vu[h.id] = m;
  }
  // Marque ce qui a changé depuis « avant » (valeurs au dernier enregistrement). Rend les valeurs d'aujourd'hui.
  function marquerChangements(f, avant, h) {
    const apres = valeurs(f);
    if (avant) for (const k of new Set([...avant.keys(), ...apres.keys()])) if (avant.get(k) !== apres.get(k)) marquer(f, k, avant.get(k), h);
    return apres;
  }
  // Empreinte d'une fiche entière, suivi compris : pareille des deux côtés, il n'y a rien à échanger.
  function empreinteFiche(f) {
    const s = suiviDe(f), tri = o => Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1));
    return empreinte(JSON.stringify([tri(Object.fromEntries(valeurs(f))), tri(s.vu), [...s.garde].sort()]));
  }

  // Fusionne « venue » dans « ici » (inchangées toutes deux). choix : { [question]: « ici » | « venu » | « deux » }.
  // Rend { fiche, questions, change } ; tant qu'il reste des questions, la fiche rendue ne doit pas être gardée.
  function fusionnerFiche(ici, venue, choix = {}, h) {
    const f = structuredClone(ici), si = suiviDe(ici), sv = suiviDe(venue), vi = valeurs(ici), vv = valeurs(venue), questions = [], tranches = [];
    const s = f.suivi = { d: { ...si.d }, vu: { ...si.vu }, garde: [...new Set([...si.garde, ...sv.garde])] };
    for (const [d, m] of Object.entries(sv.vu)) s.vu[d] = Math.max(s.vu[d] || 0, m);
    for (const k of new Set([...vi.keys(), ...vv.keys(), ...Object.keys(si.d), ...Object.keys(sv.d)])) {
      const x = vi.get(k) || "", y = vv.get(k) || "", di = si.d[k], dv = sv.d[k];
      let r = x === y ? (!dv ? "ici" : !di ? "venu" : di[0] === dv[0] && di[1] === dv[1] ? "ici" : departager(x, y, di, dv, si, sv)) : di && dv && di[0] === dv[0] && di[1] === dv[1] ? "conflit" : departager(x, y, di, dv, si, sv);
      if (x === y && r === "conflit") r = plusRecente(di, dv) ? "ici" : "venu";
      if (x !== y && genre.trancher) r = genre.trancher(k, x, y, r);
      if (r === "conflit") {
        const q = `${ici.id}|${k}`, c = choix[q], deux = a(longs, k) && x && y && deuxTextes(x, y).length <= longs[k];
        if (c === "ici" || c === "venu" || (c === "deux" && deux)) {
          if (c === "venu") recopier(f, venue, k);
          if (c === "deux") genre.poser(f, k, deuxTextes(x, y));
          tranches.push([k, di?.[2] ?? dv?.[2]]);
        } else questions.push({ cle: q, genre: "conflit", titre: genre.titre(k), ici: montrer(ici, k), venu: montrer(venue, k), deux: !!deux });
        continue;
      }
      const gagne = r === "ici" ? di : dv, perd = r === "ici" ? dv : di;
      if (r === "venu" && x !== y) recopier(f, venue, k);
      if (gagne) s.d[k] = gagne[2] === undefined && perd?.[2] !== undefined ? [gagne[0], gagne[1], perd[2]] : gagne;
    }
    // Un choix est une modification faite ici, en connaissance des deux valeurs : il vaudra partout.
    for (const [k, o] of tranches) { const m = battre(h); s.d[k] = o === undefined ? [m, h.id] : [m, h.id, o]; s.vu[h.id] = m; }
    if (!questions.length) genre.finir?.(f, ici, venue, (k, ancienne) => marquer(f, k, ancienne, h));
    if (!Object.keys(s.d).length && !Object.keys(s.vu).length && !s.garde.length) delete f.suivi;
    return { fiche: f, questions, change: empreinteFiche(f) !== empreinteFiche(ici) };
  }

  // etat : { fiches, supprimees } d'ici ; recu : { fiches, supprimees } de l'autre appareil. Rien n'est modifié sur place.
  // Rend { fiches, supprimees, questions, bilan } ; tant qu'il reste des questions, rien ne doit être gardé.
  function fusionner(etat, recu, choix, h) {
    let fiches = [...etat.fiches], supprimees = etat.supprimees.map(x => ({ ...x }));
    const questions = [], bilan = { nouvelles: 0, modifiees: 0, supprimees: 0, gardees: 0, ignorees: 0 };
    for (const venue of recu.fiches) {
      const morte = supprimees.find(x => x.id === venue.id), i = fiches.findIndex(x => x.id === venue.id);
      if (morte) {
        // Supprimée ici : elle ne revient pas. Si l'autre appareil a choisi de la garder, on demande une fois.
        if (morte.refus || !suiviDe(venue).garde.includes(morte.s)) { bilan.ignorees++; continue; }
        const q = `${venue.id}|garde`, c = choix[q];
        if (c === "venu") { supprimees = supprimees.filter(x => x !== morte); fiches = [structuredClone(venue), ...fiches]; bilan.nouvelles++; }
        else if (c === "ici") { morte.refus = true; bilan.ignorees++; }
        else questions.push({ cle: q, genre: "gardee", nom: genre.nomDe(venue) });
      } else if (i < 0) { fiches = [structuredClone(venue), ...fiches]; bilan.nouvelles++; }
      else {
        const r = fusionnerFiche(fiches[i], venue, choix, h);
        questions.push(...r.questions.map(q => ({ ...q, nom: genre.nomDe(fiches[i]) })));
        if (r.change) { if (empreinte(JSON.stringify([...valeurs(r.fiche)])) !== empreinte(JSON.stringify([...valeurs(fiches[i])]))) bilan.modifiees++; fiches[i] = r.fiche; }
      }
    }
    for (const x of recu.supprimees) {
      const f = fiches.find(y => y.id === x.id);
      if (!f || suiviDe(f).garde.includes(x.s)) continue;
      const q = `${f.id}|supprimee`, c = choix[q];
      if (c === "venu") { fiches = fiches.filter(y => y !== f); supprimees.unshift({ id: f.id, s: trace(h), quand: new Date().toISOString() }); bilan.supprimees++; }
      else if (c === "ici") { const g = structuredClone(f), s = avecSuivi(g); s.garde.push(x.s); fiches[fiches.indexOf(f)] = g; bilan.gardees++; }
      else questions.push({ cle: q, genre: "supprimee", nom: genre.nomDe(f), quand: x.quand });
    }
    if (fiches.length > genre.max) throw new Error("trop-de-fiches");
    return { fiches, supprimees: supprimees.slice(0, MAX_SUPPRIMEES), questions, bilan };
  }

  // ---------- Message d'un appareil à l'autre ----------
  // Ce que l'autre appareil n'a pas, d'après ce qu'il a lui-même annoncé (pair) ; rien de connu : tout.
  function aEnvoyer(etat, pair) {
    const connu = pair?.etat ? new Map(Object.entries(pair.etat)) : null, mortes = new Map((pair?.supprimees || []).map(x => [x.id, x]));
    const fiches = etat.fiches.filter(f => { const m = mortes.get(f.id); return m ? !m.refus && suiviDe(f).garde.includes(m.s) : !connu || connu.get(f.id) !== empreinteFiche(f); });
    return { fiches, supprimees: etat.supprimees.filter(x => !connu || connu.has(x.id)) };
  }
  // Fichiers à transmettre (aucun s'il n'y a rien à dire). accuse : répondre quand même qu'on a tout reçu, sans quoi l'autre
  // renverrait les mêmes fiches à chaque appui. accepte : ce que cet ordinateur sait recevoir (poste seulement).
  function composerMessages(etat, pair, h, { accepte = null, nom = "", accuse = false } = {}) {
    const { fiches, supprimees } = aEnvoyer(etat, pair);
    const vide = !fiches.length && !supprimees.length;
    if (vide && !accuse) return [];
    const lots = [[]]; let poids = 0;
    for (const f of fiches) {
      const n = JSON.stringify(f).length;
      if (lots.at(-1).length && (lots.at(-1).length >= genre.parFichier || poids + n > POIDS_PAR_FICHIER)) { lots.push([]); poids = 0; }
      lots.at(-1).push(f); poids += n;
    }
    const cree = new Date().toISOString(), entete = { v: version, appareil: h.id, moment: battre(h), etat: Object.fromEntries(etat.fiches.filter(f => RE_FICHE.test(f.id)).map(f => [f.id, empreinteFiche(f)])), supprimees: etat.supprimees, ...(accepte ? { accepte } : {}), ...(nom ? { nom } : {}), ...(vide ? { accuse: true } : {}) };
    return lots.map((l, i) => ({ v: 1, id: crypto.randomUUID(), nature: genre.nature, cree, [genre.liste]: l, synchro: { ...entete, lot: i + 1, lots: lots.length } }));
  }
  // Message reçu et déchiffré, contrôlé. Un envoi simple (appareil non à jour) est lu aussi : synchro vaut alors null.
  function lireMessage(o) {
    const refuser = () => { throw new Error("dossier-invalide"); };
    if (!estObjet(o) || o.nature !== genre.nature || !/^[\w-]{8,60}$/.test(o.id) || !Array.isArray(o[genre.liste])) refuser();
    if (o.v !== 1 || (o.synchro && !lues.includes(o.synchro.v))) throw new Error("version-inconnue");
    const s = o.synchro;
    if (s && (!estObjet(s) || !estAppareil(s.appareil) || !moment(s.moment) || !estObjet(s.etat))) refuser();
    const fiches = [];
    for (const x of o[genre.liste].slice(0, MAX_LUES)) {
      const f = estObjet(x) ? genre.controler(x) : null;
      if (!f) { if (s) refuser(); continue; }   // envoi simple : une fiche illisible n'empêche pas les autres
      // Ce que cette version ne sait pas lire passerait pour supprimé : le fichier attend la mise à jour.
      if (!genre.lisible(x, f)) throw new Error("version-inconnue");
      fiches.push(f);
    }
    if (!s && !fiches.length) refuser();
    return { nature: o.nature, id: o.id, cree: typeof o.cree === "string" ? o.cree.slice(0, 40) : "", fiches, synchro: s ? { appareil: s.appareil, moment: s.moment, lot: s.lot, lots: s.lots, accuse: s.accuse === true, ...(s.v < version ? { ancienne: true } : {}),
      etat: Object.fromEntries(Object.entries(s.etat).filter(([k, x]) => RE_FICHE.test(k) && typeof x === "string" && x.length <= 16).slice(0, genre.max)), supprimees: controlerSupprimees(s.supprimees),
      ...(Array.isArray(s.accepte) ? { accepte: s.accepte.filter(x => typeof x === "string" && x.length <= 40).slice(0, 40) } : {}) } : null };
  }

  return { genre, valeurs, marquerChangements, empreinteFiche, fusionnerFiche, fusionner, aEnvoyer, composerMessages, lireMessage };
}
