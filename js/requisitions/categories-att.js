// Catégories des attestations de mission, à part du catalogue des réquisitions : partagé avec l'application du téléphone,
// qui ne doit recevoir aucune liste d'organismes ni d'adresses.
export const CATEGORIES_ATT = [
  { id: "interprete", titre: "Interprète" },
  { id: "traducteur", titre: "Traducteur" },
  { id: "medecin", titre: "Médecin" },
  { id: "laboratoire", titre: "Laboratoire" },
  { id: "pf", titre: "Pompes funèbres et transport" },
  { id: "expert", titre: "Expert" },
  { id: "retranscription", titre: "Retranscription d'écoutes" },
  { id: "autre", titre: "Autre" },
];

// Type choisi dans le formulaire officiel -> catégorie des attestations de mission.
export const CATEGORIE_PAR_TYPE = {
  interp: "interprete", trad: "traducteur", retr: "retranscription",
  itt: "medecin", sang: "medecin", prel: "medecin", gav: "medecin",
  exp: "expert", tox: "laboratoire", gen: "laboratoire", autre: "autre",
};
export const TYPE_PAR_CATEGORIE = {
  interprete: "interp", traducteur: "trad", retranscription: "retr", medecin: "itt", laboratoire: "tox", expert: "exp", pf: "autre", autre: "autre",
};

// Statut écrit dans la fiche d'un interprète -> case du formulaire officiel.
export const STATUTS = { "COSP": "cosp", "non COSP": "noncosp", "non concerné": "nonconc" };

// ---------- Métiers des prestataires ----------
// Un métier est une catégorie ci-dessus, un métier préparé, ou un métier personnel { id, titre } gardé dans les réglages
// (« metiers »). Préparés et personnels utilisent le type officiel « autre ». L'attestation est alors enregistrée
// { categorie: "autre", metier: id } : un poste ou un téléphone plus ancien la lit et la range dans « Autre ».
export const METIERS_PREPARES = [
  { id: "commercant", titre: "Commerçant", aussi: ["Commerce"] },
  { id: "serrurier", titre: "Serrurier", aussi: ["Serrurerie"] },
  { id: "garagiste", titre: "Dépanneur / garagiste", aussi: ["Dépanneur", "Garagiste", "Dépannage", "Garage"] },
  { id: "veterinaire", titre: "Vétérinaire" },
  { id: "informaticien", titre: "Informaticien", aussi: ["Informatique"] },
];
const AUSSI = { pf: ["Pompes funèbres"], retranscription: ["Retranscription"], laboratoire: ["Labo"], medecin: ["Docteur"] };
export const MAX_METIER = 50, MAX_METIERS = 100;

// « Commerçants », « COMMERCANT » et « commerçant » donnent la même clé : ni casse, ni accents, ni pluriel.
export const cleMetier = titre => String(titre ?? "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .split(/[^a-z0-9]+/).filter(Boolean).map(m => (m.length < 4 ? m : m.replace(/eaux$/, "eau").replace(/aux$/, "al").replace(/[sx]$/, ""))).join(" ");
const propre = titre => { const t = String(titre ?? "").replace(/[\u0000-\u001f\s]+/g, " ").trim().slice(0, MAX_METIER).trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const FOURNIS = [...CATEGORIES_ATT.map(c => ({ ...c, aussi: AUSSI[c.id] })), ...METIERS_PREPARES];
const fourni = cle => FOURNIS.find(m => [m.titre, ...(m.aussi || [])].some(t => cleMetier(t) === cle));

// Métiers personnels lus dans des réglages ou un pack : rien d'autre qu'un titre n'est repris, sans doublon.
export function controlerMetiers(liste) {
  const res = new Map();
  for (const m of Array.isArray(liste) ? liste.slice(0, MAX_METIERS) : []) {
    const titre = propre(typeof m?.titre === "string" ? m.titre : ""), cle = cleMetier(titre);
    if (cle && !fourni(cle) && !res.has(cle)) res.set(cle, { id: "m-" + cle.replace(/ /g, "-"), titre });
  }
  return [...res.values()];
}
// Tous les métiers proposés, « Autre » en dernier.
export const tousMetiers = perso => [...CATEGORIES_ATT.filter(c => c.id !== "autre"), ...METIERS_PREPARES.map(({ id, titre }) => ({ id, titre })),
  ...controlerMetiers(perso).sort((a, b) => a.titre.localeCompare(b.titre, "fr")), CATEGORIES_ATT.find(c => c.id === "autre")];

// Métier d'un nom saisi : celui qui existe déjà s'il est proche, sinon un nouveau (neuf : true). null si le nom est vide.
export function metierPourTitre(titre, perso) {
  const net = propre(titre), cle = cleMetier(net);
  if (!cle) return null;
  const connu = fourni(cle) || controlerMetiers(perso).find(m => cleMetier(m.titre) === cle);
  return connu ? { id: connu.id, titre: connu.titre, neuf: false } : { ...controlerMetiers([{ titre: net }])[0], neuf: true };
}

export const rangementDe = id => (CATEGORIES_ATT.some(c => c.id === id) ? { categorie: id } : { categorie: "autre", metier: id });
// Métier d'une attestation ou d'un prestataire enregistré. Un métier inconnu ici va dans « Autre » : rien ne disparaît.
const connuOu = (tous, ...ids) => ids.find(id => id && tous.some(m => m.id === id)) || "autre";
export const metierDe = (a, tous = tousMetiers()) => connuOu(tous, a.metier, a.categorie);
export const metierPrestataire = (p, tous = tousMetiers()) => connuOu(tous, p.metier, CATEGORIE_PAR_TYPE[p.type]);
// Dossier venu du téléphone : il porte le titre du métier, que le poste rapproche des siens.
export const titreMetierDossier = d => d.metier || CATEGORIES_ATT.find(c => c.id === d.categorie)?.titre || "";
