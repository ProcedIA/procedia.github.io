// Envoi d'une série de photos de terrain (lots.js).
import * as rangement from "./photos-rangement.js";
import { creerEnvoi } from "./lots.js";
import { composerLot } from "/js/terrain/photos.js";
export { estPartie, partieQuelquePart, restants } from "./lots.js";

// Ce qui part : l'original seulement s'il est coché, la position seulement si l'utilisateur la joint.
const envoyees = s => s.photos.map(p => ({ ...p, o: p.original ? p.o : null, position: s.positions ? p.position : null }));
export const { aEnvoyer, remplie, planifier, commencer, noterLots, fichierLot, envoyerParInternet } = creerEnvoi({ rangement, composer: composerLot, envoyees });
