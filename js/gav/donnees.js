// Gardes à vue gardées sur cet appareil (coffre, clé « gav-fiches »), avec de quoi les synchroniser. Commun au poste et au téléphone.
import { lire, effacer } from "../stockage.js";
import { creerMagasin } from "../synchro/magasin.js";
import { fusion } from "./fusion.js";
import { controlerMessage, estVide } from "./message.js";
import { nouvelleFiche, accorder } from "./registre.js";

export const magasin = creerMagasin({ cle: "gav-fiches", fusion });
export const { sauver, sauverBientot, surChangement } = magasin;
export const fichesGav = () => magasin.fiches();
export async function ajouterFiche(f = nouvelleFiche(fichesGav()[0])) { await magasin.remplacer([f, ...fichesGav()]); return f; }
export const supprimerFiche = f => magasin.supprimer([f.id]);
export async function chargerGav() {
  await magasin.charger();
  // Avant la 2.19.0, un seul message était gardé : il devient la première fiche.
  const ancien = await lire("gav-message").catch(() => null);
  if (ancien) { const m = controlerMessage(ancien.saisie); if (!estVide(m)) { const f = nouvelleFiche(); f.message = m; await ajouterFiche(accorder(f)); } await effacer("gav-message").catch(() => {}); }
}
