// Copie hors ligne de l'application. Aucune donnée personnelle ici : elles sont dans la base chiffrée du téléphone.
const PREFIXE = "procedia-terrain-", CACHE = PREFIXE + "2.9.0-05c4a573";
const FICHIERS = ["/icones/icone-180.png", "/icones/icone-192.png", "/icones/icone-512.png", "/img/accueil.mp4", "/img/logo-blanc.png", "/img/mot-blanc.png", "/img/mot-noir.png", "/img/oeil.jpg", "/img/symbole-blanc.png", "/img/symbole-noir.png", "/", "/js/attestation-officielle.js", "/js/champs-pdf.js", "/js/coffre.js", "/js/delais-code.js", "/js/fiches-lecture.js", "/js/html-sur.js", "/js/interpretariat/calcul.js", "/js/ouverture.js", "/js/profil.js", "/js/pv-interpellation/formulaire.js", "/js/pv-interpellation/odt.js", "/js/pv-interpellation/regles.js", "/js/requisitions/cadres.js", "/js/requisitions/categories-att.js", "/js/requisitions/depuis-dossier.js", "/js/requisitions/environnement.js", "/js/requisitions/mariannes.js", "/js/requisitions/odt-pdf.js", "/js/requisitions/odt.js", "/js/requisitions/signature.js", "/js/stockage.js", "/js/terrain/dossier.js", "/js/terrain/liaison.js", "/js/zip.js", "/manifest.webmanifest", "/style.css", "/tel/accueil.js", "/tel/app.js", "/tel/attestation.js", "/tel/brouillon.js", "/tel/code-ui.js", "/tel/complements.js", "/tel/dossiers.js", "/tel/envois.js", "/tel/fiches.js", "/tel/fichiers.js", "/tel/frais.js", "/tel/lecture-qr.js", "/tel/liaison-ui.js", "/tel/liaison.js", "/tel/maj.js", "/tel/navigation.js", "/tel/pack-ui.js", "/tel/pdf-vue.js", "/tel/pdf-worker.js", "/tel/pv-interpellation.js", "/tel/requisitions.js", "/tel/signature-ui.js", "/tel/ui.js", "/tel/verrou.js", "/tel/version.js", "/vendor/jsQR.js", "/vendor/pdf-lib.min.js", "/vendor/pdf.min.mjs", "/vendor/pdf.worker.min.mjs"];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: "reload" }))))));
// La nouvelle version attend l'accord de l'utilisateur : jamais de rechargement pendant une saisie.
self.addEventListener("message", e => { if (e.data === "appliquer") self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(l => Promise.all(l.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === "navigate" ? "/" : u.pathname)).then(r => r || fetch(e.request)));
});
