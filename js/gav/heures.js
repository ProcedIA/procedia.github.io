// Heures clés d'une garde à vue : fin prévue, temps restant, avis et diligences. Aucun accès à la page.
// Aide-mémoire : aucune règle de droit ici. Le calcul part des durées indiquées ; ce que le registre et le message disent
// déjà est repris, sans être recopié. Les documents produits n'utilisent rien de tout ceci.
export const DUREE_PROPOSEE = 24;                       // heures ; affichée comme une proposition, modifiable
export const PROLONGATIONS = [24, 48], MAX_PROLONGATIONS = 6;
export const FIN_PROCHE = 120;                          // minutes : repère à l'écran, pas un délai
// clé (celle du message quand il a la question), titre, mots qui en parlent dans une ligne « Zone libre » du registre.
export const AVIS = [["magistrat", "Magistrat", /magistrat|parquet|procureur|\bjuge\b/], ["famille", "Proche", /famille|\bproches?\b/], ["employeur", "Employeur", /employeur/], ["avocat", "Avocat", /avocat/],
  ["medecin", "Médecin", /medecin|medical/], ["interprete", "Interprète", /interprete/], ["consulat", "Consulat", /consul/]];
export const OBS_MAX = 300;
const JOUR = /^\d{4}-\d\d-\d\d$/, HEURE = /^\d\d:\d\d$/, ETATS = ["fait", "sans", "afaire"];

// prolongations : « 24,48 ». etat « » : rien de dit ici, il se déduit du registre et du message.
export const nouvellesHeures = () => ({ duree: "", prolongations: "", avis: Object.fromEntries(AVIS.map(([k]) => [k, { etat: "", jour: "", heure: "", obs: "" }])) });
export function controlerHeures(v) {
  const h = nouvellesHeures(); if (!v || typeof v !== "object") return h;
  if (typeof v.duree === "string" && /^[1-9]\d{0,2}$/.test(v.duree)) h.duree = v.duree;
  if (typeof v.prolongations === "string") h.prolongations = v.prolongations.split(",").filter(x => PROLONGATIONS.includes(+x)).slice(0, MAX_PROLONGATIONS).join(",");
  for (const [k] of AVIS) {
    const x = v.avis?.[k], y = h.avis[k]; if (!x || typeof x !== "object") continue;
    if (ETATS.includes(x.etat)) y.etat = x.etat;
    if (y.etat === "fait") { if (JOUR.test(x.jour)) y.jour = x.jour; if (HEURE.test(x.heure)) y.heure = x.heure; }
    if (typeof x.obs === "string") y.obs = x.obs.slice(0, OBS_MAX);
  }
  return h;
}

// ---------- Fin prévue et temps restant ----------
const deux = n => String(n).padStart(2, "0");
export const momentDe = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
const dateDe = m => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, +m.slice(8, 10), +m.slice(11, 13), +m.slice(14, 16));
export const dire = m => `${m.slice(8, 10)}/${m.slice(5, 7)}${m.length > 10 ? ` à ${m.slice(11)}` : ""}`;
export const dureeCourte = n => `${Math.floor(n / 60)} h ${deux(n % 60)}`;
export const listeProlongations = f => f.heures.prolongations.split(",").filter(Boolean).map(Number);

// etat : « sans-debut », « a-venir », « cours », « proche », « depassee » ou « terminee ». reste : minutes entières, négatif si dépassé.
export function calculer(f, maintenant = new Date()) {
  const total = (+f.heures.duree || DUREE_PROPOSEE) + listeProlongations(f).reduce((a, b) => a + b, 0), proposee = !f.heures.duree;
  const debut = f.debutJour && f.debutHeure ? `${f.debutJour}T${f.debutHeure}` : "", finie = f.finJour ? f.finJour + (f.finHeure ? "T" + f.finHeure : "") : "";
  // En heures réellement écoulées : minuit, fin de mois et changement d'heure sont justes.
  const d = debut && dateDe(debut), limite = d && new Date(d.getTime() + total * 36e5), reste = limite ? Math.floor((limite - maintenant) / 6e4) : null;
  const etat = finie ? "terminee" : !debut ? "sans-debut" : d > maintenant ? "a-venir" : reste < 0 ? "depassee" : reste <= FIN_PROCHE ? "proche" : "cours";
  return { debut, finie, total, proposee, fin: limite ? momentDe(limite) : "", reste, etat };
}
// Pour la liste : une phrase, ou « » quand il n'y a rien à compter.
export function phraseReste(c) {
  return { cours: `reste ${dureeCourte(c.reste)} sur ${c.total} h`, proche: `Fin proche : reste ${dureeCourte(c.reste)} sur ${c.total} h`, depassee: `Fin prévue dépassée (${dire(c.fin)}) : inscrivez la fin ou la prolongation`, "a-venir": "Début à venir : vérifiez la date" }[c.etat] || "";
}

// ---------- Avis et diligences ----------
const net = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// { etat, jour, heure, obs, source, note, reprises } ; source : « » (dit ici), « registre », « message » ou « rien ».
export function etatAvis(f, k) {
  const a = f.heures.avis[k], mots = AVIS.find(x => x[0] === k)[2], reponse = f.message[k] || "", lignes = [...f.periodes].sort((x, y) => x.du.localeCompare(y.du)), r = { etat: "afaire", jour: "", heure: "", obs: a.obs, source: "rien", note: "", reprises: [] };
  if (a.etat) return { ...r, etat: a.etat, jour: a.jour, heure: a.heure, source: "" };
  const examens = k === "medecin" ? lignes.filter(p => p.type === "medical") : [];
  if (examens.length) { const p = examens.at(-1); return { ...r, etat: "fait", jour: p.du.slice(0, 10), heure: p.du.slice(11), source: "registre", note: `Repris du registre : Examen médical${examens.length > 1 ? ` (le dernier des ${examens.length})` : ""}.` }; }
  r.reprises = lignes.filter(p => p.type === "libre" && mots.test(net(p.texte))).slice(-3).map(p => ({ moment: p.du, texte: p.texte.trim() }));
  if (reponse === "non") return { ...r, etat: "sans", source: "message", note: "Réponse « Non » dans le message." };
  return reponse === "oui" ? { ...r, source: "message", note: "Demandé : réponse « Oui » dans le message." } : r;
}
// Le consulat n'est montré que si le message le demande, ou s'il a déjà été renseigné ici.
export const avisMontres = f => AVIS.filter(([k]) => k !== "consulat" || f.message.consulat === "oui" || f.heures.avis.consulat.etat || f.heures.avis.consulat.obs);
export const direAvis = e => (e.etat === "sans" ? "sans objet" : e.etat === "afaire" ? "à faire" : e.jour && e.heure ? dire(`${e.jour}T${e.heure}`) : "fait, heure à préciser");
export const noterFait = (f, k, moment) => Object.assign(f.heures.avis[k], { etat: "fait", jour: moment.slice(0, 10), heure: moment.slice(11) });
export const noterSansObjet = (f, k) => Object.assign(f.heures.avis[k], { etat: "sans", jour: "", heure: "" });
export function remettreAFaire(f, k) {
  const a = Object.assign(f.heures.avis[k], { etat: "", jour: "", heure: "" });
  if (etatAvis(f, k).etat !== "afaire") a.etat = "afaire";
}
// Heure corrigée après coup : à venir ce jour-là, c'est celle de la veille (« fait » touché juste après minuit).
export function jourPour(heure, jour, maintenant = new Date()) {
  const d = dateDe(`${jour}T${heure}`); if (d <= maintenant) return jour;
  d.setDate(d.getDate() - 1); return d <= maintenant ? momentDe(d).slice(0, 10) : jour;
}
export function verifierAvis(f, e, maintenant = new Date()) {
  if (e.etat !== "fait" || !e.jour || !e.heure) return "";
  const m = `${e.jour}T${e.heure}`, debut = f.debutJour && f.debutHeure ? `${f.debutJour}T${f.debutHeure}` : "";
  return m > momentDe(maintenant) ? "Cette heure est à venir : vérifiez." : debut && m < debut ? "Cette heure est avant le début de la mesure : vérifiez." : "";
}
