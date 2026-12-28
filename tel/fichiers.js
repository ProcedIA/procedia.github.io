// Choisir un fichier, le partager (feuille de partage du téléphone) ou l'enregistrer.
import { pendantAction } from "./verrou.js";

// plusieurs : la réponse est une liste (vide si rien n'est choisi), sinon un fichier ou null.
export function choisirFichier(accept, { capture, plusieurs = false } = {}) {
  return pendantAction(() => new Promise(resoudre => {
    const c = document.createElement("input");
    c.type = "file"; c.accept = accept; c.hidden = true;
    if (capture) c.setAttribute("capture", capture); else c.multiple = plusieurs;
    const fin = f => { c.remove(); resoudre(plusieurs ? [...(c.files || [])] : f); };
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
// fichier : un fichier, ou une liste à partager d'un coup.
export async function partager(fichier, { nav = navigator, telecharger = enregistrer } = {}) {
  // Chrome sur Android ne partage pas les .json : le même fichier part alors en .txt, que le poste accepte aussi.
  const l = [].concat(fichier), enTexte = f => (/\.json$/.test(f.name) ? new File([f], f.name + ".txt", { type: "text/plain" }) : f);
  const formes = [l, ...(l.some(f => /\.json$/.test(f.name)) ? [l.map(enTexte)] : [])];
  const choix = typeof nav.share === "function" && typeof nav.canShare === "function" && formes.find(f => nav.canShare({ files: f }));
  if (choix) {
    try { await pendantAction(() => nav.share({ files: choix })); return "partage"; }
    catch (e) { if (e && e.name === "AbortError") return "annule"; }
  }
  if (!telecharger) return "refuse";   // document qui ne doit pas rester en clair sur le téléphone
  l.forEach(f => telecharger(f));
  return "enregistre";
}

// iPhone et iPad : hors de l'écran d'accueil, Safari a un autre stockage et peut l'effacer au bout de sept jours.
export const doitInstaller = (nav = navigator) =>
  (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)) && nav.standalone !== true;
