// Outils › Garde à vue : une fiche par personne gardée à vue (coffre, clé « gav-fiches »), avec ses onglets Registre, Fiche de surveillance et Message.
import { lire, ecrire, effacer } from "../stockage.js";
import { texteMessage, controlerMessage, estVide } from "./message.js";
import { monterMessage } from "./formulaire.js";
import { nouvelleFiche, controlerFiche, nomComplet, accorder, deroulement, procedureDe, nomFichier, nomFichierSurveillance } from "./registre.js";
import { monterSurveillance } from "./surveillance-ecran.js";
import * as surveillance from "./surveillance-odt.js";
import { monterRegistre } from "./registre-ecran.js";
import { chargerGabarit, registreOdt } from "./registre-odt.js";

let fiches = [], ouverte = "", onglet = "registre", minuteur = null, ecran = null;
const sauver = () => { clearTimeout(minuteur); minuteur = null; return ecrire("gav-fiches", { liste: fiches }); };
const sauverBientot = () => { clearTimeout(minuteur); minuteur = setTimeout(() => sauver().catch(e => console.error(e)), 400); };
export async function chargerGav() {
  const v = await lire("gav-fiches").catch(() => null);
  fiches = Array.isArray(v?.liste) ? v.liste.slice(0, 200).map(controlerFiche) : [];
  // Avant la 2.19.0, un seul message était gardé : il devient la première fiche.
  const ancien = await lire("gav-message").catch(() => null);
  if (ancien) { const m = controlerMessage(ancien.saisie); if (!estVide(m)) { const f = nouvelleFiche(); f.message = m; fiches.unshift(accorder(f)); await sauver(); } await effacer("gav-message").catch(() => {}); }
  if (!fiches.some(f => f.id === ouverte)) ouverte = "";
  ecran?.afficher();
}
export const fichesGav = () => fiches;
// Gardes à vue reçues du téléphone : la fiche reçue remplace celle de même numéro, les autres s'ajoutent en tête.
export async function rangerGav(liste) {
  const recues = liste.map(controlerFiche).map(accorder), ids = new Set(recues.map(f => f.id));
  fiches = [...recues, ...fiches.filter(f => !ids.has(f.id))].slice(0, 200); await sauver(); ecran?.afficher();
  return recues.length;
}

const el = (tag, props = {}, enfants = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v; else if (/^(data|aria)-/.test(k)) e.setAttribute(k, v); else e[k] = v; }
  for (const c of [].concat(enfants)) if (c != null) e.append(c);
  return e;
};
const jourFr = j => (j ? j.split("-").reverse().join("/") : "");

// Sur le téléphone : gabarits venus du pack, documents livrés par la feuille de partage (livrer), pied sous la liste (envoi au poste).
export function brancherGav(zone, { copier = t => navigator.clipboard.writeText(t), confirmer = q => window.confirm(q), enregistrer = async () => [], telecharger = () => {},
  gabarits = { registre: chargerGabarit, surveillance: surveillance.chargerGabarit }, livrer = null, pied = () => null, choisirFichier = null, ici = "ce poste" } = {}) {
  const b = (nom, texte, fn, classe = "btn sec") => el("button", { type: "button", classe, texte, onclick: fn, "data-gav": nom });
  async function produire(f, quoi = "registre") {
    const blob = quoi === "registre" ? registreOdt(await gabarits.registre(), f) : surveillance.surveillanceOdt(await gabarits.surveillance(), f), doc = { nom: quoi === "registre" ? nomFichier(f) : nomFichierSurveillance(f), blob }, p = procedureDe(f.una);
    if (livrer) return livrer(doc, quoi);
    const ecrit = p ? (await enregistrer([doc], p).catch(() => []))[0] : false;
    if (!ecrit) telecharger(doc.nom, blob, blob.type);
    return `${quoi === "registre" ? "Registre enregistré" : "Fiche de surveillance enregistrée"} ${ecrit ? "dans le dossier de la procédure" : "dans vos téléchargements"} : ${doc.nom}. Il se relit et se modifie dans LibreOffice.`;
  }
  function liste() {
    const nouvelle = b("nouvelle", "+ Nouvelle garde à vue", async () => { const f = nouvelleFiche(fiches[0]); fiches.unshift(f); ouverte = f.id; onglet = "registre"; await sauver(); afficher(); window.scrollTo(0, 0); }, "btn");
    zone.replaceChildren(el("div", { classe: "gav" }, [el("div", { classe: "actions" }, nouvelle),
      fiches.length ? el("ul", { classe: "gav-liste" }, fiches.map(f => {
        const d = deroulement(f), debut = jourFr(f.debutJour) + (f.debutHeure ? " à " + f.debutHeure : "");
        return el("li", { "data-fiche": f.id }, [el("div", {}, [el("b", { texte: nomComplet(f) || f.message.personne || "Personne à préciser" }), el("span", { classe: "aide", texte: [debut && "début le " + debut, f.finJour ? "terminée" : "en cours", `${f.periodes.length} ligne${f.periodes.length > 1 ? "s" : ""}`, d.alertes.length && `${d.alertes.length} point${d.alertes.length > 1 ? "s" : ""} à vérifier`].filter(Boolean).join(" · ") })]),
          el("div", { classe: "gav-boutons" }, [b("ouvrir", "Ouvrir", () => { ouverte = f.id; afficher(); window.scrollTo(0, 0); }, "btn"), b("effacer", "Supprimer", async () => { if (!confirmer(`Supprimer la garde à vue de ${nomComplet(f) || "cette personne"} ? Le message et le registre seront effacés.`)) return; fiches = fiches.filter(x => x !== f); await sauver(); afficher(); })])]);
      })) : el("p", { classe: "aide", texte: "Aucune garde à vue en cours. Chaque personne a sa fiche : message de placement et registre." }), pied(fiches)]));
  }
  function fiche(f) {
    accorder(f);
    const corps = el("div"), onglets = [["registre", "Registre"], ["surveillance", "Fiche de surveillance"], ["message", "Message"]];
    const tete = el("div", { classe: "base-tete" }, [el("h2", { texte: nomComplet(f) || f.message.personne || "Nouvelle garde à vue" }), b("liste", "← Gardés à vue", () => { ouverte = ""; afficher(); })]);
    const barre = el("div", { classe: "ip-onglets", role: "tablist" }, onglets.map(([k, t]) => el("button", { type: "button", role: "tab", texte: t, "aria-selected": String(onglet === k), "data-onglet": k, onclick: () => { onglet = k; afficher(); } })));
    const garder = () => { tete.querySelector("h2").textContent = nomComplet(f) || f.message.personne || "Nouvelle garde à vue"; sauverBientot(); };
    if (onglet === "message") {
      const dit = el("p", { classe: "duree", role: "status", "data-gav": "etat" });
      monterMessage(corps, { saisie: f.message, change: () => { dit.textContent = ""; garder(); }, boutons: [b("copier", "Copier le message", async () => { try { await copier(texteMessage(f.message)); dit.textContent = "Message copié : collez-le dans votre messagerie."; } catch { dit.textContent = "Copie impossible : sélectionnez le texte ci-dessus."; } }, "btn")] });
      corps.append(dit);
    } else if (onglet === "surveillance") monterSurveillance(corps, { fiche: f, change: garder, choisirFichier, ici, enregistrer: async x => { await sauver(); return produire(x, "surveillance"); } });
    else monterRegistre(corps, { fiche: f, change: garder, enregistrer: async x => { await sauver(); return produire(x); } });
    zone.replaceChildren(tete, barre, corps);
  }
  function afficher() { const f = fiches.find(x => x.id === ouverte); if (f) fiche(f); else liste(); }
  ecran = { afficher }; afficher();
  return { fermer: () => { ecran = null; } };
}
