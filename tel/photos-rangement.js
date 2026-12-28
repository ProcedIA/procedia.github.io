// Photos de terrain gardées sur le téléphone : la liste des séries est sous « photos-series », les images sous « photo:… ».
import { creerRangement } from "./rangement.js";
export { alleger, placeLibre, reglerPlace } from "./rangement.js";

export const { lister, trouver, creer, changer, changerBientot, noterEnvoi, supprimerSerie, supprimerPhoto, retirerOriginaux, deplacer, lireImage,
  reprendreEnAttente, ajouter, nettoyer } = creerRangement({ cle: "photos-series", prefixe: "photo", nouvelle: ({ pv = "", lieu = "", note = null } = {}) => {
  const quand = new Date().toISOString();
  return { id: crypto.randomUUID(), pv, lieu, note, positions: false, cree: quand, modifie: quand, photos: [], envois: {} };
} });

// ---------- Poids ----------
export const poidsGarde = s => s.photos.reduce((n, p) => n + p.l.octets + (p.o?.octets || 0), 0);
export const poidsEnvoi = s => s.photos.reduce((n, p) => n + p.l.octets + (p.original && p.o ? p.o.octets : 0), 0);
export const originauxInutiles = s => s.photos.reduce((n, p) => n + (p.o && !p.original ? p.o.octets : 0), 0);
