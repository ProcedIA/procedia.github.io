// Outils › Infractions : recherche dans la liste NATINF officielle, fiche, formule pour le PV et vos repères (coffre, clé « infractions-reperes »).
import { lire, ecrire } from "../stockage.js";
import { NON_RENSEIGNE, dateVersion, deVersion, controlerReperes, fusionnerReperes, formulePv, texteElements } from "./modele.js";

let reperes = {}, minuteur = null, ecran = null;
const sauver = () => { clearTimeout(minuteur); minuteur = null; return ecrire("infractions-reperes", { reperes }); };
const sauverBientot = () => { clearTimeout(minuteur); minuteur = setTimeout(() => sauver().catch(e => console.error(e)), 400); };
export async function chargerInfractions() { reperes = controlerReperes((await lire("infractions-reperes").catch(() => null))?.reperes); ecran?.reafficher(); }
export const donneesInfractions = () => ({ reperes });
export async function reprendreInfractions(v, mode) { const r = fusionnerReperes(reperes, v?.reperes, mode === "remplacer"); reperes = r.reperes; await sauver(); ecran?.reafficher(); return { ajoutes: r.ajoutes }; }

const el = (tag, props = {}, enfants = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null) continue; if (k === "texte") e.textContent = v; else if (k === "classe") e.className = v; else if (/^(data|aria)-/.test(k) || k === "for") e.setAttribute(k, v); else e[k] = v; }
  for (const c of [].concat(enfants)) if (c != null && c !== false) e.append(c);
  return e;
};
const ERREURS = { colonnes: "Ce fichier n'a pas les colonnes de la liste NATINF (numéro, nature, qualification, définie par, réprimée par).", "trop-court": "Ce fichier contient trop peu d'infractions pour être la liste NATINF.", codage: "Ce fichier n'a pas pu être lu.", taille: "Ce fichier est trop gros.", ecriture: "La liste n'a pas pu être enregistrée sur ce poste." };

// importable : faux sur le téléphone, qui n'a que la liste livrée avec l'application.
// question : zone « Décrivez les faits » (poste seulement ; créée par l'appelant, ce fichier servant aussi au téléphone).
// replier : textes de définition et de répression dans des menus fermés à développer (téléphone).
export function brancherInfractions(zone, { f = (...a) => fetch(...a), copier = t => navigator.clipboard.writeText(t), importable = true, ici = "ce poste", replier = false, question = null } = {}) {
  let version = null, source = "", choisie = null, demande = 0;
  const ouverts = new Set();   // menus développés : ils le restent quand les textes arrivent
  const champ = el("input", { classe: "input", type: "search", id: "infractions-q", placeholder: "Numéro NATINF, mot-clé ou article (ex. 7990, transport stupéfiants, 222-37)", autocomplete: "off", spellcheck: false, "aria-label": "Rechercher une infraction" });
  const etat = el("p", { classe: "aide", role: "status", "data-inf": "etat" }), liste = el("ul", { classe: "inf-liste", "data-inf": "liste" }), fiche = el("div", { classe: "inf-fiche", "data-inf": "fiche" });
  const entete = el("p", { classe: "aide", "data-inf": "version" });
  const fichier = el("input", { type: "file", accept: ".csv,text/csv", hidden: true, "data-inf": "fichier" });
  const importer = el("button", { type: "button", classe: "btn sec petit", texte: "Importer une nouvelle liste NATINF (.csv)", "data-inf": "importer", onclick: () => fichier.click() });
  const dire = (t, erreur) => { etat.textContent = t; etat.classList.toggle("erreur", !!erreur); };
  const montrerVersion = () => { entete.textContent = version ? `Liste NATINF ${deVersion(version)}. ${source}.` : (importable ? "Aucune liste NATINF n'est disponible sur ce poste : importez le fichier CSV publié sur data.gouv.fr." : `Aucune liste NATINF n'est disponible sur ${ici}.`); };
  async function demander(params) {
    const r = await f("/api/infractions?" + new URLSearchParams(params), { cache: "no-store" }); if (!r.ok) throw new Error("serveur");
    const j = await r.json(); version = j.version; source = j.source || ""; montrerVersion(); return j;
  }
  async function chercher() {
    const q = champ.value.trim(), n = ++demande; if (!q) { liste.replaceChildren(); dire(""); return; }
    try {
      const j = await demander({ q }); if (n !== demande) return;
      liste.replaceChildren(...j.resultats.map(i => el("li", {}, el("button", { type: "button", "data-natinf": String(i.numero), "aria-pressed": String(choisie?.numero === i.numero), onclick: () => ouvrir(i) }, [el("b", { texte: String(i.numero) }), el("span", { texte: i.qualification }), el("small", { texte: i.nature })]))));
      dire(j.total ? (j.total > j.resultats.length ? `${j.total} infractions trouvées, les ${j.resultats.length} premières affichées : précisez la recherche.` : `${j.total} infraction${j.total > 1 ? "s" : ""} trouvée${j.total > 1 ? "s" : ""}.`) : "Aucune infraction trouvée.");
      if (j.total === 1) await ouvrir(j.resultats[0]);
    } catch { if (n === demande) dire(importable ? "La recherche n'a pas abouti : l'outil local ne répond pas." : "La recherche n'a pas abouti : la liste NATINF n'a pas pu être lue.", true); }
  }
  let demandeFiche = 0;
  // La fiche s'affiche tout de suite avec la liste NATINF, puis les textes officiels quand le serveur les donne.
  async function ouvrir(i) {
    const n = ++demandeFiche; afficher(i, null);
    try { const j = await demander({ n: String(i.numero) }); if (n === demandeFiche && j.resultats[0]) afficher(j.resultats[0], j.textes || {}); }
    catch { if (n === demandeFiche) afficher(i, {}); }
    return choisie;
  }
  // Un article cité : son texte officiel et sa date, ou « non renseigné ».
  function article(a, textes) {
    const titre = `Article ${a.num}${a.precision ? " (" + a.precision.toLowerCase() + ")" : ""} — ${a.code_nom}`;
    if (!a.texte) return el("div", { classe: "inf-article", "data-article": a.code + " " + a.num }, [el("b", { texte: titre }), el("p", { classe: "inf-nr", texte: `Texte : ${textes ? NON_RENSEIGNE : "chargement…"}` })]);
    return el("div", { classe: "inf-article", "data-article": a.code + " " + a.num }, [el("b", { texte: titre }), el("blockquote", { texte: a.texte }),
      el("p", { classe: "aide", texte: `Version en vigueur depuis le ${dateVersion(a.debut)}, selon la base Légifrance au ${dateVersion(textes.etat_au)}.${a.fin ? ` Elle cesse de s'appliquer le ${dateVersion(a.fin)}${a.futur ? ", remplacée par une nouvelle version déjà publiée" : ""}.` : a.futur ? ` Une nouvelle version entrera en vigueur le ${dateVersion(a.futur)}.` : ""}` }),
      el("a", { href: "https://www.legifrance.gouv.fr/codes/article_lc/" + a.id, target: "_blank", rel: "noopener noreferrer", texte: "Voir sur Légifrance" })]);
  }
  function afficher(i, textes) {
    choisie = i; liste.querySelectorAll("[data-natinf]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.natinf === i.numero)));
    const r = reperes[i.numero] || { page: "", notes: "", elements: "", valide: "" }, proposition = texteElements(i.elements);
    let valide = r.elements ? r.valide || "" : "";
    // Le texte des éléments n'est gardé que s'il diffère de la proposition ou s'il a été validé ; une modification retire la validation.
    const garder = () => {
      const x = { page: page.value.replace(/[^\d\-– ,]/g, "").slice(0, 20), notes: notes.value.slice(0, 10000), elements: elements.value === proposition && !valide ? "" : elements.value.slice(0, 20000), valide };
      if (!x.elements) x.valide = "";
      if (x.page || x.notes || x.elements) reperes[i.numero] = { ...x, modifie: new Date().toISOString() }; else delete reperes[i.numero]; sauverBientot();
    };
    const elements = el("textarea", { classe: "input", id: "inf-elements", rows: 12, maxLength: 20000, value: r.elements || proposition, "data-inf": "elements", placeholder: "Écrivez ici vos éléments constitutifs.", oninput: () => { valide = ""; garder(); etatElements(); } });
    const bandeau = el("p", { classe: "inf-brouillon", "data-inf": "brouillon", role: "status" }), valider = el("button", { type: "button", classe: "btn", texte: "Je l'ai relu, je valide", "data-inf": "valider", onclick: () => { valide = new Date().toISOString(); garder(); etatElements(); } });
    const reprendre = el("button", { type: "button", classe: "btn sec", texte: "Revenir à la proposition", "data-inf": "proposition", hidden: !proposition, onclick: () => { elements.value = proposition; valide = ""; garder(); etatElements(); } });
    const etatElements = () => {
      const ok = !!(valide && elements.value.trim()); valider.disabled = ok || !elements.value.trim(); bandeau.classList.toggle("ok", ok);
      bandeau.textContent = ok ? `Validé par vous le ${new Date(valide).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}.`
        : textes === null ? "Chargement…"
        : !elements.value.trim() ? `Éléments constitutifs : ${NON_RENSEIGNE}. Aucun brouillon n'est prévu pour cette infraction ; vous pouvez écrire les vôtres.`
        : "Brouillon à relire : non validé. " + (proposition && elements.value === proposition ? `Proposé par Procédia à partir des seuls articles cités (base Légifrance ${deVersion(i.elements?.etat_textes)}) ; chaque passage entre « » est recopié mot pour mot.` : "Texte modifié par vous.");
    };
    const page = el("input", { classe: "input", id: "inf-page", inputMode: "numeric", maxLength: 20, placeholder: "À saisir", value: r.page, "data-inf": "page", oninput: garder });
    const notes = el("textarea", { classe: "input", id: "inf-notes", rows: 4, maxLength: 10000, placeholder: "Points à ne pas oublier en audition, pièces à joindre…", value: r.notes, "data-inf": "notes", oninput: garder });
    const pv = el("textarea", { classe: "input", id: "inf-pv", rows: 5, "data-inf": "formule", value: formulePv(i) }), dit = el("p", { classe: "aide", role: "status", "data-inf": "copie" });
    const section = (titre, enfants) => el("section", {}, [el("h3", { texte: titre }), ...enfants]);
    const menu = (cle, titre, enfants) => {
      if (!replier) return section(titre, enfants);
      const d = el("details", { classe: "inf-menu", "data-inf": "menu-" + cle, open: ouverts.has(cle) }, [el("summary", { texte: titre }), ...enfants]);
      d.addEventListener("toggle", () => { if (d.open) ouverts.add(cle); else ouverts.delete(cle); }); return d;
    }, dl = l => el("dl", {}, l.flatMap(([t, d]) => [el("dt", { texte: t }), el("dd", { texte: d || NON_RENSEIGNE })]));
    fiche.replaceChildren(el("div", { classe: "inf-etiquettes" }, [el("span", { classe: "inf-tag", texte: "NATINF " + i.numero }), el("span", { classe: "inf-tag", texte: i.nature || NON_RENSEIGNE })]), el("h2", { texte: i.qualification || NON_RENSEIGNE, "data-inf": "qualification" }),
      menu("prevue", replier ? "Ce qui prévoit l'infraction" : "Textes de définition", [dl([["Définie par", i.definie]]), ...(i.textes_definie || []).map(a => article(a, textes)), el("p", { classe: "aide", texte: `Références de la liste NATINF ${version ? deVersion(version) : ""}.` })]),
      menu("reprimee", replier ? "Ce qui la réprime (peines)" : "Peines", [dl([["Réprimée par", i.reprimee]]), ...(i.textes_reprimee || []).map(a => article(a, textes)),
        el("p", { classe: "aide", "data-inf": "peines", texte: (i.textes_reprimee || []).some(a => a.texte) ? "Les peines sont celles des articles de répression ci-dessus, cités mot pour mot : elles ne sont ni résumées ni calculées." : `Peines : ${NON_RENSEIGNE}. Aucune n'est déduite ni recopiée d'ailleurs.` })]),
      section("Éléments constitutifs", [bandeau, el("label", { classe: "champ", for: elements.id, texte: "Éléments constitutifs, modifiables" }), elements, el("div", { classe: "actions" }, [valider, reprendre])]),
      section("Pour le PV", [el("label", { classe: "champ", for: pv.id, texte: "Qualification proposée, à relire et modifier avant de la coller" }), pv, el("div", { classe: "actions" }, [el("button", { type: "button", classe: "btn", texte: "Copier la qualification", "data-inf": "copier", onclick: async () => { try { await copier(pv.value); dit.textContent = "Qualification copiée."; } catch { pv.select(); dit.textContent = "Copie impossible : le texte est sélectionné, copiez-le à la main."; } } }), el("button", { type: "button", classe: "btn sec", texte: "Revenir au texte proposé", "data-inf": "proposee", onclick: () => { pv.value = formulePv(i); dit.textContent = ""; } })]), dit]),
      section("Mes repères", [el("label", { classe: "champ", for: page.id, texte: "Page du Crocq" }), page, el("label", { classe: "champ", for: notes.id, texte: "Notes" }), notes, el("p", { classe: "aide", texte: importable ? "Gardés chiffrés sur ce poste et dans la sauvegarde, comme vos éléments constitutifs ; une nouvelle liste NATINF ne les efface pas." : `Gardés chiffrés sur ${ici}. Ceux du poste arrivent avec le pack ; ce que vous changez ici reste sur ${ici}.` })]));
    etatElements();
  }
  fichier.addEventListener("change", async () => {
    const x = fichier.files[0]; fichier.value = ""; if (!x) return; dire("Import de la liste…"); importer.disabled = true;
    try {
      const r = await f("/api/infractions/importer", { method: "POST", headers: { "X-Aides-Enqueteur": "1", "X-Nom-Fichier": encodeURIComponent(x.name), "Content-Type": "text/csv" }, body: x }), j = await r.json().catch(() => ({}));
      if (!r.ok) { dire(ERREURS[j.erreur] || "L'import n'a pas abouti.", true); return; }
      version = j.active; dire(`Liste importée : ${j.lignes} infractions (${dateVersion(j.version)}).${j.active !== j.version ? " La liste fournie avec Procédia est plus récente : c'est elle qui reste utilisée." : ""} Vos repères sont gardés.`); await demander({ q: "" }); chercher();
    } catch { dire("L'import n'a pas abouti : l'outil local ne répond pas.", true); } finally { importer.disabled = false; }
  });
  let attente = null; champ.addEventListener("input", () => { clearTimeout(attente); attente = setTimeout(chercher, 200); });
  zone.replaceChildren(el("div", { classe: "inf" }, [entete, question?.({ f, ouvrir: n => { ouvrir({ numero: n }); fiche.scrollIntoView?.({ block: "start" }); }, chercher: q => { champ.value = q; chercher(); champ.scrollIntoView?.({ block: "start" }); } }), champ, etat, el("div", { classe: "inf-corps" }, [liste, fiche]), importable ? el("div", { classe: "actions" }, [importer, fichier]) : null]));
  demander({ q: "" }).catch(() => { entete.textContent = importable ? "L'outil local ne répond pas." : "La liste NATINF n'a pas pu être lue."; });
  ecran = { reafficher: () => { if (choisie) ouvrir(choisie); } };
  return { chercher: async q => { champ.value = q; await chercher(); }, ouvrir: async n => ouvrir({ numero: +n }), fermer: () => { ecran = null; } };
}
