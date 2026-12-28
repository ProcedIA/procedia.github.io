// Plan de la circonscription et fiches des caméras : coffre, fichier .json, liste des communes.
import { lire, ecrire } from "../stockage.js";
import { chiffrer, dechiffrer, envelopperTransfert, ouvrirTransfert } from "../coffre.js";
import { camerasValables, normaliserCamera, fondreCameras, sansAccent } from "./cameras.js";
import { creerMagasin } from "../synchro/magasin.js";
import { fusion, corriger, sansSuivi } from "./fusion.js";
import { desserrer } from "../geo.js";

export const ADRESSE = "https://download.openstreetmap.fr/extracts/";
const FORMAT = "procedia-carte";
let plan = null;
export const magasin = creerMagasin({ cle: "cameras", fusion });
const abonnes = new Set();
const prevenir = quoi => { for (const f of abonnes) f(quoi); };
export const surChangement = f => { abonnes.add(f); return () => abonnes.delete(f); };
export const planActuel = () => plan;
export const camerasActuelles = () => magasin.fiches();
magasin.surChangement(() => prevenir("cameras"));

// ---------- Contrôle d'un plan lu dans un fichier ----------
const entiers = a => Array.isArray(a) && a.length >= 4 && a.length % 2 === 0 && a.every(Number.isInteger);
export function controlerPlan(p) {
  const bon = p && p.v === 1 && ["communes", "noms", "lignes", "surfaces", "points"].every(k => Array.isArray(p[k])) && p.communes.length
    && p.communes.every(c => c && typeof c.code === "string" && typeof c.nom === "string" && Array.isArray(c.anneaux) && c.anneaux.length && c.anneaux.every(entiers)) && p.noms.every(n => typeof n === "string")
    && p.lignes.every(l => Array.isArray(l) && Number.isInteger(l[0]) && Number.isInteger(l[1]) && entiers(l[2])) && p.surfaces.every(s => Array.isArray(s) && Number.isInteger(s[0]) && Array.isArray(s[1]) && s[1].every(entiers))
    && p.points.every(x => Array.isArray(x) && Number.isInteger(x[0]) && typeof x[1] === "string" && [2, 3, 4].every(i => Number.isInteger(x[i])));
  if (!bon) throw new Error("carte-json-invalide");
  const t = v => (typeof v === "string" ? v.slice(0, 120) : "");
  return { v: 1, nom: t(p.nom), date: t(p.date), fait: t(p.fait), source: t(p.source), communes: p.communes, noms: p.noms, lignes: p.lignes, surfaces: p.surfaces, points: p.points };
}

// ---------- Coffre ----------
export async function chargerCarte() {
  plan = await lire("carte-plan").then(p => (p ? controlerPlan(p) : null)).catch(() => null);
  await magasin.charger();
  prevenir("plan");
}
export async function definirPlan(p) { const propre = p ? controlerPlan(p) : null; await ecrire("carte-plan", propre); plan = propre; prevenir("plan"); }
// base : la fiche telle qu'elle était à l'ouverture de la saisie. Seul ce qui a changé depuis est enregistré : ce qu'une
// synchronisation a apporté entre-temps reste.
export async function enregistrerCamera(d, base = null) { const c = corriger(camerasActuelles().find(x => x.id === d.id), d, base); await magasin.remplacer([...camerasActuelles().filter(x => x.id !== c.id), c]); return c; }
export const retirerCameras = ids => magasin.supprimer(ids);
export const donneesCameras = () => JSON.parse(JSON.stringify({ liste: camerasActuelles().map(sansSuivi) }));
export async function reprendreCameras(d, mode = "ajouter") {
  const ici = camerasActuelles(), avant = mode === "remplacer" ? 0 : ici.length, connues = new Map(ici.map(c => [c.id, c.suivi]));
  // Les marques de ce poste restent : ce que le fichier change part à la prochaine synchronisation.
  await magasin.remplacer(fondreCameras(mode === "remplacer" ? [] : ici, camerasValables(d?.liste)).map(c => (c.suivi || !connues.get(c.id) ? c : { ...c, suivi: structuredClone(connues.get(c.id)) })));
  return { ajoutees: camerasActuelles().length - avant };
}

// ---------- Fichier .json : plan lisible (données publiques), caméras chiffrées par mot de passe ----------
export async function composerFichier(p, liste, motDePasse) {
  const f = { format: FORMAT, version: 1, plan: p };
  if (liste && liste.length) {
    const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
    f.cameras = { nombre: liste.length, transfert: await envelopperTransfert(cle, motDePasse), donnees: await chiffrer(cle, { liste }) };
  }
  return JSON.stringify(f);
}
export function lireFichier(texte) {
  let f; try { f = JSON.parse(texte); } catch { throw new Error("carte-json-invalide"); }
  if (!f || f.format !== FORMAT || f.version !== 1) throw new Error("carte-json-invalide");
  return { plan: controlerPlan(f.plan), cameras: f.cameras && typeof f.cameras === "object" ? f.cameras : null };
}
export async function ouvrirCameras(bloc, motDePasse) {
  const cle = await ouvrirTransfert(bloc.transfert, motDePasse);
  return camerasValables((await dechiffrer(cle, bloc.donnees)).liste);
}
export const nomFichierCarte = (p, d = new Date()) => `Carte_${sansAccent(p.nom || p.communes[0].nom).replaceAll(" ", "-").slice(0, 50) || "circonscription"}_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;

// ---------- Dans la circonscription ? ----------
const contours = new WeakMap();
const anneauxDe = p => { if (!contours.has(p)) contours.set(p, p.communes.map(c => ({ nom: c.nom, anneaux: c.anneaux.map(desserrer) }))); return contours.get(p); };
export function communeDe(p, lon, lat) {
  if (!p) return "";
  const x = lon * 1e6, y = lat * 1e6;
  for (const c of anneauxDe(p)) {
    let dans = false;
    for (const a of c.anneaux) for (let i = 0; i + 3 < a.length; i += 2) if (a[i + 1] > y !== a[i + 3] > y && x < a[i] + (a[i + 2] - a[i]) * (y - a[i + 1]) / (a[i + 3] - a[i + 1])) dans = !dans;
    if (dans) return c.nom;
  }
  return "";
}
export const horsCarte = (p, l) => (p ? l.filter(c => !communeDe(p, c.lon, c.lat)) : []);

// ---------- Communes de France ----------
let base = null;
export async function baseCommunes(f = fetch) { if (!base) { const r = await f("/data/communes.json"); if (!r.ok) throw new Error("communes-absentes"); base = await r.json(); } return base; }
export function chercherCommunes(b, texte, max = 12) {
  const q = sansAccent(texte).replace(/^ste /, "sainte ").replace(/^st /, "saint "); if (q.length < 2) return [];
  const r = [];
  for (const [dep, d] of Object.entries(b)) for (const [code, nom] of d.communes) { const n = sansAccent(nom), rang = n === q || code.toLowerCase() === q ? 0 : n.startsWith(q) ? 1 : (" " + n).includes(" " + q) ? 2 : 3; if (rang < 3) r.push({ code, nom, dep, depNom: d.nom, rang }); }
  return r.sort((a, c) => a.rang - c.rang || a.nom.length - c.nom.length || a.nom.localeCompare(c.nom, "fr")).slice(0, max);
}
// Un fichier à télécharger par département concerné.
export const fichiersUtiles = (b, communes) => [...new Set(communes.map(c => c.dep))].filter(d => b[d]).map(d => ({ dep: d, nom: b[d].nom, mo: b[d].mo, adresse: ADRESSE + b[d].lien }));

// ---------- Recherche d'un lieu dans le plan ----------
export function chercherLieux(p, texte, max = 8) {
  const q = sansAccent(texte); if (!p || q.length < 2) return [];
  const r = new Map(), poser = (cle, o) => { const a = r.get(cle); if (!a || o.rang < a.rang) r.set(cle, o); };
  const rang = t => { const n = sansAccent(t); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : -1; };
  const num = q.match(/^(\d+)\s?(bis|ter|[a-d])?\s+(.+)$/);
  if (num) for (const [c, t, n, x, y] of p.points) if (c === 33 && n >= 0 && sansAccent(t).replace(/\s/g, "") === num[1] + (num[2] || "") && sansAccent(p.noms[n]).includes(num[3])) poser("a" + t + n, { titre: `${t} ${p.noms[n]}`, genre: "Adresse", lon: x / 1e6, lat: y / 1e6, rang: -1 });
  const rue = num ? num[3] : q, rues = new Map();
  p.noms.forEach((n, i) => { const s = sansAccent(n); if (s.includes(rue)) rues.set(i, s === rue ? 0 : s.startsWith(rue) ? 1 : 2); });
  for (const [c, n, g] of p.lignes) if (rues.has(n) && c <= 7) { const a = desserrer(g), m = 2 * Math.floor(a.length / 4), cle = "r" + n; if (!r.has(cle) || r.get(cle).long < a.length) r.set(cle, { titre: p.noms[n], genre: "Rue", lon: a[m] / 1e6, lat: a[m + 1] / 1e6, rang: rues.get(n) + 0.5, long: a.length }); }
  for (const [c, t, , x, y] of p.points) if (c !== 33) { const k = rang(t); if (k >= 0) poser("p" + c + sansAccent(t), { titre: t, genre: { 30: "Ville ou village", 31: "Quartier ou lieu-dit" }[c] || "Commerce ou service", lon: x / 1e6, lat: y / 1e6, rang: k + (c === 30 ? 0 : c === 31 ? 0.2 : 0.7) }); }
  return [...r.values()].sort((a, b) => a.rang - b.rang || a.titre.localeCompare(b.titre, "fr")).slice(0, max);
}

// Adresse proposée pour un point posé sur la carte : le numéro le plus proche, sinon la rue, toujours avec la commune.
export function adresseProche(p, lon, lat, maxi = 45) {
  if (!p) return "";
  const kx = 0.11132 * Math.cos(lat * Math.PI / 180), ky = 0.11132, X = lon * 1e6, Y = lat * 1e6, commune = communeDe(p, lon, lat);
  let m = maxi, r = "";
  for (const [c, t, n, x, y] of p.points) if (c === 33 && n >= 0) { const d = Math.hypot((x - X) * kx, (y - Y) * ky); if (d < m) { m = d; r = `${t} ${p.noms[n]}`; } }
  if (!r) for (const [c, n, g] of p.lignes) {
    if (c > 7 || n < 0 || Math.abs(g[1] - Y) * ky > 20000) continue;
    for (let i = 2, a = g[0], b = g[1]; i < g.length; i += 2) {
      const u = g[i] * kx, v = g[i + 1] * ky, px = (X - a) * kx, py = (Y - b) * ky, k = Math.max(0, Math.min(1, (px * u + py * v) / (u * u + v * v || 1))), d = Math.hypot(px - k * u, py - k * v);
      if (d < m) { m = d; r = p.noms[n]; } a += g[i]; b += g[i + 1];
    }
  }
  return [r, commune].filter(Boolean).join(", ");
}

export const MESSAGES_CARTE = {
  "carte-fichier-inconnu": "Ce fichier n'est pas un plan OpenStreetMap (.osm.pbf).",
  "carte-fichier-abime": "Ce fichier est abîmé. Téléchargez-le à nouveau.",
  "carte-fichier-incomplet": "Le téléchargement de ce fichier n'est pas terminé, ou il a été coupé. Téléchargez-le à nouveau.",
  "carte-compression-inconnue": "Ce fichier est compressé d'une façon que Procédia ne lit pas. Prenez celui du lien proposé.",
  "carte-communes-absentes": "Aucune des communes choisies n'est dans ce fichier. Vérifiez le département.",
  "carte-contours-incomplets": "Le contour des communes est incomplet dans ce fichier. Réessayez avec un fichier plus récent.",
  "carte-json-invalide": "Ce fichier n'est pas une carte enregistrée par Procédia.",
  "mot-de-passe-incorrect": "Mot de passe incorrect.", "mot-de-passe-trop-court": "Le mot de passe doit avoir au moins 8 caractères.",
};
export const messageCarte = e => MESSAGES_CARTE[e && e.message] || "L'opération n'a pas abouti. La carte en place n'a pas changé.";
