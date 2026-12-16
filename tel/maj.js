// Nouvelle version : téléchargée en silence, appliquée seulement quand l'utilisateur le demande depuis l'accueil.
let enAttente = null;
export const majPrete = () => (enAttente ? () => enAttente.postMessage("appliquer") : null);

export async function surveillerMaj(surPrete) {
  if (!("serviceWorker" in navigator)) return;
  const dejaControlee = !!navigator.serviceWorker.controller;
  let recharge = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (dejaControlee && enAttente && !recharge) { recharge = true; location.reload(); } });
  const r = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const voir = () => { if (r.waiting && navigator.serviceWorker.controller) { enAttente = r.waiting; surPrete(); } };
  voir();
  r.addEventListener("updatefound", () => { const n = r.installing; n?.addEventListener("statechange", () => { if (n.state === "installed") voir(); }); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); });
}
