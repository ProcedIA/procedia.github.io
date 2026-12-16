// Attente imposée après plusieurs codes faux. Partagé par le poste et le téléphone.
const DELAI_BASE = 30000;
const DELAI_MAX = 15 * 60 * 1000;

export function delaiApresEchecs(n) {
  if (n < 5) return 0;
  return Math.min(DELAI_BASE * 2 ** (n - 5), DELAI_MAX);
}

export function attenteRestanteDepuis(echecs, maintenant) {
  const delai = delaiApresEchecs(echecs.n);
  const ecoule = Math.max(0, maintenant - echecs.dernier); // horloge reculée : on repart du délai plein
  return Math.min(delai, Math.max(0, delai - ecoule));
}
