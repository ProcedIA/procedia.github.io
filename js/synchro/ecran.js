// « Synchroniser » : le même encart sur le poste et sur le téléphone, pour les gardes à vue comme pour les caméras.
// Rien ne part ni n'arrive sans un appui. Chaque côté fournit son adaptateur (poste.js, mobile/tel/synchro.js) :
//   magasin : les fiches concernées (magasin.js), et elles seules
//   appareils() : [{ id, nom }] reliés ; defaut() : celui proposé ; retenir(id) : celui choisi ; ou(nom) : où cliquer sur l'autre appareil ; ici : « ce poste »…
//   internet() : null (pas réglé), ou { code } : faut-il taper le code ; depot(id, code) : { lister, lire, deposer, supprimer }
//   empeche(id) : null, ou pourquoi rien ne peut partir vers cet appareil ; options() : pour composerMessages
//   recu(id, messages) : après une réception ; message(e) : texte d'une erreur ; dialogue() : où poser la fenêtre
//   fichiers(id, objets) : [File] ; livrer(fichiers) : texte dit, ou null (annulé) ; choisir() : [File] ; ouvrir(texte) : { id, lu } (lu par lireMessage)
//   enPlus(id) : ce qui s'ajoute sous l'encart (envoi simple vers un ordinateur non à jour).
import { el } from "../gav/registre-ecran.js";

const quand = iso => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
const Maj = t => t[0].toUpperCase() + t.slice(1);
const b = (nom, texte, fn, classe = "btn") => el("button", { type: "button", classe, texte, "data-synchro": nom, onclick: fn });

// ---------- Choix quand les deux appareils ont écrit chacun de leur côté ----------
let numero = 0;
const GENRES = {
  supprimee: q => ({ dit: `Supprimée sur l'autre appareil${q.quand ? " le " + quand(q.quand) : ""}. Que faire ici ?`, options: [["ici", "La garder ici"], ["venu", "La supprimer ici aussi"]] }),
  gardee: () => ({ dit: "Vous l'avez supprimée ici, mais l'autre appareil l'a gardée.", options: [["ici", "La laisser supprimée ici"], ["venu", "La reprendre ici"]] }),
};
const montrer = v => (v.photo ? el("img", { classe: "synchro-photo", src: v.photo, alt: "Photo proposée" }) : el("span", { classe: "synchro-valeur", texte: v.supprimee ? "Ligne supprimée" : v.texte || "(vide)" }));
// Rend { [question]: « ici » | « venu » | « deux » }, ou null (plus tard). Rien n'est coché d'avance.
export function demanderChoix(questions, { parent = document.body, autre = "l'autre appareil", ici = "ce poste" } = {}) {
  return new Promise(resoudre => {
    const d = el("dialog", { classe: "synchro-dialogue", "aria-labelledby": "synchro-dialogue-titre" }), choix = {}, n = ++numero, conflits = questions.filter(q => q.genre === "conflit");
    const fin = v => { d.close(); d.remove(); resoudre(v); };
    const garder = b("choix-garder", "Enregistrer mes choix", () => fin(choix));
    const suivre = () => { garder.disabled = questions.some(q => !choix[q.cle]); };
    const option = (q, i, v, contenu) => el("label", { classe: "synchro-option" }, [el("input", { type: "radio", name: `synchro-q${n}-${i}`, value: v, "data-choix": v, onchange: () => { choix[q.cle] = v; suivre(); } }), el("span", {}, contenu)]);
    const question = (q, i) => {
      const g = GENRES[q.genre]?.(q);
      return el("fieldset", { classe: "synchro-question", "data-question": q.cle }, [el("legend", { texte: g ? q.nom : `${q.nom} : ${q.titre}` }), g ? el("p", { classe: "aide", texte: g.dit }) : null,
        ...(g ? g.options.map(([v, t]) => option(q, i, v, t)) : [option(q, i, "ici", [el("b", { texte: `Sur ${ici}` }), montrer(q.ici)]), option(q, i, "venu", [el("b", { texte: `Sur ${autre}` }), montrer(q.venu)]), q.deux ? option(q, i, "deux", "Garder les deux, l'un après l'autre") : null])]);
    };
    const tous = v => { d.querySelectorAll("[data-question]").forEach((e, i) => { if (questions[i].genre === "conflit") { e.querySelector(`[data-choix="${v}"]`).checked = true; choix[questions[i].cle] = v; } }); suivre(); };
    d.append(el("h2", { id: "synchro-dialogue-titre", texte: "À vous de choisir" }),
      el("p", { classe: "aide", texte: conflits.length ? "Les deux appareils ont changé la même chose, chacun de son côté. Rien n'est enregistré avant votre réponse." : "Rien n'est enregistré avant votre réponse." }),
      conflits.length > 3 ? el("div", { classe: "actions" }, [b("choix-tout-ici", `Tout garder de ${ici}`, () => tous("ici"), "btn sec"), b("choix-tout-venu", `Tout prendre de ${autre}`, () => tous("venu"), "btn sec")]) : "",
      el("div", { classe: "synchro-dialogue-corps" }, questions.map(question)),
      el("div", { classe: "actions" }, [garder, b("choix-plus-tard", "Plus tard", () => fin(null), "btn sec")]));
    d.addEventListener("cancel", e => { e.preventDefault(); fin(null); });
    suivre(); parent.append(d); d.showModal();
  });
}

export function direBilan(r, { un, des }) {
  const l = [r.nouvelles && `${r.nouvelles} nouvelle${r.nouvelles > 1 ? "s" : ""}`, r.modifiees && `${r.modifiees} mise${r.modifiees > 1 ? "s" : ""} à jour`, r.supprimees && `${r.supprimees} supprimée${r.supprimees > 1 ? "s" : ""}`].filter(Boolean);
  return (l.length ? `${Maj(des)} reçues : ${l.join(", ")}.` : "Reçu : rien de nouveau, vous aviez déjà tout.") + (r.ignorees ? ` ${r.ignorees} ${r.ignorees > 1 ? des : un} supprimée${r.ignorees > 1 ? "s" : ""} ici ${r.ignorees > 1 ? "ne sont pas revenues" : "n'est pas revenue"}.` : "");
}
const ILLISIBLES = { "version-inconnue": "a été écrit par une version plus récente de Procédia : mettez cet appareil à jour, puis recommencez", "fichier-modifie": "est abîmé", "dossier-invalide": "n'est pas valable", "fichier-illisible": "n'est pas lisible" };
const ditIllisible = e => `Un fichier reçu ${ILLISIBLES[e.message]}. Il n'a pas été repris.`;

export function monterSynchro(a) {
  const m = a.magasin, { mots, max, nature } = m.genre, { lireMessage } = m.fusion, identifiant = nom => `synchro-${nature}-${nom}`;
  const noeud = el("section", { classe: "synchro", "data-synchro": "synchro" }), etat = el("div", { classe: "synchro-etat", role: "status", "data-synchro": "etat-synchro" });
  let occupe = false, voulu = null;
  const dire = (textes, erreur = false) => { etat.replaceChildren(...[].concat(textes).filter(Boolean).map(t => el("p", { texte: t }))); etat.classList.toggle("erreur", erreur); };
  const demander = nom => q => demanderChoix(q, { parent: a.dialogue(), autre: nom, ici: a.ici });
  const resteAFaire = nom => `Il reste à faire : ${a.ou(nom)}. L'autre appareil ne reçoit rien tant que vous n'y cliquez pas.`;
  const pasAJour = (messages, nom) => (messages.some(x => x.synchro?.ancienne) ? `${Maj(nom)} a une version plus ancienne de Procédia : mettez-y l'application à jour, sinon ce qui part d'ici y sera refusé. Rien n'est perdu.` : "");
  // Une action à la fois ; les boutons reviennent quoi qu'il arrive.
  const seul = fn => async () => {
    if (occupe) return;
    occupe = true; bloquer();
    try { await fn(); } catch (e) { console.error(e); dire(e.message === "trop-de-fiches" ? `Trop de ${mots.des} pour un seul appareil (${max} au plus) : supprimez les plus anciennes, puis recommencez. Rien n'a changé.` : "La synchronisation s'est arrêtée. Rien n'est perdu : recommencez.", true); }
    finally { occupe = false; await dessiner().catch(e => console.error(e)); }
  };

  // Tout est reçu et il n'y a rien à ajouter : l'autre l'apprendra à sa prochaine synchronisation. Un échec ne coûte qu'un renvoi.
  async function accuser(id, d) {
    try {
      const anciens = m.pair(id)?.deposes || [], neufs = [];
      for (const o of await m.preparer(id, { ...a.options(), accuse: true })) neufs.push((await d.deposer(o)).branche);
      await m.noterDepots(id, neufs);
      for (const branche of anciens) await d.supprimer({ branche });
    } catch (e) { console.error(e); }
  }
  async function parInternet({ id, nom }, code) {
    dire("Recherche dans votre dépôt…");
    const lus = [], textes = [], Nom = Maj(nom); let d;
    try {
      d = await a.depot(id, code);
      for (const x of await d.lister()) {
        try { lus.push([x, lireMessage(await d.lire(x))]); if (lus.length > 1) dire(`Lecture : ${lus.length} fichiers…`); }
        catch (e) { if (!Object.hasOwn(ILLISIBLES, e.message)) throw e; console.error(e); textes.push(ditIllisible(e)); }
      }
    } catch (e) { console.error(e); return dire(a.message(e) + " Rien n'a changé ici.", true); }
    if (lus.length) {
      const r = await m.recevoir(id, lus.map(x => x[1]), demander(nom));
      if (!r) return dire("Rien n'a changé. Ce qui est arrivé vous attend : cliquez de nouveau sur Synchroniser pour choisir.");
      textes.push(lus.every(x => x[1].synchro?.accuse) ? `${Nom} a bien reçu vos ${mots.des}.` : direBilan(r, mots), pasAJour(lus.map(x => x[1]), nom));
      await a.recu(id, lus.map(x => x[1]));
      for (const [x] of lus) await d.supprimer(x).catch(e => console.error(e));   // resté au dépôt : repris sans doublon la fois suivante
    } else if (!textes.length) textes.push(`Rien n'attendait ici venant de ${nom}.`);
    const non = await a.empeche(id);
    if (non) { if (lus.length) await m.noterSynchro(id); return dire([...textes, non]); }
    const objets = await m.preparer(id, a.options());
    if (!objets.length) {
      if (lus.some(x => x[1].synchro && !x[1].synchro.accuse)) await accuser(id, d);
      if (lus.length || m.pair(id)?.etat) await m.noterSynchro(id);
      return dire([...textes, m.pair(id)?.etat ? `${Nom} a déjà tout ce qui est ici. Si vous venez d'y écrire autre chose, cliquez aussi sur Synchroniser là-bas.` : `Aucune ${mots.un} ici. Si elles sont sur ${nom} : ${a.ou(nom)}, puis revenez cliquer ici.`]);
    }
    dire([...textes, "Envoi…"]);
    const anciens = m.pair(id)?.deposes || [], neufs = [];
    try { for (const [i, o] of objets.entries()) { if (objets.length > 1) dire([...textes, `Envoi : fichier ${i + 1} sur ${objets.length}…`]); neufs.push((await d.deposer(o)).branche); } }
    catch (e) { console.error(e); await m.noterDepots(id, [...anciens, ...neufs]); return dire([...textes, `Vos fiches ne sont pas parties. ${a.message(e)} Rien n'est perdu : cliquez de nouveau.`], true); }
    await m.noterSynchro(id, { envoi: true, deposes: neufs });
    for (const branche of anciens) await d.supprimer({ branche }).catch(e => console.error(e));
    dire([...textes, `Vos ${mots.des} sont parties vers ${nom}.`, resteAFaire(nom)]);
  }

  async function preparerFichier({ id, nom }) {
    const non = await a.empeche(id); if (non) return dire(non);
    const objets = await m.preparer(id, a.options());
    if (!objets.length) return dire(m.pair(id)?.etat ? `Rien à envoyer : ${nom} a déjà tout ce qui est ici.` : `Aucune ${mots.un} à envoyer.`);
    const fait = await a.livrer(await a.fichiers(id, objets), nom);
    if (fait === null) return dire("Envoi annulé.");
    await m.noterSynchro(id, { envoi: true });
    dire([fait, objets.length > 1 ? `Il y a ${objets.length} fichiers : transmettez-les tous.` : "", `Il reste à faire : reprenez ce fichier sur ${nom}.`]);
  }
  async function reprendreFichier() {
    const l = await a.choisir(); if (!l.length) return;
    dire("Lecture…");
    const parAppareil = new Map(), textes = [];
    for (const f of l) {
      try { const { id, lu } = await a.ouvrir(await f.text()); parAppareil.set(id, [...(parAppareil.get(id) || []), lu]); }
      catch (e) { console.error(e); return dire((Object.hasOwn(ILLISIBLES, e.message) ? ditIllisible(e) : a.message(e)) + " Rien n'a changé.", true); }
    }
    const noms = new Map((await a.appareils()).map(x => [x.id, x.nom]));
    for (const [id, messages] of parAppareil) {
      const nom = noms.get(id), r = await m.recevoir(id, messages, demander(nom));
      if (!r) { textes.push("Rien n'a changé : reprenez ce fichier quand vous voudrez choisir."); continue; }
      await a.recu(id, messages); await m.noterSynchro(id);
      textes.push(direBilan(r, mots), pasAJour(messages, nom), (await m.preparer(id, a.options())).length ? `Pour que ${nom} ait aussi ce qui a été écrit ici, envoyez-lui un fichier ou synchronisez.` : "");
    }
    dire(textes);
  }

  const derniere = ({ id, nom }) => {
    const p = m.pair(id);
    return el("li", { "data-appareil": id }, [el("b", { texte: nom }), " : ", p?.fait ? `dernière synchronisation le ${quand(p.fait)} (${[p.recu && `reçu le ${quand(p.recu)}`, p.envoye && `envoyé le ${quand(p.envoye)}`].filter(Boolean).join(", ") || "rien à échanger"})` : "jamais synchronisé"]);
  };
  // Deux dessins peuvent se croiser (stockage lent) : seul le dernier demandé s'affiche, et tous l'attendent. Sinon un choix
  // d'appareil serait défait par un dessin plus ancien, et l'envoi partirait vers l'autre.
  let tour = 0, dernier = null;
  const dessiner = () => (dernier = peindre(++tour));
  const bloquer = () => noeud.querySelectorAll("button,select").forEach(x => { x.disabled = true; });
  async function peindre(n) {
    const l = await a.appareils(), net = await a.internet(); voulu ??= (await a.defaut?.()) ?? null;
    if (n !== tour) return dernier;
    if (!l.length) return noeud.replaceChildren(el("h3", { texte: "Synchroniser" }), el("p", { classe: "aide", texte: a.aucun }));
    const choisi = l.find(x => x.id === voulu) || l[0], non = await a.empeche(choisi.id), plus = await a.enPlus?.(choisi.id);
    if (n !== tour) return dernier;
    const quel = el("select", { classe: "input", id: identifiant("appareil"), "data-synchro": "appareil", onchange: () => { voulu = quel.value; bloquer(); dire([]); Promise.resolve(a.retenir?.(voulu)).catch(e => console.error(e)).then(dessiner).catch(e => { console.error(e); dire("L'écran n'a pas pu se mettre à jour. Revenez à l'accueil, puis recommencez.", true); }); } }, l.map(x => el("option", { value: x.id, texte: x.nom })));
    quel.value = choisi.id;
    const ancienCode = noeud.querySelector("[data-synchro=code-synchro]")?.value || "", code = net?.code ? el("input", { classe: "input", type: "password", id: identifiant("code"), autocomplete: "off", spellcheck: false, value: ancienCode, "data-synchro": "code-synchro" }) : null;
    const ouvert = !net || noeud.querySelector("details")?.open;
    noeud.replaceChildren(...[el("h3", { texte: "Synchroniser" }),
      el("p", { classe: "aide", texte: `Écrivez sur l'appareil que vous voulez, puis cliquez ici : ce qui attend est repris, et vos ${mots.des} partent. Faites-le ensuite sur l'autre appareil. Rien n'est envoyé sans votre clic.` }),
      ...(l.length > 1 ? [el("label", { classe: "champ", for: quel.id, texte: "Avec quel appareil" }), quel] : []),
      non ? el("p", { classe: "info", "data-synchro": "empeche", texte: non }) : null,
      ...(net ? [...(code ? [el("label", { classe: "champ", for: code.id, texte: "Votre code d'envoi par internet" }), code] : []),
        el("div", { classe: "actions" }, b("synchroniser", `Synchroniser avec ${choisi.nom}`, seul(() => parInternet(choisi, code?.value || ""))))] : [el("p", { classe: "aide", "data-synchro": "sans-internet", texte: a.sansInternet })]),
      etat, el("ul", { classe: "synchro-dates" }, l.map(derniere)),
      el("details", { open: !!ouvert }, [el("summary", { texte: "Par fichier, sans internet" }), el("p", { classe: "aide", texte: `Préparez un fichier ici, transmettez-le, puis reprenez-le sur ${choisi.nom}. Il est chiffré pour ce seul appareil.` }),
        el("div", { classe: "actions" }, [b("fichier-envoyer", "Préparer un fichier", seul(() => preparerFichier(choisi)), "btn sec"), b("fichier-reprendre", "Reprendre un fichier reçu", seul(reprendreFichier), "btn sec")])]),
      plus || null].filter(Boolean));
    if (occupe) bloquer();
  }
  const pret = dessiner().catch(e => console.error(e));
  // Fiches rechargées, réglage ou appareils changés : l'encart suit, sauf pendant une synchronisation (il le fera à la fin).
  const rafraichir = () => { if (!occupe) dessiner().catch(e => console.error(e)); };
  return { noeud, pret, rafraichir, fermer: m.surChangement(rafraichir) };
}
