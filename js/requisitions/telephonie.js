// Réquisitions de téléphonie : cibles saisies, une réquisition par prestation, opérateur et cible. Commun au poste et au téléphone.
// Module pur. Les opérateurs et les prestations viennent des réglages.
import { manquesCommuns } from "./environnement.js";
import { blocsCloture, manquesCloture } from "./cloture.js";
import { dateCourte, fileName } from "./odt.js";
import { lignes, net, fmtTel } from "./textes.js";

export const CIBLES = {
  tel: { label: "À partir d'un numéro d'appel", besoin: "un numéro de téléphone" },
  identite: { label: "À partir de l'identité", besoin: "un nom" },
  imei: { label: "À partir d'un IMEI", besoin: "un IMEI" },
  imsi: { label: "À partir d'un IMSI", besoin: "un IMSI" },
  ip: { label: "Adresses IP", besoin: "au moins une adresse IP" },
  email: { label: "Adresse e-mail", besoin: "une adresse e-mail" },
  libre: { label: "Autre", besoin: "le texte de la mission libre" },
};

// Cases du formulaire (« tTel », « tNom »…) → cibles par sorte.
export function ciblesSaisies(c) {
  const serres = t => lignes(t).map(x => x.replace(/\s+/g, ""));
  return {
    tel: lignes(c.tTel).map(fmtTel),
    identite: net(c.tNom) ? [{ nom: net(c.tNom).toUpperCase(), prenom: net(c.tPrenom), neLe: net(c.tNeLe), neA: net(c.tNeA) }] : [],
    imei: serres(c.tImei), imsi: serres(c.tImsi),
    ip: lignes(c.tIp).map(l => { const [ip = "", date = "", port = ""] = l.split(/\s*[;|\t]\s*/); return { ip, date, port }; }),
    email: lignes(c.tMailC), libre: net(c.tLibre) ? [net(c.tLibre)] : [],
  };
}
// Une réquisition = { p: prestation, op: opérateur, targets: [cibles] }.
export function travauxTel(prests, ops, cibles) {
  return prests.flatMap(p => {
    const l = cibles[p.cible] || [], groupes = !l.length ? [] : p.un ? l.map(t => [t]) : [l];
    return ops.flatMap(op => groupes.map(targets => ({ p, op, targets })));
  });
}
const identite = t => `${t.nom}${t.prenom ? " " + t.prenom : ""}`;
export function cibleCourte(p, targets) {
  const n = targets.length, t = targets[0];
  if (p.cible === "ip") return n > 1 ? `${n} adresses IP` : "1 adresse IP";
  if (n > 1) return `${n} ${p.cible === "tel" ? "numéros" : "éléments"}`;
  return { identite: () => identite(t), libre: () => "", imei: () => "IMEI " + t, imsi: () => "IMSI " + t }[p.cible]?.() ?? t;
}
export const codeAffiche = p => (p.cloture ? "Clôture " + p.code : p.code);
export const bandeTel = j => [codeAffiche(j.p), j.op.court, cibleCourte(j.p, j.targets)].filter(Boolean).join(" – ");
export const fichierTel = (j, s) => fileName(["Requisition", j.p.cloture ? "Cloture_" + j.p.code : j.p.code || "mission", j.op.court.split(/[ /]/)[0], j.targets.length === 1 && typeof j.targets[0] === "string" ? j.targets[0].replace(/\D/g, "") : "", s.pv && "PV" + s.pv]);

// Valeur, ou mention à compléter.
const ou = (v, attendu) => (net(v) ? [net(v)] : [attendu, "m"]);
// s : état commun et { du, au, duree, obs, art, cloture }.
function corpsTel(j, s) {
  const { p, targets: T } = j, obs = s.obs.trim() ? [[[s.obs.trim(), "i"]]] : [];
  if (p.cloture) {
    const blocs = blocsCloture(s.cloture, T[0]).map(b => b.map(l => [[l.libelle + " : "], [net(l.valeur) || l.attendu, net(l.valeur) ? "g" : "gm"], ...(l.virgule ? [[","]] : [])]));
    return [{ b: "titre", t: codeAffiche(p) }, { b: "boite", p: [[[`Bien vouloir mettre fin à la ${p.code},`]], ...blocs.flatMap((b, i) => (i ? [[], ...b] : b)), ...obs] }];
  }
  const etiquete = e => T.map(t => [[e, "g"], [" " + t]]);
  const cible = {
    tel: () => (T.length > 1 ? [[["Cibles :", "g"]], ...T.map(t => [[t, "e"]])] : etiquete("Cible :")),
    identite: () => T.map(t => [[identite(t), "g"], [(t.neLe ? " né(e) le " + t.neLe : "") + (t.neA ? " à " + t.neA : "") + "."]]),
    imei: () => etiquete("IMEI :"), imsi: () => etiquete("IMSI :"), email: () => etiquete("Adresse électronique :"),
    libre: () => T[0].split("\n").map(l => [[l]]), ip: () => [],
  }[p.cible]();
  const delai = p.delai === "periode" ? [[["Période du "], ou(dateCourte(s.du), "JJ/MM/AAAA"), [" au "], ou(dateCourte(s.au), "JJ/MM/AAAA"), ["."]]] : p.delai === "duree" ? [[["À compter de ce jour pour une durée de "], ou(s.duree, "durée"), ["."]]] : [];
  return [{ b: "titre", t: p.code }, { b: "boite", p: [...(p.cible === "libre" ? [] : [[[p.label, "i"]]]), ...cible, ...obs, ...delai] }, ...(p.cible === "ip" ? [{ b: "ip", l: T.map(t => [t.ip, t.date, t.port]) }] : [])];
}
export const cleTel = j => [j.p.id, j.op.id || j.op.court, JSON.stringify(j.targets)].join("|");
export function pieceTel(j, s) {
  const band = bandeTel(j);
  return { id: cleTel(j), genre: "requisition", court: band, titre: (j.p.code ? j.p.code + " " : "") + j.op.court, fichier: fichierTel(j, s), band, requerons: j.op.requerons, envoi: j.op.envoi, refus: true, telco: true, art: s.art, corps: corpsTel(j, s) };
}
export function manquesTel(s, prests, cibles) {
  const m = manquesCommuns(s);
  if (prests.some(p => p.delai === "periode") && (!s.du || !s.au)) m.push("période");
  if (prests.some(p => p.delai === "duree") && !s.duree.trim()) m.push("durée");
  if (prests.some(p => p.cloture)) m.push(...manquesCloture(s.cloture));
  const vides = prests.filter(p => !(cibles[p.cible] || []).length);
  if (vides.length) m.push("cible pour " + vides.map(p => p.code || "mission libre").join(", "));
  return m;
}
// Interception et géolocalisation en temps réel : régime propre, à rappeler avant de signer.
export const avisRegime = prests => { const l = prests.filter(p => p.regime).map(p => p.code); return l.length ? `${l.join(", ")} : interception et géolocalisation en temps réel relèvent d'un régime propre (autorisation spécifique du magistrat ou du JLD). Vérifiez l'article à viser et renseignez-le ci-dessous si besoin.` : ""; };
