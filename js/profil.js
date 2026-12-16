// Espace personnel : la fiche de l'utilisateur de l'application (identité, unité, coordonnées),
// gardée chiffrée dans le coffre (clé « profil ») et reprise par les modules pour gagner du temps.
export const CHAMPS_PROFIL = [
  { id: "grade", titre: "Grade" },
  { id: "nom", titre: "Nom" },
  { id: "prenom", titre: "Prénom" },
  { id: "qualite", titre: "Qualité", choix: ["", "Officier de police judiciaire", "Agent de police judiciaire", "Agent de police judiciaire adjoint"] },
  { id: "unite", titre: "Unité" },
  { id: "residence", titre: "Résidence" },
  { id: "telephone", titre: "Téléphone" },
  { id: "courriel", titre: "Courriel", aide: "Adresse à laquelle l'interprète renvoie son relevé" },
];

export function normaliserProfil(o) {
  const src = o && typeof o === "object" ? o : {};
  return Object.fromEntries(CHAMPS_PROFIL.map(c => [c.id, src[c.id] == null ? "" : String(src[c.id]).trim()]));
}

export const nomComplet = p => [p && p.prenom, p && p.nom].filter(Boolean).join(" ");

// Reprise d'une sauvegarde : « ajouter » ne remplit que les cases vides, « remplacer » prend la fiche de la sauvegarde.
export function fusionnerProfil(ici, venu, mode = "ajouter") {
  const a = normaliserProfil(ici), b = normaliserProfil(venu);
  if (mode === "remplacer") return b;
  return Object.fromEntries(CHAMPS_PROFIL.map(c => [c.id, a[c.id] || b[c.id]]));
}
