// Outils › Garde à vue : une fiche par personne gardée à vue (coffre, clé « gav-fiches »), avec ses heures clés et ses onglets Registre, Fiche de surveillance et Message.
import { texteMessage } from "./message.js";
import { monterMessage } from "./formulaire.js";
import { nomComplet, accorder, deroulement, procedureDe, nomFichier, nomFichierSurveillance } from "./registre.js";
import { monterSurveillance } from "./surveillance-ecran.js";
import * as surveillance from "./surveillance-odt.js";
import { monterRegistre } from "./registre-ecran.js";
import { resteDeListe, monterBandeau, monterHeures } from "./heures-ecran.js";
import { chargerGabarit, registreOdt } from "./registre-odt.js";
import { fichesGav, sauver, sauverBientot, ajouterFiche, supprimerFiche, surChangement } from "./donnees.js";
export { chargerGav, fichesGav } from "./donnees.js";

let ouverte = "", onglet = "registre";

const el = (tag, props = {}, enfants = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v; else if (/^(data|aria)-/.test(k)) e.setAttribute(k, v); else e[k] = v; }
  for (const c of [].concat(enfants)) if (c != null) e.append(c);
  return e;
};
const jourFr = j => (j ? j.split("-").reverse().join("/") : "");

// Sur le téléphone : gabarits venus du pack, documents livrés par la feuille de partage (livrer), pied sous la liste (envoi au poste).
export function brancherGav(zone, { copier = t => navigator.clipboard.writeText(t), confirmer = q => window.confirm(q), enregistrer = async () => [], telecharger = () => {},
  gabarits = { registre: chargerGabarit, surveillance: surveillance.chargerGabarit }, livrer = null, pied = () => null, choisirFichier = null, ici = "ce poste", maintenant = () => new Date() } = {}) {
  let suivis = [];   // ce qui change avec le temps à l'écran
  const suivre = () => suivis.forEach(x => x.suivre());
  const b = (nom, texte, fn, classe = "btn sec") => el("button", { type: "button", classe, texte, onclick: fn, "data-gav": nom });
  async function produire(f, quoi = "registre") {
    const blob = quoi === "registre" ? registreOdt(await gabarits.registre(), f) : surveillance.surveillanceOdt(await gabarits.surveillance(), f), doc = { nom: quoi === "registre" ? nomFichier(f) : nomFichierSurveillance(f), blob }, p = procedureDe(f.una);
    if (livrer) return livrer(doc, quoi);
    const ecrit = p ? (await enregistrer([doc], p).catch(() => []))[0] : false;
    if (!ecrit) telecharger(doc.nom, blob, blob.type);
    return `${quoi === "registre" ? "Registre enregistré" : "Fiche de surveillance enregistrée"} ${ecrit ? "dans le dossier de la procédure" : "dans vos téléchargements"} : ${doc.nom}. Il se relit et se modifie dans LibreOffice.`;
  }
  function liste() {
    suivis = [];
    const fiches = fichesGav(), nouvelle = b("nouvelle", "+ Nouvelle garde à vue", async () => { const f = await ajouterFiche(); ouverte = f.id; onglet = "registre"; afficher(); window.scrollTo(0, 0); }, "btn");
    zone.replaceChildren(el("div", { classe: "gav" }, [el("div", { classe: "actions" }, nouvelle),
      fiches.length ? el("ul", { classe: "gav-liste" }, fiches.map(f => {
        const d = deroulement(f), r = resteDeListe(f, maintenant), debut = jourFr(f.debutJour) + (f.debutHeure ? " à " + f.debutHeure : "");
        suivis.push(r);
        return el("li", { "data-fiche": f.id }, [el("div", {}, [el("b", { texte: nomComplet(f) || f.message.personne || "Personne à préciser" }), r.noeud, el("span", { classe: "aide", texte: [debut && "début le " + debut, f.finJour ? "terminée" : "en cours", `${f.periodes.length} ligne${f.periodes.length > 1 ? "s" : ""}`, d.alertes.length && `${d.alertes.length} point${d.alertes.length > 1 ? "s" : ""} à vérifier`].filter(Boolean).join(" · ") })]),
          el("div", { classe: "gav-boutons" }, [b("ouvrir", "Ouvrir", () => { ouverte = f.id; afficher(); window.scrollTo(0, 0); }, "btn"), b("effacer", "Supprimer", async () => { if (!confirmer(`Supprimer la garde à vue de ${nomComplet(f) || "cette personne"} ? Le message et le registre seront effacés.`)) return; await supprimerFiche(f); afficher(); })])]);
      })) : el("p", { classe: "aide", texte: "Aucune garde à vue en cours. Chaque personne a sa fiche : message de placement et registre." }), pied(fiches)]));
  }
  let heures = null;
  function fiche(f) {
    accorder(f);
    const corps = el("div"), onglets = [["heures", "Heures clés"], ["registre", "Registre"], ["surveillance", "Fiche de surveillance"], ["message", "Message"]];
    const tete = el("div", { classe: "base-tete" }, [el("h2", { texte: nomComplet(f) || f.message.personne || "Nouvelle garde à vue" }), b("liste", "← Gardés à vue", () => { ouverte = ""; afficher(); })]);
    const barre = el("div", { classe: "ip-onglets", role: "tablist" }, onglets.map(([k, t]) => el("button", { type: "button", role: "tab", texte: t, "aria-selected": String(onglet === k), "data-onglet": k, onclick: () => { onglet = k; afficher(); } })));
    const bandeau = monterBandeau(f, { maintenant, aller: k => { if (onglet !== "heures") { onglet = "heures"; afficher(); } heures?.montrer(k); } }); suivis = [bandeau]; heures = null;
    const garder = () => { bandeau.suivre(); tete.querySelector("h2").textContent = nomComplet(f) || f.message.personne || "Nouvelle garde à vue"; sauverBientot(); };
    if (onglet === "heures") suivis.push(heures = monterHeures(corps, { fiche: f, change: garder, maintenant }));
    else if (onglet === "message") {
      const dit = el("p", { classe: "duree", role: "status", "data-gav": "etat" });
      monterMessage(corps, { saisie: f.message, change: () => { dit.textContent = ""; garder(); }, boutons: [b("copier", "Copier le message", async () => { try { await copier(texteMessage(f.message)); dit.textContent = "Message copié : collez-le dans votre messagerie."; } catch { dit.textContent = "Copie impossible : sélectionnez le texte ci-dessus."; } }, "btn")] });
      corps.append(dit);
    } else if (onglet === "surveillance") monterSurveillance(corps, { fiche: f, change: garder, choisirFichier, ici, enregistrer: async x => { await sauver(); return produire(x, "surveillance"); } });
    else monterRegistre(corps, { fiche: f, change: garder, enregistrer: async x => { await sauver(); return produire(x); } });
    zone.replaceChildren(tete, bandeau.noeud, barre, corps);
  }
  function afficher() { const f = fichesGav().find(x => x.id === ouverte); if (f) fiche(f); else { ouverte = ""; liste(); } }
  // Une synchronisation ou un import change les fiches : l'écran suit.
  const oublier = surChangement(afficher), horloge = setInterval(suivre, 20000); afficher();
  document.addEventListener("visibilitychange", suivre);
  const fermer = () => { oublier(); clearInterval(horloge); document.removeEventListener("visibilitychange", suivre); };
  return { fermer, afficher, suivre };
}
