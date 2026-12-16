// Démarrage de l'application du téléphone.
import "./complements.js";
import { el } from "./ui.js";
import { monter } from "./navigation.js";
import { surveiller } from "./verrou.js";
import { surveillerMaj } from "./maj.js";
import { doitInstaller } from "./fichiers.js";
import { ecranInstallation } from "./code-ui.js";
import { appliquerCouleur } from "./couleur.js";

appliquerCouleur();

const racine = document.getElementById("app");
if (!window.isSecureContext || !crypto.subtle || !window.indexedDB || !window.DecompressionStream) {
  racine.replaceChildren(el("h1", { texte: "Téléphone trop ancien" }), el("p", { texte: "Procédia demande iOS 16.4 ou une version récente de Chrome. Mettez à jour le téléphone, puis revenez ici." }));
} else {
  const app = doitInstaller() ? null : monter(racine);
  if (app) { surveiller(); app.demarrer().catch(e => { console.error(e); racine.replaceChildren(el("p", { classe: "erreur", texte: "L'application n'a pas pu s'ouvrir. Fermez-la et rouvrez-la." })); }); }
  else { racine.replaceChildren(); ecranInstallation(racine); }
  // Seule dans sa fenêtre (toujours, sauf dans les essais) : la copie hors ligne se met en place.
  if (window.top === window) surveillerMaj(() => { if (app?.nom() === "accueil") app.aller("accueil"); }).catch(e => console.error(e));
}
