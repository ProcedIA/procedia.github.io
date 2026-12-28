// Fiches gardées dans le coffre de cet appareil avec de quoi les synchroniser : suppressions, horloge, et ce que chaque
// appareil relié a annoncé la dernière fois. Un magasin par sorte de fiche ; commun au poste et au téléphone.
// L'explication de la fusion est dans fusion.js.
import { lire, ecrire } from "../stockage.js";
import { estAppareil, RE_FICHE, estObjet, moment, controlerSupprimees } from "./suivi.js";
import { nouvelAppareil, trace } from "./fusion.js";

const controlerPair = p => (estObjet(p) ? { ...Object.fromEntries(["recu", "envoye", "fait"].filter(k => typeof p[k] === "string").map(k => [k, p[k]])),
  ...(estAppareil(p.appareil) && moment(p.moment) ? { appareil: p.appareil, moment: p.moment } : {}), ...(estObjet(p.etat) ? { etat: p.etat } : {}), supprimees: controlerSupprimees(p.supprimees), deposes: Array.isArray(p.deposes) ? p.deposes.filter(b => typeof b === "string") : [] } : null);

// cle : celle du coffre ; fusion : creerFusion(…) de cette sorte de fiche. Ce qui est gardé : { liste, supprimees, appareil, pairs }.
export function creerMagasin({ cle, fusion }) {
  const { genre, valeurs, marquerChangements, empreinteFiche, fusionner, aEnvoyer, composerMessages } = fusion;
  let fiches = [], supprimees = [], horloge = { id: nouvelAppareil(), dernier: 0 }, pairs = {};
  let enregistrees = new Map();   // valeurs de chaque fiche au dernier enregistrement
  let minuteur = null, derniere = Promise.resolve();
  const abonnes = new Set();
  const surChangement = fn => { abonnes.add(fn); return () => abonnes.delete(fn); };
  const prevenir = () => abonnes.forEach(f => f());

  const ecrireTout = () => { const p = ecrire(cle, { liste: fiches, supprimees, appareil: horloge, pairs }, derniere.catch(() => {})); derniere = p; return p; };
  function sauver() {
    clearTimeout(minuteur); minuteur = null;
    enregistrees = new Map(fiches.map(f => [f.id, marquerChangements(f, enregistrees.get(f.id), horloge)]));
    return ecrireTout();
  }
  const sauverBientot = () => { clearTimeout(minuteur); minuteur = setTimeout(() => sauver().catch(e => console.error(e)), 400); };
  // Tout ou rien : un échec d'écriture remet l'état d'avant. fn reçoit et rend { fiches, supprimees } sans rien modifier sur place.
  async function changer(fn, marquer = true) {
    const avant = [fiches, supprimees, pairs, enregistrees], r = fn({ fiches, supprimees });
    fiches = r.fiches; supprimees = r.supprimees;
    try { if (marquer) await sauver(); else { enregistrees = new Map(fiches.map(f => [f.id, valeurs(f)])); await ecrireTout(); } }
    catch (e) { [fiches, supprimees, pairs, enregistrees] = avant; throw e; }
    prevenir();
  }

  async function charger() {
    await derniere.catch(() => {});
    const v = await lire(cle).catch(() => null), liste = Array.isArray(v) ? v : v?.liste;   // une simple liste : caméras relevées avant la synchronisation
    fiches = (Array.isArray(liste) ? liste : []).map(genre.controler).filter(Boolean);
    supprimees = controlerSupprimees(v?.supprimees);
    horloge = estAppareil(v?.appareil?.id) ? { id: v.appareil.id, dernier: moment(v.appareil.dernier) ? v.appareil.dernier : 0 } : { id: nouvelAppareil(), dernier: 0 };
    pairs = Object.fromEntries(Object.entries(estObjet(v?.pairs) ? v.pairs : {}).map(([k, p]) => [k, controlerPair(p)]).filter(([, p]) => p));
    enregistrees = new Map(fiches.map(f => [f.id, valeurs(f)]));
    prevenir();
  }
  // Une fiche neuve ou reprise d'un fichier revient ici, et chez les autres, même si elle y avait été supprimée : ils demanderont.
  function reprise(f) {
    const traces = [supprimees, ...Object.values(pairs).map(p => p.supprimees)].flat().filter(x => x.id === f.id).map(x => x.s);
    if (!traces.length) return f;
    const s = f.suivi || { d: {}, vu: {}, garde: [] };
    return { ...f, suivi: { ...s, garde: [...new Set([...s.garde, ...traces])] } };
  }
  const remplacer = liste => changer(e => { const ids = new Set(liste.map(f => f.id)), connues = new Set(e.fiches.map(f => f.id)); return { fiches: liste.map(f => (connues.has(f.id) ? f : reprise(f))), supprimees: e.supprimees.filter(x => !ids.has(x.id)) }; });
  const supprimer = ids => changer(e => ({ fiches: e.fiches.filter(f => !ids.includes(f.id)),
    supprimees: [...e.fiches.filter(f => ids.includes(f.id)).map(f => ({ id: f.id, s: trace(horloge), quand: new Date().toISOString() })), ...e.supprimees] }));

  // ---------- Synchronisation ----------
  const pair = id => (Object.hasOwn(pairs, id) ? pairs[id] : null);
  const noterPair = (id, o) => { pairs = { ...pairs, [id]: { supprimees: [], deposes: [], ...pair(id), ...o } }; };

  // D'un même appareil, seul son dernier état compte : une fiche qu'il n'a plus, ou qu'il a changée depuis, ne revient pas
  // par un fichier plus ancien.
  function dernierEtat(messages, p) {
    const tries = [...messages].sort((x, y) => (y.synchro?.moment || 0) - (x.synchro?.moment || 0) || y.cree.localeCompare(x.cree));
    const s = tries[0]?.synchro || null, vues = new Set(), recu = { fiches: [], supprimees: s ? s.supprimees : [] };
    const connu = p?.moment && p.appareil === s?.appareil && p.moment > s.moment ? p.etat : s?.etat;
    for (const m of tries) for (const f of m.fiches) {
      if (vues.has(f.id) || (m.synchro && RE_FICHE.test(f.id) && connu && !Object.hasOwn(connu, f.id))) continue;
      vues.add(f.id); recu.fiches.push(f);
    }
    return { recu, s: connu === s?.etat ? s : null };
  }
  // messages : lus par lireMessage. demander(questions) : { [question]: choix }, ou null pour remettre à plus tard.
  // Rend le bilan, ou null si rien n'a été gardé (choix remis à plus tard).
  async function recevoir(id, messages, demander) {
    await sauver();
    const { recu, s } = dernierEtat(messages, pair(id));
    let choix = {}, r;
    // Refait depuis l'état présent après chaque réponse : une saisie faite entre-temps n'est pas perdue.
    for (;;) {
      r = fusionner({ fiches, supprimees }, recu, choix, horloge);
      if (!r.questions.length) break;
      const c = await demander(r.questions); if (!c) return null;
      await sauver(); choix = { ...choix, ...c };
    }
    await changer(() => { noterPair(id, { recu: new Date().toISOString(), ...(s ? { appareil: s.appareil, moment: s.moment, etat: s.etat, supprimees: s.supprimees } : {}) }); return r; }, false);
    return r.bilan;
  }
  // Fichiers à transmettre à cet appareil ; aucun quand il a déjà tout.
  async function preparer(id, options) { await sauver(); return composerMessages({ fiches, supprimees }, pair(id), horloge, options); }
  // Une synchronisation a abouti ici. envoi : quelque chose est parti ; deposes : branches du dépôt qui le portent.
  async function noterSynchro(id, { envoi = false, deposes = null } = {}) {
    const quand = new Date().toISOString();
    noterPair(id, { fait: quand, ...(envoi ? { envoye: quand } : {}), ...(deposes ? { deposes } : {}) });
    await sauver(); prevenir();
  }
  // Envoi interrompu : ces branches ne servent plus, la synchronisation suivante les effacera.
  async function noterDepots(id, deposes) { noterPair(id, { deposes }); await sauver(); }
  // Numéros des fiches que cet appareil n'a pas encore, d'après ce qu'il a annoncé.
  const aDire = id => new Set(aEnvoyer({ fiches, supprimees }, pair(id)).fiches.map(f => f.id));

  return { fusion, genre, charger, fiches: () => fiches, supprimee: id => supprimees.some(x => x.id === id), sauver, sauverBientot, changer, remplacer, supprimer, surChangement, pair, recevoir, preparer, noterSynchro, noterDepots, aDire, empreinteFiche };
}
