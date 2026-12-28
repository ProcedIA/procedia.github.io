// Fiches des caméras : contrôle, fusion, recherche, conservation des images. Module pur.
import { coordonnees, distance } from "../geo.js";
import { fileName } from "../requisitions/odt.js";
import { lignes, net, enListe, momentLong } from "../requisitions/textes.js";

export const TYPES = { commune: { titre: "Commune", couleur: "#1f6feb" }, commerce: { titre: "Commerce ou entreprise", couleur: "#d9480f" }, particulier: { titre: "Particulier", couleur: "#8e44ad" }, administration: { titre: "Administration ou bailleur", couleur: "#0b7a4b" }, autre: { titre: "Autre", couleur: "#555c66" } };
export const DIRECTIONS = { "": "Non précisée", N: "Nord", NE: "Nord-est", E: "Est", SE: "Sud-est", S: "Sud", SO: "Sud-ouest", O: "Ouest", NO: "Nord-ouest", T: "Tout autour (dôme)" };
export const ANGLES = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SO: 225, O: 270, NO: 315 };
export const CHAMPS = [   // [clé, libellé, longueur maximale]
  ["nom", "Nom du lieu", 120], ["adresse", "Adresse", 200], ["emplacement", "Emplacement de la caméra", 200], ["filme", "Ce qu'elle filme", 200],
  ["respNom", "Responsable (nom, prénom)", 120], ["respQualite", "Qualité (gérant, maire…)", 120], ["respAdresse", "Adresse du responsable, si différente", 200],
  ["tel", "Téléphone", 60], ["mail", "Courriel", 200], ["remarques", "Remarques", 1000],
];
export const MAX_PHOTO = 400000;
const JOUR = /^\d{4}-\d{2}-\d{2}$/, jourValable = v => JOUR.test(v) && !Number.isNaN(Date.parse(v + "T12:00:00Z"));
const nouvelId = () => [...crypto.getRandomValues(new Uint8Array(9))].map(o => o.toString(36).padStart(2, "0")).join("");

// Toute fiche, saisie ou reçue, passe par ici : champs connus seulement, textes bornés, position vérifiée.
export function normaliserCamera(d, maintenant = new Date()) {
  if (!d || typeof d !== "object") throw new Error("camera-invalide");
  const c = coordonnees({ lat: d.lat, lon: d.lon }); if (!c) throw new Error("camera-sans-position");
  const r = { id: typeof d.id === "string" && /^[\w-]{6,40}$/.test(d.id) ? d.id : nouvelId(), type: Object.hasOwn(TYPES, d.type) ? d.type : "autre", lat: Math.round(c.lat * 1e6) / 1e6, lon: Math.round(c.lon * 1e6) / 1e6, direction: Object.hasOwn(DIRECTIONS, d.direction) ? d.direction : "" };
  for (const [k, , max] of CHAMPS) r[k] = net(typeof d[k] === "string" ? d[k] : "").slice(0, max);
  const j = d.conservation === "" || d.conservation == null ? NaN : Number(d.conservation);
  r.conservation = Number.isInteger(j) && j >= 0 && j <= 3650 ? j : null;
  r.verifie = jourValable(d.verifie) ? d.verifie : "";
  // Photo prise sur le terrain (téléphone) : JPEG réduit, facultative.
  r.photo = typeof d.photo === "string" && d.photo.length <= MAX_PHOTO && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d.photo) ? d.photo : "";
  const iso = v => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : maintenant.toISOString());
  r.cree = iso(d.cree); r.modifie = iso(d.modifie);
  return r;
}
// Caméras relevées sur le téléphone, envoyées au poste.
export const MAX_ENVOI_CAMERAS = 200;
export const envoiCameras = l => ({ v: 1, id: crypto.randomUUID(), nature: "cameras", cree: new Date().toISOString(), cameras: camerasValables(l).slice(0, MAX_ENVOI_CAMERAS) });
export const camerasValables = l => (Array.isArray(l) ? l : []).flatMap(c => { try { return [normaliserCamera(c)]; } catch { return []; } });
// Même fiche des deux côtés : la plus récente reste, avec la photo de l'autre si elle n'en a pas.
export function fondreCameras(ici, venues) {
  const r = new Map(ici.map(c => [c.id, c]));
  for (const c of venues) { const a = r.get(c.id); if (!a || c.modifie > a.modifie) r.set(c.id, a?.photo && !c.photo ? { ...c, photo: a.photo } : c); }
  return [...r.values()];
}
export const titreCamera = c => c.nom || c.adresse || c.respNom || "Caméra sans nom";
export const sansAccent = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function chercherCameras(liste, { texte = "", type = "", repere = null } = {}) {
  const mots = sansAccent(texte).split(" ").filter(Boolean);
  const l = liste.filter(c => (!type || c.type === type) && (!mots.length || (t => mots.every(m => t.includes(m)))(sansAccent([c.nom, c.adresse, c.emplacement, c.filme, c.respNom, c.respQualite, c.remarques].join(" ")))));
  return repere ? l.map(c => ({ c, metres: Math.round(distance(repere, c)) })).sort((a, b) => a.metres - b.metres) : l.map(c => ({ c, metres: null })).sort((a, b) => titreCamera(a.c).localeCompare(titreCamera(b.c), "fr"));
}
export const distanceLisible = m => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace(".", ",")} km`);

// ---------- Conservation des images ----------
// Les plus anciennes images demandées s'effacent les premières : on compte depuis le début du créneau.
export const PROCHE = 5;
export function etatConservation(c, debut, maintenant = new Date()) {
  const d = new Date(debut || ""); if (Number.isNaN(d.getTime())) return { etat: "inconnu", jours: null };
  if (c.conservation == null) return { etat: "inconnu", jours: null };
  const fin = new Date(d); fin.setDate(fin.getDate() + c.conservation);
  const jours = Math.ceil((fin - maintenant) / 86400000);
  return { etat: fin <= maintenant ? "depasse" : jours <= PROCHE ? "proche" : "ok", jours, fin };
}
export function messageConservation(cameras, debut, maintenant = new Date()) {
  if (!debut) return "";
  const noms = e => cameras.filter(c => etatConservation(c, debut, maintenant).etat === e).map(titreCamera), m = [];
  const dep = noms("depasse"), pro = noms("proche"), inc = noms("inconnu");
  if (dep.length) m.push(`Conservation dépassée d'après la fiche : ${enListe(dep)}. Appelez : les images existent peut-être encore.`);
  if (pro.length) m.push(`Effacement dans ${PROCHE} jours ou moins : ${enListe(pro)}. Demandez la conservation des images sans attendre.`);
  if (inc.length) m.push(`Durée de conservation non renseignée : ${enListe(inc)}.`);
  return m.join(" ");
}

// ---------- Réquisition ----------
// Une réquisition par responsable : même nom, sauf si les courriels (à défaut les téléphones) se contredisent. Une fiche où le
// contact manque rejoint les autres caméras de la même personne. Sans nom : même courriel, sinon une réquisition par caméra.
const contacts = c => ({ mail: String(c.mail || "").trim().toLowerCase(), tel: String(c.tel || "").replace(/\D/g, "") });
export function parResponsable(cameras) {
  const groupes = [];
  // Les fiches qui portent un contact d'abord : elles fixent les groupes que les fiches incomplètes rejoignent.
  const ordre = cameras.map((c, i) => ({ c, i, n: sansAccent(c.respNom), ...contacts(c) })).sort((a, b) => !a.mail - !b.mail || !a.tel - !b.tel || a.i - b.i);
  for (const x of ordre) {
    const g = groupes.find(y => (x.n || y.n ? x.n === y.n && (x.mail && y.mail ? x.mail === y.mail : !x.tel || !y.tel || x.tel === y.tel) : !!x.mail && x.mail === y.mail));
    if (g) { g.l.push(x); g.mail ||= x.mail; g.tel ||= x.tel; } else groupes.push({ n: x.n, mail: x.mail, tel: x.tel, l: [x] });
  }
  for (const g of groupes) g.l.sort((a, b) => a.i - b.i);
  return groupes.sort((a, b) => a.l[0].i - b.l[0].i).map(g => g.l.map(x => x.c));
}

// ---------- Une couleur par détenteur ----------
const TEINTES = ["#1f6feb", "#d9480f", "#0b7a4b", "#8e44ad", "#c2255c", "#0c8599", "#b08900", "#5f3dc4", "#e03131", "#2b8a3e", "#a0522d", "#364fc7"];
export const SANS_DETENTEUR = "#555c66";
const teinte = i => TEINTES[i] || `hsl(${Math.round((i * 137.5) % 360)} 65% ${i % 2 ? 34 : 46}%)`;
// Détenteurs, dans l'ordre où leurs caméras ont été créées : une nouvelle fiche ne change pas la couleur des autres.
// Les caméras sans responsable connu sont réunies en gris, à la fin.
export function detenteurs(cameras) {
  const anciennes = [...cameras].sort((a, b) => (a.cree < b.cree ? -1 : a.cree > b.cree ? 1 : a.id < b.id ? -1 : 1)), connus = [], inconnues = [];
  for (const l of parResponsable(anciennes)) { const c = l.find(x => x.respNom) || l.find(x => x.mail); if (c) connus.push({ nom: c.respNom || c.mail, cameras: l }); else inconnues.push(...l); }
  return [...connus.map((d, i) => ({ ...d, couleur: teinte(i) })), ...(inconnues.length ? [{ nom: "Responsable non renseigné", cameras: inconnues, couleur: SANS_DETENTEUR, inconnu: true }] : [])];
}
const lieuDe = c => [c.nom && `« ${c.nom} »`, c.adresse].filter(Boolean).join(", ");
const decrire = c => [lieuDe(c) || `position ${c.lat}, ${c.lon}`, c.emplacement, c.direction && (c.direction === "T" ? "filmant tout autour" : `orientée ${DIRECTIONS[c.direction].toLowerCase()}`), c.filme && `filmant ${c.filme}`].filter(Boolean).join(", ");
// Pièce au format commun des réquisitions (js/requisitions/pieces.js). creneau : { du, au } (AAAA-MM-JJTHH:MM).
export function pieceVideo(cameras, creneau, s) {
  const trouve = k => (cameras.find(x => x[k]) || {})[k] || "";   // un contact manquant sur une fiche est pris sur une autre du même responsable
  const c = { ...cameras[0], mail: trouve("mail"), tel: trouve("tel"), respQualite: trouve("respQualite"), respAdresse: trouve("respAdresse") }, n = cameras.length > 1, quand = dt => (dt ? momentLong(dt) : "");
  const court = titreCamera(c), qui = [c.respNom, c.respQualite].filter(Boolean).join(", "), ou = c.respAdresse || c.adresse;
  const texte = [
    ...cameras.map((x, i) => `${n ? `Caméra ${i + 1}` : "Caméra"} : ${decrire(x)}.`),
    "Bien vouloir conserver ces enregistrements jusqu'à leur remise et joindre, si besoin, le logiciel permettant de les lire.",
    "Bien vouloir préciser l'écart éventuel entre l'heure affichée par le système et l'heure légale, ainsi que la durée de conservation des images.",
    "Si ces enregistrements n'existent plus, nous en informer sans délai en indiquant la date de leur effacement.",
  ];
  const dates = creneau.du && creneau.au ? [["pour la période du "], [quand(creneau.du), "g"], [" au "], [quand(creneau.au), "g"], ["."]] : [["pour la période "], ["du … au … (dates et heures)", "m"], ["."]];
  return {
    id: "video:" + cameras.map(x => x.id).join("+"), genre: "requisition", court, titre: "Réquisition Vidéoprotection",
    fichier: fileName(["Requisition", "Video", court.slice(0, 40), s.pv && "PV" + s.pv]), band: "Réquisition Vidéoprotection",
    requerons: [qui, c.nom && !sansAccent(qui).includes(sansAccent(c.nom)) ? c.nom : "", ou].filter(Boolean).join(", "), envoi: c.mail || (c.tel ? "Remise en main propre" : ""), refus: true,
    corps: [{ b: "titre", t: `Bien vouloir nous remettre, sur support numérique et dans leur format d'origine, les enregistrements ${n ? "des caméras désignées" : "de la caméra désignée"} ci-dessous :` }, { b: "boite", p: [dates] }, ...texte.map(t => ({ b: "ligne", t }))],
  };
}
export const creneauInvalide = ({ du, au }) => !!(du && au && au <= du);
export const lignesFiche = c => [["Type", TYPES[c.type].titre], ...CHAMPS.slice(1, 4).map(([k, t]) => [t, c[k]]), ["Direction", c.direction && DIRECTIONS[c.direction]], ...CHAMPS.slice(4, 9).map(([k, t]) => [t, c[k]]),
  ["Conservation des images", c.conservation == null ? "" : `${c.conservation} jour${c.conservation > 1 ? "s" : ""}`], ["Fiche vérifiée le", c.verifie && c.verifie.split("-").reverse().join("/")], ["Remarques", lignes(c.remarques).join("\n")]].filter(l => l[1]);
