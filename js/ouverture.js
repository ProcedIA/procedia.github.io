// Vidéos de l'application : ouverture (10 s, avant l'écran du code) et accueil (30 s, en boucle).
// L'application Mac joue l'ouverture elle-même pendant le démarrage (mac/AidesEnqueteur.swift) ;
// ici, c'est la page qui la joue : Linux et tout poste où l'application s'ouvre dans un navigateur.

const CLE_VUE = "ouverture-vue";

// Pause sur la dernière image (le titre « PROCÉDIA ») avant l'écran du code, pour qu'on ait le temps de le lire.
// Même durée dans l'application Mac (PAUSE_FIN, mac/AidesEnqueteur.swift).
export const PAUSE_FIN_MS = 2500;

// Faut-il jouer l'ouverture dans la page ? Une seule fois par ouverture de l'application :
// un verrouillage recharge la page et ne doit pas la rejouer.
export function doitJouerOuverture({ applicationMac, dejaVue, mouvementReduit }) {
  return !applicationMac && !dejaVue && !mouvementReduit;
}

const mouvementReduit = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const applicationMac = () => !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.passer);

// Lance la lecture avec le son ; un navigateur qui refuse le son au démarrage la joue en muet.
// Rend false si rien ne peut être lu.
export async function lancerLecture(video) {
  try { await video.play(); return true; } catch { /* son refusé : on réessaie en muet */ }
  video.muted = true;
  try { await video.play(); return true; } catch { return false; }
}

// Joue l'ouverture par-dessus l'écran du code. Un clic ou une touche la passe.
export function jouerOuverture() {
  let dejaVue = false;
  try { dejaVue = sessionStorage.getItem(CLE_VUE) === "1"; sessionStorage.setItem(CLE_VUE, "1"); } catch { /* sans effet */ }
  if (!doitJouerOuverture({ applicationMac: applicationMac(), dejaVue, mouvementReduit: mouvementReduit() })) return Promise.resolve(false);
  return new Promise(resoudre => {
    const voile = document.createElement("div");
    voile.id = "ouverture";
    const video = document.createElement("video");
    video.src = "video/ouverture.mp4";
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("aria-label", "Ouverture de Procédia");
    const passer = document.createElement("span");
    passer.textContent = "Cliquez pour passer";
    voile.append(video, passer);
    let fini = false;
    const finir = () => {
      if (fini) return;
      fini = true;
      document.removeEventListener("keydown", finir, true);
      video.pause();
      voile.classList.add("sortie");
      setTimeout(() => { voile.remove(); resoudre(true); }, 450);
    };
    // Fin de la vidéo : la dernière image reste affichée un moment ; un clic ou une touche passe tout de suite.
    video.addEventListener("ended", () => setTimeout(finir, PAUSE_FIN_MS));
    video.addEventListener("error", finir);
    voile.addEventListener("click", finir);
    document.addEventListener("keydown", finir, true);
    document.body.appendChild(voile);
    lancerLecture(video).then(ok => { if (!ok) finir(); });
  });
}

// Vidéo de l'accueil : elle ne tourne que lorsque l'accueil est affiché, application déverrouillée.
// Lecture refusée (un Mac en économie d'énergie ne lance aucune vidéo seule) : elle part au premier clic ou à la première touche.
const voulue = new WeakSet(), enAttente = new WeakSet();

export function reglerVideoAccueil(video, visible, { reduit = mouvementReduit(), cible = document } = {}) {
  if (!video) return;
  if (!visible || reduit) { voulue.delete(video); video.pause(); return; }
  voulue.add(video);
  video.muted = true;
  return video.play().catch(() => {
    if (enAttente.has(video)) return;
    enAttente.add(video);
    const relancer = () => {
      cible.removeEventListener("pointerdown", relancer, true);
      cible.removeEventListener("keydown", relancer, true);
      enAttente.delete(video);
      if (voulue.has(video)) video.play().catch(() => {});
    };
    cible.addEventListener("pointerdown", relancer, true);
    cible.addEventListener("keydown", relancer, true);
  });
}
