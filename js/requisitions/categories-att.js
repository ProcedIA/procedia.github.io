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
