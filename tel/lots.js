// Envoi d'une fiche et de ses photos à un ordinateur relié : des lots chiffrés, notés un par un. Une coupure ne fait refaire
// que le lot en cours, et un lot parti deux fois est reconnu par le poste (il garde son numéro).
import { deposer } from "./internet.js";
import { signalerActivite } from "./verrou.js";
import { estOuvert } from "/js/stockage.js";
import { chiffrerPourPoste } from "/js/terrain/liaison.js";
import { fichiersDe, decouperEnLots, cleFichier } from "/js/terrain/photos.js";

// Fichiers entièrement partis d'après un plan, y compris un plan abandonné en route.
function dejaPartis(e) {
  const partis = new Set(e?.partis || []);
  if (e?.plan) {
    const manquants = new Set(), vus = new Set();
    e.plan.lots.forEach((l, i) => l.forEach(m => { vus.add(cleFichier(m.photo, m.forme)); if (!e.plan.faits.includes(i + 1)) manquants.add(cleFichier(m.photo, m.forme)); }));
    for (const c of vus) if (!manquants.has(c)) partis.add(c);
  }
  return [...partis];
}
const enCours = (s, e) => !!e?.plan && e.plan.modifie === s.modifie;
export const estPartie = (s, vers) => s.envois[vers]?.complet === s.modifie;
export const partieQuelquePart = s => Object.keys(s.envois).some(v => estPartie(s, v));
export const restants = plan => plan.lots.map((_, i) => i + 1).filter(n => !plan.faits.includes(n));

// rangement : où sont les fiches (rangement.js). composer : fabrique un lot. envoyees(fiche) : photos telles qu'elles partent.
// remplie(fiche) : il y a quelque chose à envoyer.
export function creerEnvoi({ rangement: { trouver, noterEnvoi, lireImage }, composer, envoyees = s => s.photos, remplie = s => s.photos.length > 0 }) {
  const aEnvoyer = s => remplie(s) && !partieQuelquePart(s);
  // Plan de l'envoi : celui commencé s'il vaut encore, sinon un nouveau avec ce qui n'est pas déjà parti. Rien n'est écrit ici.
  function planifier(s, vers) {
    const e = s.envois[vers];
    if (enCours(s, e)) return e.plan;
    const partis = new Set(dejaPartis(e));
    return { id: crypto.randomUUID(), modifie: s.modifie, lots: decouperEnLots(fichiersDe(envoyees(s)).filter(f => !partis.has(cleFichier(f.photo, f.forme)))), faits: [] };
  }
  const commencer = (s, vers, plan) => (enCours(s, s.envois[vers]) ? Promise.resolve() : noterEnvoi(s.id, vers, e => ({ partis: dejaPartis(e), complet: e?.complet || null, quand: e?.quand || null, plan })));
  const noterLots = (id, vers, plan, numeros) => noterEnvoi(id, vers, e => {
    if (e?.plan?.id !== plan.id) return e;   // la série a changé entre-temps : un autre plan a pris la suite
    const neuf = { ...e, plan: { ...e.plan, faits: [...new Set([...e.plan.faits, ...numeros])] } };
    return restants(neuf.plan).length ? neuf : { partis: dejaPartis(neuf), complet: plan.modifie, quand: new Date().toISOString(), plan: null };
  });

  // Fichier d'un lot, au nom neutre. cache : la dernière image lue, pour ne pas déchiffrer quatre fois un original coupé en quatre.
  async function fichierLot(s, plan, n, vers, cache = {}) {
    const morceaux = [];
    for (const m of plan.lots[n - 1]) {
      const c = cleFichier(m.photo, m.forme);
      if (cache.nom !== c) { cache.octets = await lireImage(m.photo, m.forme); cache.nom = c; }
      if (!cache.octets) throw new Error("photo-absente");
      morceaux.push({ photo: m.photo, forme: m.forme, debut: m.debut, donnees: cache.octets.subarray(m.debut, m.fin) });
    }
    const o = composer({ serie: { ...s, photos: envoyees(s) }, envoi: plan.id, n, total: plan.lots.length, morceaux });
    return new File([await chiffrerPourPoste(vers, o)], `Procedia_${o.cree.slice(0, 10)}_${plan.id.slice(0, 8)}_${n}.json`, { type: "application/json" });
  }

  // Tous les lots restants par internet. L'écran reste allumé ; si l'application se ferme, l'envoi reprendra au lot suivant.
  // suivi(numéro, total). Lève l'erreur du dépôt ; ce qui est parti reste noté.
  async function envoyerParInternet(id, vers, suivi = () => {}) {
    const s = await trouver(id), plan = planifier(s, vers.id), cache = {};
    let veille = null;
    try { veille = await navigator.wakeLock?.request("screen"); } catch { /* refusé : l'envoi se reprend */ }
    const vie = setInterval(signalerActivite, 20000);
    try {
      await commencer(s, vers.id, plan);
      for (const n of restants(plan)) {
        suivi(n, plan.lots.length); signalerActivite();
        await deposer(await fichierLot(s, plan, n, vers, cache), vers);
        if (!estOuvert()) throw new Error("verrouille");
        await noterLots(id, vers.id, plan, [n]);
      }
    } finally { clearInterval(vie); veille?.release?.().catch(() => {}); }
    return plan.lots.length;
  }

  return { aEnvoyer, remplie, planifier, commencer, noterLots, fichierLot, envoyerParInternet };
}
