// Onglet « Fiche de surveillance » : les champs à gauche, la fiche à droite, photo en encart d'identité.
import { el, champs } from "./registre-ecran.js";
import { valeursSurveillance } from "./registre.js";

const BLANC = "________________", MAX = 600;
// Photo ramenée à 600 px au plus (ou à la taille demandée), en JPEG : légère dans le coffre et dans le document.
export async function preparerPhoto(fichier, max = MAX) {
  let image;
  try { image = await createImageBitmap(fichier, { imageOrientation: "from-image" }); } catch { throw new Error("photo"); }
  const r = Math.min(1, max / Math.max(image.width, image.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(image.width * r)); c.height = Math.max(1, Math.round(image.height * r));
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(image, 0, 0, c.width, c.height); image.close?.();
  return { donnees: c.toDataURL("image/jpeg", 0.85), largeur: c.width, hauteur: c.height };
}

// choisirFichier : sur le téléphone, son propre sélecteur (l'appareil photo ne verrouille pas l'application) ; ici : où la photo est gardée.
export function monterSurveillance(zone, { fiche: f, change = () => {}, enregistrer = async () => "", choisirFichier = null, ici = "ce poste" }) {
  const feuille = el("div", { classe: "gav-page gav-fiche", "data-gav": "fiche-surveillance", "aria-label": "Aperçu de la fiche de surveillance" }), etat = el("p", { classe: "duree", role: "status", "data-gav": "etat-surveillance" });
  const vue = el("div", { classe: "gav-photo-vue" }), dit = el("p", { classe: "aide", role: "status", "data-gav": "dit-photo" });
  function suivre() {
    const v = valeursSurveillance(f), l = (t, k) => el("p", {}, [t, el("span", { classe: v[k] ? "rempli" : "blanc", texte: v[k] || BLANC })]), quand = () => el("span", { classe: "blanc", texte: "____/____/______ , ____ h ____" });
    const photo = f.photo ? el("img", { classe: "gav-encart", src: f.photo.donnees, alt: "Photo de la personne gardée à vue" }) : null;
    feuille.replaceChildren(el("h4", { texte: "FICHE DE SURVEILLANCE GARDE A VUE" }), el("div", { classe: "gav-identite" }, [photo, el("p", { classe: "souligne", texte: "Personne gardée à vue :" }), l("Nom : ", "NOM"), l("Prénom : ", "PRENOM"), l("Age : ", "AGE"), l("OBSERVATIONS PARTICULIÈRES : ", "OBSERVATIONS")]),
      el("p", { classe: "souligne", texte: "Références" }), l("Registre GAV/IPM : ", "REGISTRE"), l("Procédure : ", "PROCEDURE"), l("Motif du placement en GAV/IPM : ", "MOTIF"), l("Date et heure du placement en GAV/IPM : ", "PLACEMENT"),
      el("p", {}, ["Nom OPJ : ", el("span", { classe: v.OPJ ? "rempli" : "blanc", texte: v.OPJ || BLANC }), " Téléphone : ", el("span", { classe: v.OPJ_TEL ? "rempli" : "blanc", texte: v.OPJ_TEL || "___/___/___/___/___" })]),
      el("p", {}, ["Nom enquêteurs : ", el("span", { classe: v.ENQUETEURS ? "rempli" : "blanc", texte: v.ENQUETEURS || BLANC }), " Téléphone : ", el("span", { classe: v.ENQ_TEL ? "rempli" : "blanc", texte: v.ENQ_TEL || "___/___/___/___/___" })]), l("Date et heure d'entrée en chambre de sûreté : ", "CHAMBRE"),
      el("div", { classe: "ip-defile" }, el("table", { classe: "gav-visites" }, [el("tr", {}, ["DATE ET HEURES DE VISITE", "NOM DU MILITAIRE", "SIGNATURE"].map(t => el("th", { texte: t }))), ...Array.from({ length: 7 }, () => el("tr", {}, [el("td", {}, quand()), el("td"), el("td")]))])),
      el("p", { classe: "gav-fin" }, [el("span", { texte: "Date et heure fin GAV :" }), el("b", { texte: "ÉMARGEMENT OPJ" })]), el("p", {}, el("span", { classe: v.FIN ? "rempli" : "blanc", texte: v.FIN || "____/____/______ , ____ h ____" })));
    vue.replaceChildren(f.photo ? el("img", { src: f.photo.donnees, alt: "Photo choisie" }) : el("span", { classe: "aide", texte: "Aucune photo." }));
    retirer.hidden = !f.photo;
  }
  const note = () => { etat.textContent = ""; suivre(); change(f); }, { champ, groupe } = champs(f, note);
  const lirePhoto = async x => {
    if (!x) return; dit.textContent = "Lecture de la photo…";
    try { f.photo = await preparerPhoto(x); dit.textContent = `Photo ajoutée. Elle reste chiffrée sur ${ici}, avec la fiche.`; note(); } catch { dit.textContent = "Cette image n'a pas pu être lue. Essayez une photo en JPEG ou en PNG."; }
  };
  const choisir = el("input", { type: "file", accept: "image/*", hidden: true, "data-gav": "fichier-photo", onchange: async e => { const x = e.target.files[0]; e.target.value = ""; await lirePhoto(x); } });
  const retirer = el("button", { type: "button", classe: "btn sec", texte: "Retirer la photo", "data-gav": "retirer-photo", onclick: () => { f.photo = null; dit.textContent = "Photo retirée."; note(); } });
  zone.classList.add("gav");
  zone.replaceChildren(el("div", { classe: "gav-registre" }, [
    el("div", { classe: "gav-cote" }, [
      el("fieldset", { classe: "gav-groupe" }, [el("legend", { texte: "Photo d'identité" }), el("div", { classe: "gav-photo" }, [vue, el("div", { classe: "actions" }, [el("button", { type: "button", classe: "btn sec", texte: "Choisir une photo", "data-gav": "photo", onclick: async () => (choisirFichier ? lirePhoto(await choisirFichier()) : choisir.click()) }), retirer, choisir])]), dit]),
      groupe("Personne gardée à vue", [champ("nom", "Nom", { maxLength: 100 }), champ("prenom", "Prénom", { maxLength: 100 }), champ("neLe", "Date de naissance (pour l'âge)", { maxLength: 20, placeholder: "JJ/MM/AAAA" }), champ("particularites", "Observations particulières", { rows: 2, maxLength: 600, large: true, placeholder: "ex. traitement médical, régime, comportement" })]),
      groupe("Références", [champ("numero", "Registre GAV/IPM", { maxLength: 100 }), champ("una", "Procédure (UNA)", { maxLength: 60 }), champ("motif", "Motif du placement", { maxLength: 300, large: true, placeholder: "vide : repris de la qualification du registre" }), champ("debutJour", "Date du placement", { type: "date" }), champ("debutHeure", "Heure du placement", { type: "time" })]),
      groupe("Contacts", [champ("opj", "Nom de l'OPJ", { maxLength: 200 }), champ("opjTel", "Téléphone de l'OPJ", { maxLength: 40, inputMode: "tel" }), champ("enqueteurs", "Nom des enquêteurs", { maxLength: 300 }), champ("enqTel", "Téléphone des enquêteurs", { maxLength: 40, inputMode: "tel" })]),
      groupe("Chambre de sûreté et fin", [champ("chambreJour", "Entrée en chambre de sûreté : date", { type: "date" }), champ("chambreHeure", "Entrée en chambre de sûreté : heure", { type: "time" }), champ("finJour", "Fin de la garde à vue : date", { type: "date" }), champ("finHeure", "Fin de la garde à vue : heure", { type: "time" })]),
      el("p", { classe: "aide", texte: "Les visites se notent à la main sur la feuille imprimée. Une case vide garde ses pointillés." }),
      el("div", { classe: "actions" }, el("button", { type: "button", classe: "btn", texte: "Enregistrer la fiche (.odt)", "data-gav": "surveillance-odt", onclick: async e => { e.target.disabled = true; etat.textContent = "Préparation…"; try { etat.textContent = await enregistrer(f); } catch (x) { console.error(x); etat.textContent = x?.message === "gabarit" ? "Le modèle du document est introuvable : le document n'a pas pu être fabriqué." : "Le document n'a pas pu être fabriqué."; } finally { e.target.disabled = false; } } })), etat]),
    el("div", { classe: "gav-apercu-registre" }, feuille)]));
  suivre();
}
