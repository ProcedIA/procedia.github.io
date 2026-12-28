// Photos de terrain sur le téléphone : une série par intervention, envoyée chiffrée au poste, puis effacée d'ici quand on le veut.
import { el, ajouter, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { accepte, pourquoiPas } from "./liaison.js";
import { choixDestination } from "./ordinateurs.js";
import { choisirFichier, partager } from "./fichiers.js";
import { RETOURS } from "./envois.js";
import { reglage } from "./internet.js";
import { positionActuelle } from "./cameras.js";
import * as notes from "./notes.js";
import * as r from "./photos-rangement.js";
import { planifier, restants, commencer, noterLots, fichierLot, envoyerParInternet, estPartie, partieQuelquePart, aEnvoyer as serieAEnvoyer } from "./photos-envoi.js";
import { message } from "/js/terrain/internet.js";
import { titreNote } from "/js/terrain/notes.js";
import { LONGUEURS, pluriel, poidsLisible, quandPhoto, titreSerie } from "/js/terrain/photos.js";

export const lister = r.lister, reprendreEnAttente = r.reprendreEnAttente;
export const aEnvoyer = async () => (await r.lister()).filter(serieAEnvoyer);
const PEU_DE_PLACE = 200 * 1048576, ENSEMBLE = 40 * 1048576;

function dire(e, b) {
  const p = [];
  if (b.attente) return;
  if (b.plein) p.push("Plus assez de place sur ce téléphone : les photos suivantes n'ont pas été gardées. Libérez de la place, puis recommencez.");
  if (b.limite) p.push("Cette série est pleine : commencez-en une autre.");
  if (b.illisibles) p.push(`${pluriel(b.illisibles, "fichier")} illisible${b.illisibles > 1 ? "s" : ""} : ce n'est pas une photo reconnue.`);
  const rouge = p.length > 0;
  if (b.sansOriginal) p.push(`Original non gardé pour ${pluriel(b.sansOriginal, "photo")} (manque de place ou format) : la photo allégée est là.`);
  if (!rouge && b.ajoutees) p.unshift(`${pluriel(b.ajoutees, "photo")} ajoutée${b.ajoutees > 1 ? "s" : ""}.`);
  e.dire(p.join(" "), rouge);
}
const etatEnvoi = s => {
  if (!s.photos.length) return "Vide";
  if (partieQuelquePart(s)) return `Envoyée le ${dateFr(Object.values(s.envois).filter(e => e.complet === s.modifie).map(e => e.quand).sort().at(-1), true)}`;
  const plan = Object.values(s.envois).find(e => e.plan?.modifie === s.modifie && e.plan.faits.length)?.plan;
  return plan ? `Envoi commencé : ${plan.faits.length} lot${plan.faits.length > 1 ? "s" : ""} sur ${plan.lots.length}` : Object.keys(s.envois).length ? "Modifiée depuis l'envoi" : "À envoyer au poste";
};

export async function ecranPhotos(zone, { aller }) {
  await r.nettoyer().catch(x => console.error(x));
  const l = (await r.lister()).sort((a, b) => b.cree.localeCompare(a.cree)), parties = l.filter(partieQuelquePart), libre = await r.placeLibre();
  const ligne = s => {
    const b = el("button", { type: "button", classe: "tuile", "data-serie": s.id }, [el("b", { texte: titreSerie(s) }), el("small", { texte: [pluriel(s.photos.length, "photo"), poidsLisible(r.poidsGarde(s)), s.pv && s.lieu && "PV " + s.pv, dateFr(s.cree)].filter(Boolean).join(" · ") }), el("small", { texte: etatEnvoi(s) })]);
    b.addEventListener("click", () => aller("photos-serie", s.id)); return b;
  };
  ajouter(zone, el("h1", { texte: "Photos de terrain" }), el("p", { classe: "aide", texte: "Une série par intervention. Les photos restent chiffrées ici, puis partent vers votre poste." }),
    el("div", { classe: "actions" }, bouton("nouvelle-serie", "Nouvelle série", async () => aller("photos-serie", (await r.creer()).id))),
    l.length ? el("p", { classe: "aide", "data-ph": "total", texte: `Sur ce téléphone : ${poidsLisible(l.reduce((n, s) => n + r.poidsGarde(s), 0))}, originaux compris.` }) : null,
    libre < PEU_DE_PLACE ? el("p", { classe: "alerte", "data-ph": "place", texte: `Il ne reste qu'environ ${poidsLisible(libre)} pour cette application. Envoyez puis effacez d'anciennes séries.` }) : null,
    l.length ? el("div", { classe: "tuiles" }, l.map(ligne)) : el("p", { texte: "Aucune photo sur ce téléphone." }),
    parties.length ? bouton("effacer-parties", `Effacer les séries envoyées (${parties.length})`, async () => {
      if (await demander(zone, "Effacer du téléphone les séries déjà envoyées ? Vérifiez d'abord sur le poste que toutes les photos sont arrivées.", "Effacer", { danger: true })) { for (const s of parties) await r.supprimerSerie(s.id); await aller("photos"); }
    }, "sec") : null);
}

// arg : numéro de la série, ou { id, bilan } après une reprise de photos prises pendant le verrouillage.
export async function ecranSerie(zone, { aller }, arg) {
  const id = arg?.id || arg;
  let s = await r.trouver(id);
  if (!s) return aller("photos");
  const e = etat(), eEnvoi = etat(), urls = new Map(), liste = el("div", { classe: "photos-liste" }), poids = el("p", { classe: "aide", "data-ph": "poids" }), zEnvoi = el("section", { "data-ph": "envoi" });
  let quitte = false, occupe = false, tour = 0;
  const relire = async () => { s = (await r.trouver(id)) || s; };
  // ---------- La série ----------
  const saisie = (k, titre, max, props = {}) => {
    const n = champ("ph-" + k, titre, { maxLength: max, value: s[k] || "", ...props });
    n[1].addEventListener("input", () => { const v = n[1].value; r.changerBientot(id, x => ({ ...x, [k]: v })).then(envoiBientot).catch(x => console.error(x)); }); return n;
  };
  const [tLieu, cLieu] = saisie("lieu", "Lieu", LONGUEURS.lieu), [tPv, cPv] = saisie("pv", "N° de PV (facultatif)", LONGUEURS.pv, { placeholder: "code unité / n° / année" });
  const toutes = await notes.lister(), choixNotes = toutes.sort((a, b) => b.cree.localeCompare(a.cree)).map(n => [n.id, titreNote(n)]);
  if (s.note && !toutes.some(n => n.id === s.note.id)) choixNotes.push([s.note.id, s.note.titre]);
  const [tNote, cNote] = champ("ph-note", "Note de terrain liée (facultatif)", { options: [["", "Aucune"], ...choixNotes] }); cNote.value = s.note?.id || "";
  cNote.addEventListener("change", async () => {
    const n = toutes.find(x => x.id === cNote.value), choisi = cNote.value ? { id: cNote.value, titre: (n ? titreNote(n) : s.note.titre).slice(0, 200) } : null;
    // Le lieu et le n° de PV de la note ne remplissent que des cases vides.
    if (n && !cPv.value.trim()) cPv.value = n.pv; if (n?.valeurs.lieu && !cLieu.value.trim()) cLieu.value = n.valeurs.lieu.slice(0, LONGUEURS.lieu);
    await r.changer(id, x => ({ ...x, note: choisi, pv: cPv.value, lieu: cLieu.value })); await dessinerEnvoi();
  });
  const position = el("input", { type: "checkbox", id: "ph-positions", checked: s.positions });
  position.addEventListener("change", async () => { await r.changer(id, x => ({ ...x, positions: position.checked })); await dessinerEnvoi(); });

  // ---------- Ajout ----------
  async function recevoir(fichiers, prises) {
    if (!fichiers.length) return;
    e.dire("Enregistrement…");
    const pos = prises && position.checked ? await positionActuelle().then(p => ({ lat: p.lat, lon: p.lon }), () => null) : null;
    const b = await r.ajouter(id, fichiers, { position: pos, suivi: (n, t) => { if (t > 1) e.dire(`Enregistrement : ${n} sur ${t}…`); } });
    if (quitte) return;
    await relire(); dessiner(); await dessinerEnvoi(); dire(e, b);
  }
  // ---------- Photos ----------
  async function vignette(img, p) {
    if (!urls.has(p.id)) { const o = await r.lireImage(p.id, "v"); if (quitte) return; if (!o) return; if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(new Blob([o], { type: "image/jpeg" }))); }
    if (!quitte) img.src = urls.get(p.id);
  }
  function peser() {
    const inutiles = r.originauxInutiles(s);
    poids.replaceChildren(`${pluriel(s.photos.length, "photo")} · à envoyer : ${poidsLisible(r.poidsEnvoi(s))} · sur ce téléphone : ${poidsLisible(r.poidsGarde(s))}. `);
    if (inutiles) poids.append(bouton("retirer-originaux", `Libérer ${poidsLisible(inutiles)}`, async () => {
      if (!(await demander(zone, "Effacer les originaux que vous n'avez pas cochés ? Les photos allégées restent.", "Effacer", { danger: true }))) return;
      await r.retirerOriginaux(id); await relire(); dessiner();
    }, "lien"));
  }
  function carte(p, i) {
    const img = el("img", { alt: `Photo ${i + 1}`, width: p.largeur, height: p.hauteur }), [tl, cl] = champ("ph-l-" + p.id, "Légende", { maxLength: LONGUEURS.legende, value: p.legende });
    vignette(img, p).catch(x => console.error(x));
    cl.addEventListener("input", () => { const v = cl.value; r.changerBientot(id, x => ({ ...x, photos: x.photos.map(y => (y.id === p.id ? { ...y, legende: v } : y)) })).then(envoiBientot).catch(x => console.error(x)); });
    const o = el("input", { type: "checkbox", id: "ph-o-" + p.id, checked: p.original, disabled: !p.o });
    o.addEventListener("change", async () => { await r.changer(id, x => ({ ...x, photos: x.photos.map(y => (y.id === p.id ? { ...y, original: o.checked } : y)) })); await relire(); peser(); await dessinerEnvoi(); });
    const bouger = (nom, texte, titre, de, fin) => { const b = bouton(nom + p.id, texte, async () => { await r.deplacer(id, p.id, de); await relire(); dessiner(); await dessinerEnvoi(); }, "sec"); b.setAttribute("aria-label", titre); b.classList.toggle("absent", fin); return b; };
    return el("article", { classe: "photo-carte", "data-photo": p.id }, [el("h3", { texte: `Photo ${i + 1}` }), img, el("small", { texte: `Prise le ${quandPhoto(p)}` }), tl, cl,
      el("label", { classe: "case", htmlFor: o.id }, [o, el("span", { texte: p.o ? `Envoyer aussi l'original (${poidsLisible(p.o.octets)})${p.gps ? ", qui contient sa position" : ""}` : "Original non gardé" })]),
      el("div", { classe: "photo-boutons" }, [bouger("monter-", "↑", "Avancer cette photo", -1, !i), bouger("descendre-", "↓", "Reculer cette photo", 1, i === s.photos.length - 1),
        bouton("supprimer-" + p.id, "Supprimer", async () => { if (!(await demander(zone, `Supprimer la photo ${i + 1} de ce téléphone ?`, "Supprimer", { danger: true }))) return; await r.supprimerPhoto(id, p.id); await relire(); dessiner(); await dessinerEnvoi(); }, "danger")])]);
  }
  function dessiner() { liste.replaceChildren(...s.photos.map(carte)); peser(); }

  // ---------- Envoi ----------
  let minuteur = null;
  const envoiBientot = () => { clearTimeout(minuteur); minuteur = setTimeout(() => { if (!quitte && !occupe) relire().then(dessinerEnvoi).catch(x => console.error(x)); }, 500); };
  async function apresEnvoi() {
    await relire(); if (quitte) return;
    if (!estPartie(s, choix.vers.id)) return dessinerEnvoi();
    await dessinerEnvoi();
    eEnvoi.dire("Toute la série est partie.");
    if (await demander(zone, `Effacer cette série du téléphone ? Faites-le plutôt après avoir vérifié sur le poste que ${s.photos.length > 1 ? `les ${s.photos.length} photos sont arrivées` : "la photo est arrivée"}.`, "Effacer", { danger: true, non: "Garder" })) { await r.supprimerSerie(id); await aller("photos"); }
  }
  let choix = null;
  async function dessinerEnvoi() {
    if (occupe) return;
    const moi = ++tour; await relire();
    const c = await choixDestination(dessinerEnvoi), recoit = await accepte("photos", c.vers), net = await reglage(), z = [];
    if (moi !== tour || quitte) return;
    choix = c;
    if (!s.photos.length) return zEnvoi.replaceChildren();
    z.push(el("h2", { texte: c.plusieurs ? "Envoyer à un ordinateur" : "Envoyer au poste" }), ...c.vue);
    if (!recoit) {
      z.push(el("p", { classe: "alerte", "data-ph": "ancien", texte: (await pourquoiPas("les photos", c.vers)) + " D'ici là, vos photos sont gardées ici." }));
      return zEnvoi.replaceChildren(...z);
    }
    if (estPartie(s, c.vers.id)) {
      z.push(el("p", { classe: "info", texte: `Envoyée le ${dateFr(s.envois[c.vers.id].quand, true)}. Un lot manque sur le poste ? Renvoyez la série : ce qui est déjà arrivé n'est pas compté deux fois.` }), eEnvoi,
        el("div", { classe: "actions" }, bouton("renvoyer", "Tout renvoyer", async () => { await r.noterEnvoi(id, c.vers.id, () => undefined); await dessinerEnvoi(); }, "sec")));
      return zEnvoi.replaceChildren(...z);
    }
    const plan = planifier(s, c.vers.id), reste = restants(plan), total = plan.lots.length, entame = plan.faits.length > 0;
    z.push(el("p", { classe: "aide", "data-ph": "lots", texte: `${entame ? `Envoi commencé : ${plan.faits.length} sur ${total}. Il reste ${pluriel(reste.length, "lot")}` : `La série part en ${pluriel(total, "lot")}`}, chiffré${reste.length > 1 ? "s" : ""} pour ${c.plusieurs ? "l'ordinateur choisi" : "votre poste"}. Une coupure ne fait refaire que le lot en cours.` }), eEnvoi);
    if (net) z.push(el("div", { classe: "actions" }, bouton("photos-internet", entame ? "Reprendre l'envoi par internet" : "Envoyer par internet", async () => {
      occupe = true; let erreur = null;
      try { await envoyerParInternet(id, c.vers, (n, t) => { if (!quitte) eEnvoi.dire(`Envoi du lot ${n} sur ${t}… Gardez l'application ouverte.`); }); } catch (x) { console.error(x); erreur = x; }
      occupe = false; if (quitte) return;
      if (!erreur) return apresEnvoi();
      await dessinerEnvoi(); eEnvoi.dire(`${message(erreur)} Ce qui est déjà parti est noté : appuyez sur « Reprendre » pour la suite.`, true);
    })));
    // Par fichier : préparé d'avance, un téléphone refuse un partage lancé trop longtemps après l'appui.
    const n = reste[0]; let pret = null;
    const zFichier = el("div"), b = bouton("photos-fichier", total > 1 ? `Partager le lot ${n} sur ${total}` : "Partager le fichier", async () => {
      let f; try { f = await (pret ||= fichierLot(s, plan, n, c.vers)); } catch (x) { console.error(x); return eEnvoi.dire("Le fichier n'a pas pu être préparé.", true); }
      await partagerLots([f], [n]);
    }, net ? "sec" : "");
    async function partagerLots(fichiers, numeros) {
      const note = commencer(s, c.vers.id, plan); note.catch(x => console.error(x));   // sans attendre : le partage suit l'appui
      const res = await partager(fichiers.length > 1 ? fichiers : fichiers[0]); await note;
      if (res === "annule") return eEnvoi.dire("Envoi annulé. Ces photos restent à envoyer.");
      eEnvoi.dire(RETOURS[res]);
      if (await demander(zone, fichiers.length > 1 ? "Les fichiers sont-ils bien partis ?" : "Le fichier est-il bien parti ?", "Oui")) { await noterLots(id, c.vers.id, plan, numeros); eEnvoi.dire(""); await apresEnvoi(); }
    }
    zFichier.append(el("p", { classe: "aide", texte: net ? "Ou par fichier (courriel, AirDrop, partage à proximité) :" : "Par courriel, AirDrop ou partage à proximité. Chaque lot tient dans un courriel." }), el("div", { classe: "actions" }, b));
    // Tous ensemble : pour AirDrop ou le partage à proximité, trop lourd pour un courriel. À préparer d'abord, puis à partager.
    const lourd = reste.reduce((t, k) => t + plan.lots[k - 1].reduce((m, x) => m + x.fin - x.debut, 0), 0);
    if (reste.length > 1 && lourd <= ENSEMBLE) zFichier.append(bouton("photos-ensemble", `Partager les ${reste.length} lots ensemble (sans courriel)`, async x => {
      if (!x.prets) { eEnvoi.dire("Préparation…"); const cache = {}, l = []; for (const k of reste) l.push(await fichierLot(s, plan, k, c.vers, cache)); if (quitte) return; x.prets = l; x.textContent = `Les ${reste.length} lots sont prêts : les partager`; return eEnvoi.dire(""); }
      await partagerLots(x.prets, reste);
    }, "sec"));
    z.push(zFichier); zEnvoi.replaceChildren(...z);
    if (!net) { pret = fichierLot(s, plan, n, c.vers); pret.catch(() => { pret = null; }); }
  }

  ajouter(zone, el("h1", { texte: "Série de photos" }), tLieu, cLieu, tPv, cPv, choixNotes.length ? tNote : null, choixNotes.length ? cNote : null,
    el("label", { classe: "case", htmlFor: "ph-positions" }, [position, el("span", { texte: "Joindre la position des photos" })]),
    el("p", { classe: "aide", texte: "Sans cette case, la position ne part pas avec les photos allégées. Un original coché part tel que l'appareil l'a écrit." }),
    el("div", { classe: "actions" }, [bouton("prendre", "Prendre une photo", async () => recevoir([await choisirFichier("image/*", { capture: "environment" })].filter(Boolean), true)),
      bouton("ajouter-photos", "Ajouter des photos", async () => recevoir(await choisirFichier("image/*", { plusieurs: true }), false), "sec")]), e, poids, liste, zEnvoi,
    el("div", { classe: "actions" }, bouton("supprimer-serie", "Supprimer cette série", async () => {
      if (!s.photos.length || (await demander(zone, partieQuelquePart(s) ? "Supprimer cette série du téléphone ?" : "Cette série n'a pas été entièrement envoyée. La supprimer quand même ?", "Supprimer", { danger: true }))) { await r.supprimerSerie(id); await aller("photos"); }
    }, "danger")));
  dessiner(); await dessinerEnvoi();
  if (arg?.bilan) dire(e, arg.bilan);
  return () => { quitte = true; clearTimeout(minuteur); urls.forEach(u => URL.revokeObjectURL(u)); };
}
