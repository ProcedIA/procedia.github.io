// Notes de terrain du téléphone : prises à mesure, gardées chiffrées, envoyées au poste.
import { el, ajouter, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { lire, ecrire } from "/js/stockage.js";
import { accepte, nomDe } from "./liaison.js";
import { choixDestination } from "./ordinateurs.js";
import { garder, reprendre, oublier } from "./brouillon.js";
import { fichierNotes, RETOURS } from "./envois.js";
import { parInternet } from "./internet.js";
import { partager } from "./fichiers.js";
import { glissable } from "./glisser.js";
import { TYPES, LONGUEURS, MAX_NOTES, nouvelleNote, controlerNote, vide, titreNote, quandNote } from "/js/terrain/notes.js";

// ---------- Rangement : [{ ...note, envoye }] ----------
const CLE = "notes";
export const lister = async () => (await lire(CLE)) || [];
export const aEnvoyer = async () => (await lister()).filter(n => !n.envoye);
export const retirer = async ids => ecrire(CLE, (await lister()).filter(n => !ids.includes(n.id)));
// Une note modifiée, même déjà envoyée, est de nouveau à envoyer : le poste mettra la sienne à jour.
async function ranger(note) {
  const n = { ...controlerNote(note), modifie: new Date().toISOString(), envoye: null }, l = await lister();
  await ecrire(CLE, l.some(x => x.id === n.id) ? l.map(x => (x.id === n.id ? n : x)) : [...l, n]);
}
// Note quittée sans passer par « Enregistrer » : elle rejoint la liste. Une note neuve restée vide disparaît.
export async function poserEnCours() {
  const n = await reprendre("note");
  if (!n) return;
  if (!vide(n) || (await lister()).some(x => x.id === n.id)) await ranger(n);
  await oublier("note");
}
// envoyees : les notes telles qu'elles sont parties. Modifiée depuis, une note reste à envoyer.
export async function noterEnvoi(envoyees) {
  const quand = new Date().toISOString(), parties = new Map(envoyees.map(n => [n.id, n.modifie]));
  await ecrire(CLE, (await lister()).map(n => (parties.get(n.id) === n.modifie ? { ...n, envoye: quand } : n)));
}

// ---------- Écrans ----------
const pluriel = n => `${n} note${n > 1 ? "s" : ""}`;
export async function ecranNotes(zone, { aller }) {
  await poserEnCours();
  const l = (await lister()).sort((a, b) => !!a.envoye - !!b.envoye || (b.date + b.heure).localeCompare(a.date + a.heure) || b.cree.localeCompare(a.cree)), choix = await choixDestination(() => aller("notes")), recoit = await accepte("notes", choix.vers);
  const e = etat(), attente = l.filter(n => !n.envoye).slice(0, MAX_NOTES), envoyees = l.filter(n => n.envoye);
  // Préparé d'avance : un téléphone refuse un partage lancé trop longtemps après l'appui.
  const preparer = notes => { const p = fichierNotes(notes, choix.vers); p.catch(() => {}); return p; };
  async function envoyer(notes, prete) {
    let f; try { f = await prete; } catch (x) { console.error(x); return e.dire("Le fichier n'a pas pu être préparé.", true); }
    const net = await parInternet(zone, f, choix.vers, (t, rouge) => e.dire(t, rouge));
    if (net === "annule") return;
    if (net === "envoye") { await noterEnvoi(notes); return aller("notes"); }
    const r = await partager(f);
    if (r === "annule") return e.dire("Envoi annulé. Vos notes restent à envoyer.");
    e.dire(RETOURS[r]);
    if (await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti")) { await noterEnvoi(notes); await aller("notes"); }
  }
  const ligne = n => {
    const b = el("button", { type: "button", classe: "tuile", "data-note": n.id }, [el("b", { texte: titreNote(n) }), el("small", { texte: [TYPES[n.type].titre, quandNote(n), n.pv && "PV " + n.pv].filter(Boolean).join(" · ") }), el("small", { texte: n.envoye ? `Envoyée au poste le ${dateFr(n.envoye)}` : "À envoyer au poste" })]);
    b.addEventListener("click", () => aller("note", n.id));
    let prete = null;
    return glissable(b, {
      surOuverture: c => { if (c > 0) prete ||= preparer([n]); },
      droite: recoit ? [{ nom: "envoyer-" + n.id, texte: "Envoyer", fn: () => envoyer([n], prete ||= preparer([n])) }] : [],
      gauche: [{ nom: "supprimer-" + n.id, texte: "Supprimer", classe: "danger", fn: async () => { if (await effacer(zone, n)) await aller("notes"); } }],
    });
  };
  const prete = recoit && attente.length ? preparer(attente) : null;
  ajouter(zone, el("h1", { texte: "Notes" }), el("p", { classe: "aide", texte: "Ce que vous notez ici se retrouve sur le poste et peut préremplir un PV." }),
    el("div", { classe: "types-note" }, Object.entries(TYPES).map(([k, t]) => bouton("nouvelle-" + k, t.titre, () => aller("note", { type: k }), "sec"))), ...(l.length ? choix.vue : []), e,
    prete ? el("div", { classe: "actions" }, bouton("envoyer-notes", `Envoyer ${pluriel(attente.length)} à ${choix.nom}`, () => envoyer(attente, prete))) : null,
    prete ? el("p", { classe: "aide", texte: choix.plusieurs ? "Fichier chiffré que seul l'ordinateur choisi ouvre." : "Fichier chiffré que seul votre poste ouvre." }) : null,
    l.length && !recoit ? el("p", { classe: "info", texte: choix.plusieurs && choix.vers.id !== choix.principal ? `« ${nomDe(choix.vers)} » ne sait pas encore recevoir les notes. Mettez-y Procédia à jour, puis reliez de nouveau ce téléphone à cet ordinateur. D'ici là, vos notes sont gardées.` : "Votre poste ne sait pas encore recevoir les notes. Mettez Procédia à jour sur le poste, puis renvoyez le pack au téléphone. D'ici là, vos notes sont gardées." }) : null,
    l.length ? el("div", { classe: "tuiles" }, l.map(ligne)) : el("p", { texte: "Aucune note sur ce téléphone." }),
    envoyees.length ? bouton("effacer-envoyees", `Effacer les notes envoyées (${envoyees.length})`, async () => {
      if (await demander(zone, "Effacer du téléphone les notes déjà envoyées ? Faites-le une fois l'import vérifié sur le poste.", "Effacer", { danger: true })) { await retirer(envoyees.map(n => n.id)); await aller("notes"); }
    }, "sec") : null);
}
async function effacer(zone, n) {
  if (!(await demander(zone, n.envoye ? "Supprimer cette note du téléphone ?" : "Cette note n'a pas été envoyée au poste. La supprimer quand même ?", "Supprimer", { danger: true }))) return false;
  await oublier("note"); await retirer([n.id]); return true;
}

// arg : { type } pour une note neuve, un identifiant pour une note gardée, rien pour reprendre celle en cours.
export async function ecranNote(zone, { aller }, arg) {
  if (arg) await poserEnCours();
  const n = !arg ? await reprendre("note") : arg.type ? nouvelleNote(arg.type) : (await lister()).find(x => x.id === arg);
  if (!n) return aller("notes");
  const t = TYPES[n.type], change = () => garder(structuredClone(n), "note");
  function question(c, o = n.valeurs) {
    const id = "n-" + c.k, suivre = (x, lu) => { for (const ev of ["input", "change"]) x.addEventListener(ev, () => { if (o[c.k] !== lu(x)) { o[c.k] = lu(x); change(); } }); };
    if (c.type === "case") { const x = el("input", { type: "checkbox", id, checked: o[c.k] }); suivre(x, y => y.checked); return [el("label", { classe: "case" }, [x, el("span", { texte: c.titre })])]; }
    const [titre, x] = champ(id, c.titre, { ...(c.options ? { options: c.options } : c.lignes ? { lignes: true, rows: 8, maxLength: LONGUEURS.texte } : { type: c.type || "text", maxLength: c.max || LONGUEURS.champ }) });
    if (c.type === "email") x.autocapitalize = "off";
    x.value = o[c.k]; suivre(x, y => y.value);
    return [titre, c.aide ? el("p", { classe: "aide", texte: c.aide }) : null, x];
  }
  const premiers = t.champs.filter(c => !c.plus), plus = t.champs.filter(c => c.plus);
  ajouter(zone, el("h1", { texte: t.titre }), ...premiers.flatMap(c => question(c)), ...question({ k: "texte", titre: t.texte, lignes: true }, n),
    plus.length ? el("details", { open: plus.some(c => n.valeurs[c.k]) }, [el("summary", { texte: "Plus de détails" }), ...plus.flatMap(c => question(c))]) : null,
    el("div", { classe: "deux" }, [el("div", {}, question({ k: "date", titre: "Date", type: "date" }, n)), el("div", {}, question({ k: "heure", titre: "Heure", type: "time" }, n))]),
    ...question({ k: "pv", titre: "N° de PV (facultatif)", max: 60 }, n),
    el("div", { classe: "actions" }, [bouton("enregistrer-note", "Enregistrer", () => aller("notes")), bouton("supprimer-note", "Supprimer cette note", async () => { if (await effacer(zone, n)) await aller("notes"); }, "danger")]));
}
