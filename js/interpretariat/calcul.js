// Interprétariat : contrôle des lignes, jours fériés et frais de justice.
// Reprend à l'identique les formules du classeur « Suivi_interpretariat.ods » (v4.1) :
// colonne « Contrôle » de Saisie, onglets « Frais de justice » et « Barème ».

export const TYPES = ["Interprétariat", "Traduction écrite", "Retranscription d'écoutes téléphoniques"];

export const BAREME_DEFAUT = {
  // [1re heure, heures suivantes] – missions à compter du 22/09/2023 (CPP R. 92, R. 122, A. 43-7)
  tarifs: {
    semaineJour: [42, 30], semaineNuit: [49.5, 37.5],
    weJour: [49.5, 37.5], weNuit: [57, 45],
  },
  nuitDebut: "22:00", nuitFin: "07:00",
  heureCommencee: true,
  // Jours fériés ajoutés chaque année aux fériés nationaux (calculés automatiquement).
  feriesSupplementaires: [{ jourMois: "10/06", libelle: "Abolition de l'esclavage (Guyane)" }],
  // Montants donnés pour information (non utilisés dans les calculs, comme dans le classeur).
  autres: [
    ["Traduction écrite – par page de 250 mots", 25],
    ["Indemnité de repas (mission 11 h–14 h ou 18 h–21 h)", 20],
    ["Nuitée (mission de 0 h à 5 h) – taux de base", 90],
    ["Nuitée – grandes villes", 120],
    ["Nuitée – Paris", 140],
    ["Indemnité kilométrique – 5 CV et moins (par km)", 0.32],
    ["Indemnité kilométrique – 6 et 7 CV (par km)", 0.41],
    ["Indemnité kilométrique – 8 CV et plus (par km)", 0.45],
  ],
};

const vide = v => v === undefined || v === null || String(v).trim() === "";
export const cleProcedure = p => String(p || "").trim().toUpperCase();

export function minutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}
export function dateValide(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
const nombre = v => (vide(v) || isNaN(Number(String(v).replace(",", "."))) ? null : Number(String(v).replace(",", ".")));
export const estTraduction = l => String(l.type || "").trim() === "Traduction écrite";
export const estChiffree = l => {
  const t = String(l.type || "").trim();
  return t === "" || t === "Interprétariat" || t.startsWith("Retranscription");
};
const deux = n => String(n).padStart(2, "0");

// Colonne « Contrôle » : même texte que le classeur.
export function controlerLigne(l) {
  if (vide(l.date)) {
    const rempli = ["debut", "fin", "procedure", "type", "pages"].some(k => !vide(l[k]));
    return { ok: false, texte: rempli ? "⚠ incomplet" : "" };
  }
  if (!dateValide(l.date)) return { ok: false, texte: "⚠ date invalide" };
  if (estTraduction(l)) {
    const p = nombre(l.pages);
    if (vide(l.procedure) || p === null) return { ok: false, texte: "⚠ incomplet (n° et pages)" };
    if (p <= 0) return { ok: false, texte: "⚠ pages > 0" };
    return { ok: true, texte: "✔ traduction" };
  }
  const d = minutes(l.debut), f = minutes(l.fin);
  if (d === null || f === null || vide(l.procedure)) return { ok: false, texte: "⚠ incomplet" };
  if (f <= d) return { ok: false, texte: "⚠ fin ≤ début" };
  return { ok: true, texte: `✔ ${deux(Math.floor((f - d) / 60))}:${deux((f - d) % 60)}` };
}

// ---- Jours fériés
function paques(annee) { // algorithme de Meeus/Jones/Butcher
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(annee, mois - 1, jour));
}
const iso = d => d.toISOString().slice(0, 10);
const plus = (d, n) => new Date(d.getTime() + n * 86400000);

export function joursFeries(annee, supplementaires = []) {
  const p = paques(annee);
  const liste = [
    [`${annee}-01-01`, "Jour de l'an"], [iso(plus(p, 1)), "Lundi de Pâques"],
    [`${annee}-05-01`, "Fête du Travail"], [`${annee}-05-08`, "Victoire de 1945"],
    [iso(plus(p, 39)), "Ascension"], [iso(plus(p, 50)), "Lundi de Pentecôte"],
    [`${annee}-07-14`, "Fête nationale"], [`${annee}-08-15`, "Assomption"],
    [`${annee}-11-01`, "Toussaint"], [`${annee}-11-11`, "Armistice 1918"], [`${annee}-12-25`, "Noël"],
  ];
  for (const s of supplementaires || []) {
    const m = /^(\d{1,2})\/(\d{1,2})$/.exec(String(s.jourMois || "").trim());
    if (m) liste.push([`${annee}-${deux(+m[2])}-${deux(+m[1])}`, s.libelle || "Jour férié"]);
  }
  const vus = new Set();
  return liste.filter(([d]) => !vus.has(d) && vus.add(d))
    .sort((a, b) => a[0].localeCompare(b[0])).map(([date, libelle]) => ({ date, libelle }));
}

const cacheFeries = new Map();
function estFerie(dateIso, bareme) {
  const annee = +dateIso.slice(0, 4);
  const cle = annee + JSON.stringify(bareme.feriesSupplementaires || []);
  if (!cacheFeries.has(cle)) cacheFeries.set(cle, new Set(joursFeries(annee, bareme.feriesSupplementaires).map(x => x.date)));
  return cacheFeries.get(cle).has(dateIso);
}

// ---- Frais d'une mission (onglet « Frais de justice », colonnes P à U)
export function fraisMission(l, bareme) {
  if (!estChiffree(l) || !controlerLigne(l).ok) return null;
  const d = minutes(l.debut), f = minutes(l.fin);
  const ferie = estFerie(l.date, bareme);
  const jourSemaine = new Date(l.date + "T12:00:00Z").getUTCDay(); // 0 = dimanche, 6 = samedi
  const we = ferie || jourSemaine === 0 || jourSemaine === 6;
  const nd = minutes(bareme.nuitDebut) ?? 1320, nf = minutes(bareme.nuitFin) ?? 420;
  const nuit = m => m >= nd || m < nf;
  const t = bareme.tarifs;
  const tranche = m => (we ? (nuit(m) ? t.weNuit : t.weJour) : (nuit(m) ? t.semaineNuit : t.semaineJour));
  const oui = !!bareme.heureCommencee;
  const duree = (f - d) / 60;
  const heures = oui ? Math.ceil(duree) : duree;
  const premiere = (oui ? 1 : Math.min(1, duree)) * tranche(d)[0];
  let suivantes = 0;
  for (let k = 2; k <= 24; k++) {
    const reste = duree - k + 1;
    const part = oui ? (duree > k - 1 ? 1 : 0) : (reste >= 1 ? 1 : reste > 0 ? reste : 0);
    if (part) suivantes += part * tranche(d + (k - 1) * 60)[1];
  }
  return {
    typeJour: ferie ? "Férié" : we ? "Week-end" : "Semaine",
    duree, heures, premiere, suivantes, total: premiere + suivantes,
  };
}

// ---- Récapitulatif par procédure (onglet « Frais de justice », colonnes A à H)
export function recapParProcedure(lignes, bareme) {
  const procedures = [], index = new Map(), detail = [];
  let nonComptees = 0;
  const total = { missions: 0, heures: 0, premiere: 0, suivantes: 0, total: 0 };
  for (const l of lignes) {
    const remplie = ["date", "debut", "fin", "procedure"].some(k => !vide(l[k]));
    const fr = fraisMission(l, bareme);
    if (!fr) { if (remplie) nonComptees++; continue; }
    const cle = cleProcedure(l.procedure);
    if (!index.has(cle)) {
      index.set(cle, procedures.length);
      procedures.push({ procedure: String(l.procedure).trim(), cle, missions: 0, premiere: l.date, derniere: l.date, heures: 0, premiereHeure: 0, suivantes: 0, total: 0 });
    }
    const p = procedures[index.get(cle)];
    p.missions++; p.heures += fr.heures; p.premiereHeure += fr.premiere; p.suivantes += fr.suivantes; p.total += fr.total;
    if (l.date < p.premiere) p.premiere = l.date;
    if (l.date > p.derniere) p.derniere = l.date;
    total.missions++; total.heures += fr.heures; total.premiere += fr.premiere; total.suivantes += fr.suivantes; total.total += fr.total;
    detail.push({ ligne: l, cle, ...fr });
  }
  return { procedures, detail, total, nonComptees };
}
