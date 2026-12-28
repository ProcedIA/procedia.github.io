// Photos de terrain sur le téléphone : une série par intervention, envoyée chiffrée au poste, puis effacée d'ici quand on le veut.
import { el, ajouter, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { choisirFichier } from "./fichiers.js";
import { positionActuelle } from "./cameras.js";
import * as notes from "./notes.js";
import * as r from "./photos-rangement.js";
import * as envoi from "./photos-envoi.js";
import { partieQuelquePart } from "./lots.js";
import { zoneEnvoi } from "./lots-ui.js";
import { titreNote } from "/js/terrain/notes.js";
import { LONGUEURS, pluriel, poidsLisible, quandPhoto, titreSerie } from "/js/terrain/photos.js";

export const lister = r.lister, reprendreEnAttente = r.reprendreEnAttente;
export const aEnvoyer = async () => (await r.lister()).filter(envoi.aEnvoyer);
const PEU_DE_PLACE = 200 * 1048576;
const MOTS = { capacite: "photos", quoi: "les photos", gardees: "D'ici là, vos photos sont gardées ici.", fiche: "La série", partie: "Toute la série est partie.", annule: "Envoi annulé. Ces photos restent à envoyer.",
  renvoyer: "Un lot manque sur le poste ? Renvoyez la série : ce qui est déjà arrivé n'est pas compté deux fois.",
  effacer: s => `Effacer cette série du téléphone ? Faites-le plutôt après avoir vérifié sur le poste que ${s.photos.length > 1 ? `les ${s.photos.length} photos sont arrivées` : "la photo est arrivée"}.` };

export function direAjout(e, b, limite = "Cette série est pleine : commencez-en une autre.") {
  const p = [];
  if (b.attente) return;
  if (b.plein) p.push("Plus assez de place sur ce téléphone : les photos suivantes n'ont pas été gardées. Libérez de la place, puis recommencez.");
  if (b.limite) p.push(limite);
  if (b.illisibles) p.push(`${pluriel(b.illisibles, "fichier")} illisible${b.illisibles > 1 ? "s" : ""} : ce n'est pas une photo reconnue.`);
  const rouge = p.length > 0;
  if (b.sansOriginal) p.push(`Original non gardé pour ${pluriel(b.sansOriginal, "photo")} (manque de place ou format) : la photo allégée est là.`);
  if (!rouge && b.ajoutees) p.unshift(`${pluriel(b.ajoutees, "photo")} ajoutée${b.ajoutees > 1 ? "s" : ""}.`);
  e.dire(p.join(" "), rouge);
}
export const etatEnvoi = s => {
  if (!s.photos.length && !s.scelles?.length) return "Vide";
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
  const e = etat(), urls = new Map(), liste = el("div", { classe: "photos-liste" }), poids = el("p", { classe: "aide", "data-ph": "poids" });
  let quitte = false;
  const { zone: zEnvoi, dessiner: dessinerEnvoi, bientot: envoiBientot, arreter } = zoneEnvoi({ zone, id, nom: "photos", rangement: r, envoi, mots: MOTS, actif: () => !quitte, supprimee: () => aller("photos") });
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
    await relire(); dessiner(); await dessinerEnvoi(); direAjout(e, b);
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

  ajouter(zone, el("h1", { texte: "Série de photos" }), tLieu, cLieu, tPv, cPv, choixNotes.length ? tNote : null, choixNotes.length ? cNote : null,
    el("label", { classe: "case", htmlFor: "ph-positions" }, [position, el("span", { texte: "Joindre la position des photos" })]),
    el("p", { classe: "aide", texte: "Sans cette case, la position ne part pas avec les photos allégées. Un original coché part tel que l'appareil l'a écrit." }),
    el("div", { classe: "actions" }, [bouton("prendre", "Prendre une photo", async () => recevoir([await choisirFichier("image/*", { capture: "environment" })].filter(Boolean), true)),
      bouton("ajouter-photos", "Ajouter des photos", async () => recevoir(await choisirFichier("image/*", { plusieurs: true }), false), "sec")]), e, poids, liste, zEnvoi,
    el("div", { classe: "actions" }, bouton("supprimer-serie", "Supprimer cette série", async () => {
      if (!s.photos.length || (await demander(zone, partieQuelquePart(s) ? "Supprimer cette série du téléphone ?" : "Cette série n'a pas été entièrement envoyée. La supprimer quand même ?", "Supprimer", { danger: true }))) { await r.supprimerSerie(id); await aller("photos"); }
    }, "danger")));
  dessiner(); await dessinerEnvoi();
  if (arg?.bilan) direAjout(e, arg.bilan);
  return () => { quitte = true; arreter(); urls.forEach(u => URL.revokeObjectURL(u)); };
}
