// Caméras sur le téléphone : celles du poste (pack), recherche autour de soi, fiche du responsable, réquisition des images,
// et relevé d'une caméra vue sur le terrain (position, photo), envoyé chiffré au poste.
import { el, ajouter, bouton, champ, etat, demander, dateFr } from "./ui.js";
import { lire, ecrire } from "/js/stockage.js";
import { pack, accepte, nomDe } from "./liaison.js";
import { choixDestination } from "./ordinateurs.js";
import { choisirFichier, partager } from "./fichiers.js";
import { oublier, reprendre } from "./brouillon.js";
import { RETOURS } from "./envois.js";
import { chiffrerPourPoste } from "/js/terrain/liaison.js";
import { TYPES, DIRECTIONS, CHAMPS, MAX_PHOTO, MAX_ENVOI_CAMERAS, normaliserCamera, camerasValables, chercherCameras, distanceLisible, lignesFiche, titreCamera, parResponsable, envoiCameras, detenteurs } from "/js/carte/cameras.js";
import { controlerPlan, chercherLieux, adresseProche, communeDe } from "/js/carte/plan.js";
import { creerToile } from "/js/carte/toile.js";

// ---------- Rangement ----------
const CLE = "cameras-tel";   // [{ ...caméra, envoye }] relevées ici
export const relevees = async () => (await lire(CLE)) || [];
const garderRelevees = l => ecrire(CLE, l);
export async function camerasDuPack() { return camerasValables((await pack())?.cameras); }
// Toutes : celles du poste, puis celles relevées ici (une relevée remplace la fiche de même numéro).
async function toutes() {
  const ici = await relevees(), ids = new Set(ici.map(c => c.id));
  return [...(await camerasDuPack()).filter(c => !ids.has(c.id)), ...ici.map(c => ({ ...c, ici: true }))];
}
export async function releverCamera(d, maintenant = new Date()) {
  const avant = (await relevees()).find(c => c.id === d.id);
  const c = { ...normaliserCamera({ ...d, cree: avant?.cree || maintenant.toISOString(), modifie: maintenant.toISOString() }, maintenant), envoye: null };
  await garderRelevees([...(await relevees()).filter(x => x.id !== c.id), c]);
  return c;
}

// ---------- Position (remplaçable pour les essais) ----------
let lirePosition = () => new Promise((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error("sans-position"));
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, precision: p.coords.accuracy }), ko, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
});
export const reglerPosition = f => { lirePosition = f; repere = null; };
let repere = null;   // dernière position connue, le temps de la session

// Lien vers l'application de cartes du téléphone : seule la position part, et seulement si l'on appuie.
const lienPlans = c => (/android/i.test(navigator.userAgent) ? `geo:${c.lat},${c.lon}?q=${c.lat},${c.lon}` : `https://maps.apple.com/?ll=${c.lat},${c.lon}&q=${c.lat},${c.lon}`);

// ---------- Photo : réduite sur le téléphone, JPEG ----------
export async function reduirePhoto(fichier) {
  let image;
  try { image = await createImageBitmap(fichier, { imageOrientation: "from-image" }); } catch { throw new Error("photo"); }
  for (const [cote, q] of [[1280, 0.8], [1024, 0.7], [800, 0.6], [600, 0.5]]) {
    const r = Math.min(1, cote / Math.max(image.width, image.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(image.width * r)); c.height = Math.max(1, Math.round(image.height * r));
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(image, 0, 0, c.width, c.height);
    const d = c.toDataURL("image/jpeg", q);
    if (d.length <= MAX_PHOTO) { image.close?.(); return d; }
  }
  image.close?.(); throw new Error("photo");
}

// ---------- Envoi au poste ----------
const nomJson = o => `Procedia_${o.cree.slice(0, 10)}_${o.id.slice(0, 8)}.json`;
export async function fichierCameras(liste, vers) {
  const o = envoiCameras(liste.map(({ envoye, ici, ...c }) => c));
  return new File([await chiffrerPourPoste(vers, o)], nomJson(o), { type: "application/json" });
}
async function noterEnvoi(envoyees) {
  const quand = new Date().toISOString(), parties = new Map(envoyees.map(c => [c.id, c.modifie]));
  await garderRelevees((await relevees()).map(c => (parties.get(c.id) === c.modifie ? { ...c, envoye: quand } : c)));
}

// ---------- Carte : le plan de la circonscription venu du poste, dessiné ici, sans internet ----------
export async function planDuPack() { const p = (await pack())?.plan; if (!p) return null; try { return controlerPlan(p); } catch { return null; } }
const theme = () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
// surClic({ lon, lat, camera }) : un appui sur la carte (camera : celle touchée, s'il y en a une).
function carte(plan, cameras, surClic) {
  const toile = el("canvas", { "data-cam": "toile", "aria-label": "Carte de la circonscription : glissez pour vous déplacer, pincez pour zoomer, touchez un endroit pour le choisir." });
  const t = creerToile(toile, { surClic, theme });
  const z = (nom, texte, titre, fn) => { const b = el("button", { type: "button", texte, title: titre, "aria-label": titre, "data-b": nom }); b.addEventListener("click", fn); return b; };
  const couleurs = new Map(detenteurs(cameras).flatMap(d => d.cameras.map(c => [c.id, d.couleur])));
  t.plan(plan); t.cameras(cameras, new Set(), id => couleurs.get(id));
  return { t, noeud: el("div", { classe: "carte-tel" }, [toile, el("div", { classe: "carte-zoom" }, [z("zoom-plus", "+", "Zoomer", () => t.zoomer(1)), z("zoom-moins", "−", "Dézoomer", () => t.zoomer(-1)), z("zoom-tout", "⤢", "Toute la circonscription", () => t.toutVoir())])]) };
}
const SANS_PLAN = "Pour avoir la carte, cochez « Carte » dans l'écran Téléphone du poste, puis renvoyez le pack.";

// ---------- Écrans ----------
const ligneCamera = (aller, { c, metres }) => {
  const b = el("button", { type: "button", classe: "tuile", "data-camera": c.id }, [el("b", { texte: titreCamera(c) }),
    el("small", { texte: [TYPES[c.type].titre, metres != null ? distanceLisible(metres) : "", c.respNom].filter(Boolean).join(" · ") }),
    c.ici ? el("small", { texte: c.envoye ? `Relevée ici, envoyée le ${dateFr(c.envoye)}` : "Relevée ici, à envoyer au poste" }) : null]);
  b.addEventListener("click", () => aller("camera", c.id));
  return b;
};

export async function ecranCameras(zone, { aller }) {
  const l = await toutes(), ici = await relevees(), attente = ici.filter(c => !c.envoye).slice(0, MAX_ENVOI_CAMERAS), envoyees = ici.filter(c => c.envoye);
  const choix = await choixDestination(() => aller("cameras")), recoit = await accepte("cameras", choix.vers), e = etat();
  const [lq, q] = champ("cam-q", "Chercher (lieu, adresse, responsable…)", { type: "search", maxLength: 120, enterKeyHint: "search" });
  const [lt, t] = champ("cam-type", "Type", { options: [["", "Tous"], ...Object.entries(TYPES).map(([k, x]) => [k, x.titre])] });
  const liste = el("div", { classe: "tuiles", "data-cam": "liste" }), compte = el("p", { classe: "aide", "data-cam": "compte" }), lieux = el("div", { classe: "lieux-tel", "data-cam": "lieux" });
  const plan = await planDuPack(), point = el("div", { classe: "point-tel", "data-cam": "point" });
  // Un endroit touché sur la carte : son adresse, et de quoi y relever une caméra.
  const choisirPoint = ({ lon, lat, camera }) => {
    if (camera) return aller("camera", camera);
    m.t.repere({ lon, lat });
    const hors = !communeDe(plan, lon, lat);
    point.replaceChildren(el("p", { texte: (adresseProche(plan, lon, lat) || "Endroit choisi") + (hors ? " (hors de la circonscription)" : "") }), bouton("relever-ici", "Relever une caméra ici", () => aller("camera-saisie", { lon, lat }), "sec"));
  };
  const m = plan ? carte(plan, l, choisirPoint) : null;
  zone.toile = m?.t;   // pour les essais
  const afficher = () => {
    if (m) lieux.replaceChildren(...chercherLieux(plan, q.value, 5).map((x, i) => { const b = el("button", { type: "button", classe: "lien", "data-lieu": i, texte: `${x.titre} · ${x.genre}` }); b.addEventListener("click", () => { m.t.aller(x.lon, x.lat, 17); choisirPoint({ lon: x.lon, lat: x.lat }); }); return b; }));
    const r = chercherCameras(l, { texte: q.value, type: t.value, repere });
    compte.textContent = !l.length ? "" : `${r.length} caméra${r.length > 1 ? "s" : ""}${repere ? ", de la plus proche à la plus lointaine" : ""}.`;
    liste.replaceChildren(...r.slice(0, 200).map(x => ligneCamera(aller, x)));
  };
  q.addEventListener("input", afficher); t.addEventListener("change", afficher);
  const autour = bouton("autour", m ? "Ma position" : repere ? "Mettre à jour ma position" : "Autour de moi", async () => {
    e.dire("Recherche de votre position…");
    try {
      repere = await lirePosition(); e.dire(`Position trouvée${repere.precision ? ` (à ${distanceLisible(Math.round(repere.precision))} près)` : ""}. Les caméras vont de la plus proche à la plus lointaine.`); afficher();
      if (m) { m.t.aller(repere.lon, repere.lat, 17); choisirPoint(repere); }
    }
    catch { e.dire("Position introuvable. Autorisez la localisation pour Procédia dans les réglages du téléphone, puis réessayez.", true); }
  }, "sec");
  async function envoyer() {
    let f; try { f = await fichierCameras(attente, choix.vers); } catch (x) { console.error(x); return e.dire("Le fichier n'a pas pu être préparé.", true); }
    const r = await partager(f);
    if (r === "annule") return e.dire("Envoi annulé. Vos caméras restent à envoyer.");
    e.dire(RETOURS[r]);
    if (await demander(zone, "Le fichier est-il bien parti ?", "Oui, il est parti")) { await noterEnvoi(attente); await aller("cameras"); }
  }
  ajouter(zone, el("h1", { texte: "Caméras" }),
    l.length ? null : el("p", { classe: "info", texte: "Aucune caméra sur ce téléphone. Sur le poste, cochez « Caméras » dans le pack du téléphone, ou relevez ici celles que vous voyez sur le terrain." }),
    el("div", { classe: "actions" }, [bouton("relever", "Relever une caméra", () => aller("camera-saisie")), l.length || m ? autour : null]), e,
    m ? m.noeud : el("p", { classe: "aide", texte: SANS_PLAN }), m ? point : null,
    ...(l.length || m ? [lq, q, lieux, lt, t, compte, liste] : []),
    ...(attente.length ? [el("h2", { texte: "À envoyer au poste" }), ...choix.vue,
      recoit ? bouton("envoyer-cameras", `Envoyer ${attente.length} caméra${attente.length > 1 ? "s" : ""} à ${choix.nom}`, envoyer)
        : el("p", { classe: "info", texte: `${choix.plusieurs ? `« ${nomDe(choix.vers)} »` : "Votre poste"} ne sait pas encore recevoir les caméras. Mettez-y Procédia à jour, puis renvoyez un pack au téléphone. D'ici là, vos caméras sont gardées.` })] : []),
    envoyees.length ? bouton("effacer-envoyees", `Effacer les caméras envoyées (${envoyees.length})`, async () => {
      if (await demander(zone, "Effacer du téléphone les caméras déjà envoyées ? Faites-le une fois l'import vérifié sur le poste.", "Effacer", { danger: true })) {
        const ids = new Set(envoyees.map(c => c.id)); await garderRelevees((await relevees()).filter(c => !ids.has(c.id))); await aller("cameras");
      }
    }, "sec") : null);
  afficher();
}

export async function ecranCamera(zone, { aller }, id) {
  const l = await toutes(), c = l.find(x => x.id === id);
  if (!c) return aller("cameras");
  const p = await pack(), e = etat(), groupe = parResponsable(l).find(g => g.some(x => x.id === c.id)) || [c];
  const coches = new Set([c.id]), plan = await planDuPack();
  const m = plan ? carte(plan, l, ({ camera }) => { if (camera && camera !== c.id) aller("camera", camera); }) : null;
  if (m) { m.t.choisir(c.id); m.t.aller(c.lon, c.lat, 17); if (repere) m.t.repere(repere); }
  zone.toile = m?.t;
  const peutRequerir = !!p?.requisitions?.orgs && (p.accepte || []).includes("video");
  const requerir = async () => {
    if (await reprendre("requisition")) {
      if (!(await demander(zone, "Une autre réquisition est en cours de saisie. La remplacer ?", "Remplacer"))) return;
      await oublier("requisition");
    }
    await aller("req-saisie", { famille: "video", cameras: groupe.filter(x => coches.has(x.id)).map(({ ici, envoye, photo, ...x }) => x), titre: "Images de vidéoprotection" });
  };
  ajouter(zone, el("h1", { texte: titreCamera(c) }),
    c.photo ? el("img", { classe: "camera-photo", src: c.photo, alt: "Photo de la caméra" }) : null,
    el("dl", { classe: "fiche-camera" }, lignesFiche(c).flatMap(([t, v]) => [el("dt", { texte: t }), el("dd", { texte: v })])),
    m ? m.noeud : null,
    el("p", { classe: "aide", texte: `Position : ${c.lat}, ${c.lon}${repere ? ` – à ${distanceLisible(Math.round(distanceDe(repere, c)))} de vous` : ""}` }),
    el("div", { classe: "actions" }, [el("a", { classe: "btn sec", href: lienPlans(c), target: "_blank", rel: "noopener noreferrer", texte: "Ouvrir dans Plans", "data-b": "plans" }),
      c.tel ? el("a", { classe: "btn sec", href: "tel:" + c.tel.replace(/[^\d+]/g, ""), texte: "Appeler", "data-b": "appeler" }) : null,
      c.ici ? bouton("modifier", "Modifier", () => aller("camera-saisie", c.id), "sec") : null]),
    el("h2", { texte: "Réquisition des images" }),
    groupe.length > 1 ? el("p", { classe: "aide", texte: "Caméras du même responsable, à joindre à la même réquisition :" }) : null,
    groupe.length > 1 ? el("div", {}, groupe.map(x => {
      const i = el("input", { type: "checkbox", id: "req-" + x.id, checked: coches.has(x.id), onchange: ev => { if (ev.target.checked) coches.add(x.id); else coches.delete(x.id); } });
      return el("label", { classe: "case", htmlFor: "req-" + x.id }, [i, el("span", { texte: [titreCamera(x), x.emplacement].filter(Boolean).join(" – ") })]);
    })) : null, e,
    peutRequerir ? bouton("requerir", "Préparer la réquisition", async () => { if (!coches.size) return e.dire("Cochez au moins une caméra.", true); await requerir(); })
      : el("p", { classe: "info", texte: p?.requisitions?.orgs ? "Votre poste ne sait pas encore recevoir cette réquisition. Mettez-y Procédia à jour, puis renvoyez un pack." : "Les réquisitions demandent un pack du poste avec les réglages des réquisitions." }),
    c.ici ? bouton("supprimer", "Supprimer cette caméra du téléphone", async () => {
      if (await demander(zone, c.envoye ? "Supprimer cette caméra du téléphone ?" : "Cette caméra n'a pas été envoyée au poste. La supprimer quand même ?", "Supprimer", { danger: true })) {
        await garderRelevees((await relevees()).filter(x => x.id !== c.id)); await aller("cameras");
      }
    }, "danger") : null);
}
const distanceDe = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r; return Math.sqrt(x * x + y * y) * 6371000; };

// Relever (ou corriger) une caméra vue sur le terrain.
// arg : identifiant d'une caméra relevée ici, ou { lon, lat } d'un endroit choisi sur la carte.
export async function ecranCameraSaisie(zone, { aller, surRetour }, arg) {
  const ou = arg && typeof arg === "object" ? arg : null, id = ou ? null : arg;
  const avant = id ? (await relevees()).find(c => c.id === id) : null;
  if (id && !avant) return aller("cameras");
  surRetour(() => aller(avant ? "camera" : "cameras", avant?.id));
  const d = { type: "commerce", direction: "", ...(avant || {}) }, e = etat();
  let pos = avant ? { lat: avant.lat, lon: avant.lon } : ou ? { lat: ou.lat, lon: ou.lon } : repere, photo = avant?.photo || "";
  const [lt, t] = champ("cs-type", "Type", { options: Object.entries(TYPES).map(([k, x]) => [k, x.titre]) }); t.value = d.type;
  const [ld, dir] = champ("cs-direction", "Direction filmée", { options: Object.entries(DIRECTIONS) }); dir.value = d.direction;
  const champs = CHAMPS.map(([k, titre, max]) => { const n = champ("cs-" + k, titre, { maxLength: max, lignes: k === "remarques", value: d[k] || "", ...(k === "mail" ? { type: "email", autocapitalize: "off" } : k === "tel" ? { type: "tel" } : {}) }); if (k === "remarques") n[1].value = d[k] || ""; return [k, n]; });
  const position = el("p", { classe: "aide", "data-cs": "position" }), vue = el("div", { classe: "camera-photo-zone" });
  const montrer = () => {
    position.textContent = pos ? `Position : ${pos.lat.toFixed(6)}, ${pos.lon.toFixed(6)}${pos.precision ? ` (à ${distanceLisible(Math.round(pos.precision))} près)` : ""}` : (plan ? "Position à choisir : touchez la carte ou prenez votre position." : "Position à prendre : placez-vous près de la caméra.");
    vue.replaceChildren(...(photo ? [el("img", { classe: "camera-photo", src: photo, alt: "Photo de la caméra" }), bouton("retirer-photo", "Retirer la photo", () => { photo = ""; montrer(); }, "sec")] : []));
  };
  // La carte : toucher l'endroit de la caméra la place ; l'adresse est proposée si elle est vide.
  const plan = await planDuPack(), champAdresse = champs.find(([k]) => k === "adresse")[1][1];
  const placer = p => { pos = p; m?.t.repere(p); if (plan && !champAdresse.value.trim()) champAdresse.value = adresseProche(plan, p.lon, p.lat); montrer(); };
  const m = plan ? carte(plan, (await toutes()).filter(c => c.id !== avant?.id), ({ lon, lat }) => { e.dire(""); placer({ lat, lon }); }) : null;
  if (m && pos) { m.t.aller(pos.lon, pos.lat, 17); m.t.repere(pos); if (!avant) placer(pos); }
  zone.toile = m?.t;
  const lireForm = () => ({ ...(avant || {}), type: t.value, direction: dir.value, ...Object.fromEntries(champs.map(([k, n]) => [k, n[1].value])), ...(pos ? { lat: pos.lat, lon: pos.lon } : {}), photo });
  ajouter(zone, el("h1", { texte: avant ? "Corriger la caméra" : "Relever une caméra" }),
    position, el("div", { classe: "actions" }, [bouton("position", "Prendre ma position", async () => {
      e.dire("Recherche de votre position…");
      try { repere = await lirePosition(); e.dire(""); placer(repere); m?.t.aller(repere.lon, repere.lat, 17); } catch { e.dire("Position introuvable. Autorisez la localisation pour Procédia, puis réessayez.", true); }
    }, "sec"), bouton("photo", "Prendre une photo", async () => {
      const f = await choisirFichier("image/*", { capture: "environment" }); if (!f) return;
      try { photo = await reduirePhoto(f); montrer(); } catch { e.dire("Cette photo n'a pas pu être lue.", true); }
    }, "sec")]), m ? el("p", { classe: "aide", texte: "Ou touchez la carte à l'endroit de la caméra." }) : null, m ? m.noeud : null, vue,
    lt, t, ...champs.slice(0, 4).flatMap(([, n]) => n), ld, dir, ...champs.slice(4).flatMap(([, n]) => n), e,
    el("div", { classe: "actions" }, bouton("enregistrer", "Enregistrer", async () => {
      if (!pos) return e.dire(m ? "Placez d'abord la caméra : touchez la carte ou prenez votre position." : "Prenez d'abord la position de la caméra.", true);
      let c; try { c = await releverCamera(lireForm()); } catch { return e.dire("Fiche incomplète : la position est indispensable.", true); }
      await aller("camera", c.id);
    })));
  montrer();
}
