// Scellés relevés sur les lieux : une liste par procédure, chaque scellé avec ses photos. Tout est gardé à mesure, chiffré, puis
// envoyé au poste, qui reprend la liste dans ses réquisitions, bordereaux, étiquettes et PV de transport.
import { el, ajouter, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { choisirFichier } from "./fichiers.js";
import { estOuvert } from "/js/stockage.js";
import * as r from "./scelles-rangement.js";
import { placeLibre } from "./rangement.js";
import { partieQuelquePart } from "./lots.js";
import { zoneEnvoi } from "./lots-ui.js";
import { direAjout, etatEnvoi } from "./photos.js";
import { pluriel, poidsLisible } from "/js/terrain/photos.js";
import { LONGUEURS, CHAMPS, MAX_SCELLES, titreListe, nomScelle, quandScelle, photosDe, renumeroter, numerosEnDouble, vide } from "/js/terrain/scelles.js";

export const aReprendre = r.aReprendre;
export const aEnvoyer = async () => (await r.lister()).filter(l => r.envoi.aEnvoyer({ ...l, scelles: l.scelles.filter(s => !vide(l, s)) }));
const MOTS = { capacite: "liste-scelles", quoi: "les scellés relevés sur les lieux", gardees: "D'ici là, vos scellés sont gardés ici.", fiche: "La liste", partie: "Toute la liste est partie.", annule: "Envoi annulé. Ces scellés restent à envoyer.",
  renvoyer: "Une photo manque sur le poste ? Renvoyez la liste : ce qui est déjà arrivé n'est pas compté deux fois.",
  effacer: l => `Effacer cette liste du téléphone ? Gardez-la si vous pensez la compléter. Sinon, vérifiez d'abord sur le poste que ${l.scelles.length > 1 ? `les ${l.scelles.length} scellés sont arrivés` : "le scellé est arrivé"}${l.photos.length ? ", photos comprises" : ""}.` };
const SCELLES = n => (n > 1 ? `${n} scellés` : `${n} scellé`);
const envoyee = l => Object.values(l.envois).some(Boolean);

export async function ecranListesScelles(zone, { aller }) {
  await r.nettoyer().catch(x => console.error(x));
  for (const l of await r.lister()) await r.retirerVides(l.id);
  const l = (await r.lister()).sort((a, b) => b.cree.localeCompare(a.cree)), libre = await placeLibre();
  const ligne = x => {
    const b = el("button", { type: "button", classe: "tuile", "data-liste": x.id }, [el("b", { texte: titreListe(x) }), el("small", { texte: [SCELLES(x.scelles.length), x.photos.length && pluriel(x.photos.length, "photo"), dateFr(x.cree)].filter(Boolean).join(" · ") }), el("small", { texte: etatEnvoi(x) })]);
    b.addEventListener("click", () => aller("scelles-liste", x.id)); return b;
  };
  ajouter(zone, el("h1", { texte: "Scellés" }), el("p", { classe: "aide", texte: "Une liste par procédure. Elle reste chiffrée ici, puis part vers votre poste, qui la reprend sans rien retaper." }),
    el("div", { classe: "actions" }, bouton("nouvelle-liste", "Nouvelle liste", async () => aller("scelles-liste", (await r.creer()).id))),
    libre < 50 * 1048576 ? el("p", { classe: "alerte", "data-ph": "place", texte: `Il ne reste qu'environ ${poidsLisible(libre)} pour cette application. Envoyez puis effacez d'anciennes listes ou séries de photos.` }) : null,
    l.length ? el("div", { classe: "tuiles" }, l.map(ligne)) : el("p", { texte: "Aucun scellé sur ce téléphone." }));
}

// arg : numéro de la liste, ou { id, dit } pour dire ce qui vient de se passer.
export async function ecranListeScelles(zone, { aller }, arg) {
  const id = arg?.id || arg;
  await r.retirerVides(id);
  let l = await r.trouver(id), quitte = false;
  if (!l) return aller("scelles");
  const e = etat(), alerte = el("p", { classe: "alerte", "data-ph": "doubles", hidden: true });
  const envoi = zoneEnvoi({ zone, id, nom: "scelles", rangement: r.rangement, envoi: r.envoi, mots: MOTS, actif: () => !quitte, supprimee: () => aller("scelles") });
  const saisie = (k, titre, props) => { const n = champ("sc-" + k, titre, { value: l[k], maxLength: LONGUEURS[k], ...props }); n[1].addEventListener("input", () => { const v = n[1].value; r.changerBientot(id, x => ({ ...x, [k]: v })).then(envoi.bientot).catch(x => console.error(x)); }); return n; };
  const doubles = numerosEnDouble(l.scelles), changements = renumeroter(l.scelles);
  alerte.hidden = !doubles.length; alerte.textContent = `${doubles.length > 1 ? "Numéros portés" : "Numéro porté"} par plusieurs scellés : ${doubles.join(", ")}. Corrigez avant l'envoi.`;
  const ligne = s => {
    const n = photosDe(l, s.id).length, b = el("button", { type: "button", classe: "tuile", "data-scelle": s.id }, [el("b", { texte: nomScelle(s) }), el("span", { classe: "scelle-resume", texte: s.description.trim() || "Sans description" }), el("small", { texte: [s.lieu.trim(), quandScelle(s), n ? pluriel(n, "photo") : "sans photo"].filter(Boolean).join(" · ") })]);
    b.addEventListener("click", () => aller("scelle", { liste: id, scelle: s.id })); return b;
  };
  ajouter(zone, el("h1", { texte: "Liste de scellés" }), ...saisie("pv", "N° de PV (facultatif)", { placeholder: "code unité / n° / année" }), ...saisie("annee", "Année (facultatif)", { inputMode: "numeric", placeholder: "AAAA" }),
    el("div", { classe: "actions" }, bouton("nouveau-scelle", "Nouveau scellé", async () => { const s = await r.creerScelle(id); if (!s) return e.dire(`Une liste s'arrête à ${MAX_SCELLES} scellés : commencez-en une autre.`, true); await aller("scelle", { liste: id, scelle: s.id }); })), e, alerte,
    l.scelles.length ? el("div", { classe: "tuiles" }, l.scelles.map(ligne)) : el("p", { texte: "Aucun scellé dans cette liste." }),
    changements.length ? bouton("renumeroter", "Renuméroter dans l'ordre", async () => {
      const dit = changements.map(c => `${c.avant || "sans numéro"} → ${c.apres}`), montre = dit.length > 12 ? [...dit.slice(0, 12), `et ${dit.length - 12} autres`] : dit;
      if (!(await demander(zone, `Ces numéros vont changer : ${montre.join(" ; ")}.${envoyee(l) ? " Cette liste a déjà été envoyée : renvoyez-la ensuite, le poste signalera les nouveaux numéros." : ""} Vérifiez les étiquettes déjà posées.`, "Renuméroter", { danger: true }))) return;
      await r.appliquerNumeros(id, changements); await aller("scelles-liste", { id, dit: `Numéros changés : ${montre.join(" ; ")}.` });
    }, "sec") : null, envoi.zone,
    el("div", { classe: "actions" }, bouton("supprimer-liste", "Supprimer cette liste", async () => {
      if (!l.scelles.length || (await demander(zone, partieQuelquePart((await r.trouver(id)) || l) ? "Supprimer cette liste du téléphone, avec ses photos ?" : "Cette liste n'a pas été entièrement envoyée. La supprimer quand même, avec ses photos ?", "Supprimer", { danger: true }))) { await r.supprimerListe(id); await aller("scelles"); }
    }, "danger")));
  if (arg?.dit) e.dire(arg.dit);
  await envoi.dessiner();
  return () => { quitte = true; envoi.arreter(); };
}

// arg : { liste, scelle, bilan }.
export async function ecranScelle(zone, { aller, surRetour }, arg) {
  const id = arg?.liste; let l = id && (await r.trouver(id));
  const trouver = () => l?.scelles.find(s => s.id === arg.scelle);
  if (!trouver()) return aller("scelles");
  r.retenir({ liste: id, scelle: arg.scelle });
  const s = trouver(), depart = s.numero, rang = l.scelles.findIndex(x => x.id === s.id), avant = l.scelles[rang - 1], e = etat(), eNumero = etat(), urls = new Map(), photos = el("div", { classe: "photos-liste" });
  let quitte = false;
  surRetour(() => aller("scelles-liste", id));
  const relire = async () => { l = (await r.trouver(id)) || l; };
  const titre = el("h1", { texte: nomScelle(s) });
  const AIDES = { description: { lignes: true, rows: 2 }, observations: { lignes: true, rows: 2 }, numero: {}, lieu: { placeholder: "Pièce, meuble, emplacement exact" }, personne: {}, date: {}, heure: {} };
  const cases = Object.fromEntries(CHAMPS.map(({ k, titre: t, type }) => {
    const n = champ("sc-" + k, t + (["personne", "observations"].includes(k) ? " (facultatif)" : ""), { value: s[k], ...(type ? { type } : { maxLength: LONGUEURS[k] }), ...AIDES[k] });
    n[1].addEventListener("input", () => { const v = n[1].value; r.corrigerBientot(id, s.id, { [k]: v }).catch(x => console.error(x)); if (k === "numero") { titre.textContent = nomScelle({ numero: v }); direNumero(v); } });
    return [k, n];
  }));
  function direNumero(v) {
    const autre = l.scelles.find(x => x.id !== s.id && x.numero.trim() && x.numero.trim().toLocaleUpperCase("fr") === v.trim().toLocaleUpperCase("fr"));
    if (autre) return eNumero.dire(`Un autre scellé de cette liste porte déjà le n° ${autre.numero.trim()}.`, true);
    if (!v.trim()) return eNumero.dire("Ce scellé n'a pas de numéro.", true);
    eNumero.dire(v.trim() === depart.trim() ? "" : `Numéro changé : ${depart.trim() || "sans numéro"} → ${v.trim()}. Les autres scellés gardent le leur.${envoyee(l) ? " Renvoyez la liste pour que le poste le sache." : ""}`);
  }
  // Un appui recopie le scellé précédent ; rien n'est recopié tout seul.
  const comme = (k, texte) => (avant?.[k].trim() ? bouton("comme-" + k, `${texte} : ${avant[k].trim().slice(0, 60)}`, async () => {
    const c = cases[k][1]; if (c.value.trim() && c.value.trim() !== avant[k].trim() && !(await demander(zone, `Remplacer « ${c.value.trim()} » par « ${avant[k].trim()} » ?`, "Remplacer"))) return;
    c.value = avant[k]; await r.corriger(id, s.id, { [k]: avant[k] });
  }, "lien") : null);

  // ---------- Photos ----------
  async function vignette(img, p) {
    if (!urls.has(p.id)) { const o = await r.lireImage(p.id, "v"); if (quitte || !o) return; if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(new Blob([o], { type: "image/jpeg" }))); }
    if (!quitte) img.src = urls.get(p.id);
  }
  function dessiner() {
    photos.replaceChildren(...photosDe(l, s.id).map((p, i) => {
      const img = el("img", { alt: `Photo ${i + 1} du scellé`, width: p.largeur, height: p.hauteur }); vignette(img, p).catch(x => console.error(x));
      return el("article", { classe: "photo-carte", "data-photo": p.id }, [img, bouton("supprimer-" + p.id, `Supprimer la photo ${i + 1}`, async () => {
        if (!(await demander(zone, `Supprimer la photo ${i + 1} de ce scellé ?`, "Supprimer", { danger: true }))) return;
        await r.supprimerPhoto(id, p.id); await relire(); dessiner();
      }, "danger")]);
    }));
  }
  const LIMITE = "Cette liste a atteint son nombre de photos : commencez-en une autre.";
  async function recevoir(fichiers) {
    if (!fichiers.length) return;
    e.dire("Enregistrement…");
    const b = await r.ajouterPhotos(id, s.id, fichiers, (n, t) => { if (t > 1) e.dire(`Enregistrement : ${n} sur ${t}…`); });
    if (quitte) return;
    await relire(); dessiner(); direAjout(e, b, LIMITE);
  }
  ajouter(zone, titre, ...cases.numero, eNumero, ...cases.description,
    el("div", { classe: "actions" }, [bouton("prendre", "Prendre une photo", async () => recevoir([await choisirFichier("image/*", { capture: "environment" })].filter(Boolean))), bouton("ajouter-photos", "Ajouter des photos", async () => recevoir(await choisirFichier("image/*", { plusieurs: true })), "sec")]), e, photos,
    ...cases.lieu, comme("lieu", "Même lieu"), ...cases.date, ...cases.heure, ...cases.personne, comme("personne", "Même personne"), ...cases.observations,
    el("p", { classe: "aide", texte: "Tout est gardé à mesure sur ce téléphone." }),
    el("div", { classe: "actions" }, [bouton("suivant", "Scellé suivant", async () => {
      await relire(); if (vide(l, trouver())) return e.dire("Décrivez d'abord ce scellé, ou prenez une photo.", true);
      const n = await r.creerScelle(id); if (!n) return e.dire(`Une liste s'arrête à ${MAX_SCELLES} scellés.`, true);
      await aller("scelle", { liste: id, scelle: n.id });
    }), bouton("voir-liste", "Voir la liste et l'envoyer", () => aller("scelles-liste", id), "sec"), bouton("supprimer-scelle", "Supprimer ce scellé", async () => {
      await relire(); const x = trouver(), n = photosDe(l, s.id).length;
      if (!vide(l, x) && !(await demander(zone, `Supprimer ${x.numero.trim() ? `le scellé n° ${x.numero.trim()}` : "ce scellé"}${n ? ` et ${n > 1 ? `ses ${n} photos` : "sa photo"}` : ""} ?`, "Supprimer", { danger: true }))) return;
      const suite = l.scelles.at(-1).id !== s.id;
      await r.supprimerScelle(id, s.id);
      await aller("scelles-liste", { id, dit: vide(l, x) ? "" : `${nomScelle(x)} supprimé.${suite ? " Les autres gardent leur numéro : « Renuméroter dans l'ordre » les remet à la suite, si vous le voulez." : ""}` });
    }, "danger")]));
  dessiner(); if (numerosEnDouble([s, ...l.scelles.filter(x => x.id !== s.id)]).length) direNumero(s.numero);
  if (arg.bilan) direAjout(e, arg.bilan, LIMITE);
  return () => { quitte = true; if (estOuvert()) r.oublierCourant(); urls.forEach(u => URL.revokeObjectURL(u)); };
}
