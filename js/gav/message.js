// Message de placement en garde à vue : les réponses et le texte à envoyer. Commun au poste et au téléphone.
export const CADRES = [["preliminaire", "Préliminaire"], ["flagrance", "Flagrance"], ["cr", "CR"]];
// clé, question à l'écran, début de la ligne tel qu'il figure dans le modèle du service.
export const DROITS = [["differe", "Droits différés", "Droits:  Différé  "], ["medecin", "Médecin", "Médecin "], ["avocat", "Avocat", "Avocat  "], ["famille", "Famille", "Famille  "],
  ["employeur", "Employeur", "Employeur  "], ["consulat", "Consulat", "Consulat  "], ["interprete", "Interprète", "Interprète  "]];
export const TEXTES = { personne: 200, neLe: 100, jour: 10, heure: 5, faits: 2000, dateFaits: 200, reference: 200 };

export const nouveauMessage = () => ({ ...Object.fromEntries(Object.keys(TEXTES).map(k => [k, ""])), cadre: "", ...Object.fromEntries(DROITS.map(([k]) => [k, ""])) });
// Saisie relue du stockage : seules les valeurs attendues sont gardées.
export function controlerMessage(v) {
  const s = nouveauMessage(); if (!v || typeof v !== "object") return s;
  for (const [k, max] of Object.entries(TEXTES)) if (typeof v[k] === "string") s[k] = v[k].slice(0, max);
  if (!/^\d{4}-\d\d-\d\d$/.test(s.jour)) s.jour = "";
  if (!/^\d\d:\d\d$/.test(s.heure)) s.heure = "";
  if (CADRES.some(([k]) => k === v.cadre)) s.cadre = v.cadre;
  for (const [k] of DROITS) if (v[k] === "oui" || v[k] === "non") s[k] = v[k];
  return s;
}
export const estVide = s => Object.values(controlerMessage(s)).every(x => !x.trim());

// « 01021990 » ou « 1.2.1990 » → « 01/02/1990 ». Tout autre texte reste tel quel (« vers 1990 », « du 3 au 5 mars »).
export function dateEcrite(t) {
  const x = String(t || "").trim(), m = x.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/) || x.match(/^(\d\d)(\d\d)(\d{4})$/);
  return m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12 ? `${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}/${m[3]}` : x;
}
const placement = s => [s.jour && s.jour.split("-").reverse().join("/"), s.heure && s.heure.replace(":", "h")].filter(Boolean).join(" à ");
const coche = oui => (oui ? "[ X ]" : "[   ]");
const apres = (titre, v) => (v.trim() ? `${titre} ${v.trim()}` : titre);

export function texteMessage(v) {
  const s = controlerMessage(v);
  return ["Bonjour,", apres("Placement en GAV de :", s.personne), apres("né le :", dateEcrite(s.neLe)), apres("Heure de placement :", placement(s)), apres("Faits:", s.faits), apres("Date des faits :", dateEcrite(s.dateFaits)),
    "Cadre Enquête:", ...CADRES.map(([k, t]) => `${coche(s.cadre === k)} ${t}`), apres("Référence de procédure:", s.reference),
    ...DROITS.map(([k, , debut]) => `${debut}${coche(s[k] === "oui")} oui ${coche(s[k] === "non")} non`), "Billet de garde à vue à suivre", "Cordialement,"].join("\n");
}
// Rappel avant l'envoi ; le message peut partir incomplet.
export function manquesMessage(v) {
  const s = controlerMessage(v), l = [["personne", "la personne"], ["neLe", "la date de naissance"], ["jour", "la date du placement"], ["heure", "l'heure du placement"], ["faits", "les faits"], ["dateFaits", "la date des faits"], ["cadre", "le cadre d'enquête"], ["reference", "la référence de procédure"]];
  return [...l.filter(([k]) => !s[k].trim()).map(x => x[1]), ...DROITS.filter(([k]) => !s[k]).map(([, t]) => t.toLowerCase())];
}
