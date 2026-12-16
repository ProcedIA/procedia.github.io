// Choisir un fichier, le partager (feuille de partage du téléphone) ou l'enregistrer.
import { pendantAction } from "./verrou.js";

export function choisirFichier(accept, { capture } = {}) {
  return pendantAction(() => new Promise(resoudre => {
    const c = document.createElement("input");
    c.type = "file"; c.accept = accept; c.hidden = true;
    if (capture) c.setAttribute("capture", capture);
    const fin = f => { c.remove(); resoudre(f); };
    c.addEventListener("change", () => fin(c.files[0] || null));
    c.addEventListener("cancel", () => fin(null));
    document.body.append(c); c.click();
  }));
}

export function enregistrer(fichier) {
  const url = URL.createObjectURL(fichier), a = document.createElement("a");
  a.href = url; a.download = fichier.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// À appeler aussitôt après l'appui sur un bouton, fichier déjà prêt : les téléphones refusent un partage trop tardif.
export async function partager(fichier, { nav = navigator, telecharger = enregistrer } = {}) {
  // Chrome sur Android ne partage pas les .json : le même fichier part alors en .txt, que le poste accepte aussi.
  const formes = [fichier, ...(/\.json$/.test(fichier.name) ? [new File([fichier], fichier.name + ".txt", { type: "text/plain" })] : [])];
  const choix = typeof nav.share === "function" && typeof nav.canShare === "function" && formes.find(f => nav.canShare({ files: [f] }));
  if (choix) {
    try { await pendantAction(() => nav.share({ files: [choix] })); return "partage"; }
    catch (e) { if (e && e.name === "AbortError") return "annule"; }
  }
  if (!telecharger) return "refuse";   // document qui ne doit pas rester en clair sur le téléphone
  telecharger(fichier);
  return "enregistre";
}

// iPhone et iPad : hors de l'écran d'accueil, Safari a un autre stockage et peut l'effacer au bout de sept jours.
export const doitInstaller = (nav = navigator) =>
  (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)) && nav.standalone !== true;
