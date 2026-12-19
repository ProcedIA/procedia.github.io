// Listes du téléphone : voir, ajouter, corriger ; et proposer, pendant une saisie, de garder ce qui vient d'être tapé.
import { el, ajouter, bouton, champ, etat, demander } from "./ui.js";
import { pack, accepte, liens, nomDe } from "./liaison.js";
import * as carnet from "./carnet.js";
import { partagerAjouts } from "./envois.js";
import { LISTES, cleDe, libelleDe, listeDuPack } from "/js/terrain/ajouts.js";

const detail = (liste, v) => (typeof v === "string" ? "" : [v.langues, v.envoi, v.mail, v.courriel, v.tel, v.telephone].filter(Boolean)[0] || "");
const trier = (liste, l) => l.sort((a, b) => libelleDe(liste, a).localeCompare(libelleDe(liste, b), "fr"));

export async function ecranListes(zone, { aller }) {
  const p = await pack(), attente = await carnet.aEnvoyer(), l = await liens(), recoit = await accepte("ajouts"), e = etat();
  const tuile = k => {
    const n = listeDuPack(p, k).length, b = el("button", { type: "button", classe: "tuile", "data-liste": k }, [el("b", { texte: LISTES[k].titre }), el("small", { texte: n ? `${n} enregistré${n > 1 ? "s" : ""}` : "Aucun" })]);
    b.addEventListener("click", () => aller("liste", k)); return b;
  };
  ajouter(zone, el("h1", { texte: "Listes" }), el("p", { classe: "aide", texte: "Les listes de votre pack. Vous pouvez les compléter ici : un nouveau pack n'efface pas vos ajouts." }),
    el("div", { classe: "tuiles carres" }, Object.keys(LISTES).filter(k => listeDuPack(p, k)).map(tuile)),
    attente.length ? el("div", { classe: "info" }, recoit ? [el("p", { texte: `${attente.length} changement${attente.length > 1 ? "s" : ""} pas encore envoyé${attente.length > 1 ? "s" : ""} au poste. Vous y choisirez ceux à garder.` }), bouton("envoyer-ajouts", l.length > 1 ? `Envoyer mes ajouts à « ${nomDe(l[0])} »` : "Envoyer mes ajouts au poste", async () => { if (await partagerAjouts(zone, (t, rouge) => e.dire(t, rouge))) await aller("listes"); })]
      : [el("p", { texte: "Pour envoyer vos ajouts au poste, mettez-y Procédia à jour, puis renvoyez un pack sur ce téléphone." })]) : null, e);
}

export async function ecranListe(zone, { aller }, k) {
  const p = await pack(), l = trier(k, [...(listeDuPack(p, k) || [])]), ici = new Set((await carnet.lister()).filter(a => a.liste === k).map(a => cleDe(k, a.valeur)));
  const ligne = v => { const d = detail(k, v), b = el("button", { type: "button", classe: "tuile", "data-entree": cleDe(k, v) }, [el("b", { texte: libelleDe(k, v) }), d ? el("small", { texte: d }) : null, ici.has(cleDe(k, v)) ? el("small", { texte: "Ajouté ou corrigé sur ce téléphone" }) : null]); b.addEventListener("click", () => aller("entree", { liste: k, cle: cleDe(k, v) })); return b; };
  zone.append(el("h1", { texte: LISTES[k].titre }), el("div", { classe: "actions" }, bouton("ajouter", "Ajouter", () => aller("entree", { liste: k }))), l.length ? el("div", { classe: "tuiles" }, l.map(ligne)) : el("p", { texte: "Cette liste est vide." }));
}

export async function ecranEntree(zone, ctx, { liste, cle }) {
  ctx.surRetour(() => ctx.aller("liste", liste));
  const def = LISTES[liste], p = await pack(), existants = listeDuPack(p, liste) || [], actuel = cle ? existants.find(v => cleDe(liste, v) === cle) : null, e = etat();
  if (cle && !actuel) return ctx.aller("liste", liste);
  const mien = cle && (await carnet.lister()).find(a => a.liste === liste && cleDe(liste, a.valeur) === cle);
  const id = f => "l-" + (f.k || "texte"), lu = f => (f.k ? actuel?.[f.k] : actuel);
  const champs = def.champs.flatMap(f => {
    if (f.case) return [el("label", { classe: "case" }, [el("input", { type: "checkbox", id: id(f), checked: lu(f) === true }), el("span", { texte: f.titre })])];
    const n = champ(id(f), f.titre + (f.obligatoire ? "" : " (facultatif)"), { lignes: f.lignes, options: f.options, type: f.type, placeholder: f.exemple, maxLength: f.options ? undefined : f.lignes ? 2000 : 300, ...(f.type === "email" ? { autocapitalize: "off" } : {}) });
    n[1].value = lu(f) || ""; return n;
  });
  const lire = () => {
    const un = f => { const i = zone.querySelector("#" + id(f)); return f.case ? i.checked : i.value.trim(); };
    if (!def.cle) return un(def.champs[0]);
    const v = Object.fromEntries(def.champs.map(f => [f.k, un(f)]));
    if ((def.caches || []).includes("id")) v.id = actuel?.id || "tel-" + crypto.randomUUID().slice(0, 8);
    return v;
  };
  ajouter(zone, el("h1", { texte: actuel ? "Corriger" : "Ajouter" }), el("p", { classe: "aide", texte: def.titre }), ...champs, e, el("div", { classe: "actions" }, [
    bouton("enregistrer", "Enregistrer", async () => {
      const v = lire(), manque = def.champs.filter(f => f.obligatoire && !(f.k ? v[f.k] : v));
      if (manque.length) return e.dire("À compléter : " + manque.map(f => f.titre).join(", ") + ".", true);
      const meme = x => cleDe(liste, x) === cleDe(liste, v) || libelleDe(liste, x).toLowerCase() === libelleDe(liste, v).toLowerCase();
      if (existants.some(x => x !== actuel && meme(x))) return e.dire("Cette entrée existe déjà dans la liste.", true);
      await carnet.garder({ liste, valeur: v, avant: cle || "" }); await ctx.aller("liste", liste);
    }),
    mien ? bouton("retirer", mien.avant ? "Revenir à la version du poste" : "Supprimer cet ajout", async () => {
      if (!(await demander(zone, mien.avant ? "Abandonner votre correction ?" : "Supprimer cet ajout du téléphone ?", mien.avant ? "Abandonner" : "Supprimer", { danger: true }))) return;
      await carnet.retirer(mien.id); await ctx.aller("liste", liste);
    }, "danger") : null].filter(Boolean)));
}

// Proposition pendant une saisie. lire() rend { liste, valeur, avant } ou null s'il n'y a rien à garder.
// Absente tant que la personne est déjà dans la liste du pack p. À rafraîchir à chaque frappe.
export function proposer(nom, p, lire) {
  const boite = el("div", { classe: "proposer", hidden: true }), dit = el("p", { classe: "aide", role: "status", hidden: true });
  let fait = "";
  const signature = () => JSON.stringify(lire() || "");
  const b = bouton("garder-" + nom, "Enregistrer pour la prochaine fois", async () => {
    const a = lire(); if (!a) return;
    try { await carnet.garder(a); } catch (x) { console.error(x); dit.hidden = false; dit.textContent = "Cet ajout n'a pas pu être enregistré."; return; }
    fait = signature(); dit.hidden = false; dit.textContent = `Enregistré dans vos listes (${LISTES[a.liste].titre}).`; b.hidden = true;
  }, "lien");
  boite.append(b, dit);
  boite.rafraichir = () => {
    const a = lire();
    if (fait && fait === signature()) return;
    fait = ""; dit.hidden = true; b.hidden = false;
    const l = a && listeDuPack(p, a.liste);
    boite.hidden = !l || (!a.avant && (!cleDe(a.liste, a.valeur) || l.some(x => cleDe(a.liste, x) === cleDe(a.liste, a.valeur))));
  };
  return boite;
}
