// Envoi par internet : réglage (dépôt GitHub privé, clé d'accès, code) et départ d'un fichier vers un ordinateur relié.
// Le fichier part déjà chiffré pour cet ordinateur ; le code l'enveloppe une seconde fois. Le courriel reste possible.
import { el, ajouter, bouton, champ, etat, demander } from "./ui.js";
import { lire, ecrire, effacer } from "/js/stockage.js";
import { lien, liens } from "./liaison.js";
import { controlerReglage, creerDepot, chiffrerAvecCode, dechiffrerAvecCode, message, CODE_MIN } from "/js/terrain/internet.js";

const CLE = "internet";
export const reglage = () => lire(CLE);
// f : fetch, remplacé dans les essais.
let fetchEssai = null;
export const pourEssai = f => { fetchEssai = f; };
const depotDe = r => creerDepot(r, fetchEssai ? { f: fetchEssai } : {});

// Dépôt d'un fichier déjà chiffré pour un ordinateur relié. Lève une erreur nommée (voir MESSAGES).
export async function deposer(fichier, vers) {
  const r = await reglage();
  await depotDe(r).deposer(vers.id, await chiffrerAvecCode(await fichier.text(), r.code));
}

// Rend « envoye », « courriel » (continuer par la messagerie) ou « annule ». vers : ordinateur choisi, sinon le principal.
export async function parInternet(zone, fichier, vers, dire) {
  const r = await reglage();
  if (!r || navigator.onLine === false) return "courriel";
  const choix = await demander(zone, "Envoyer ce fichier par internet ? Il part chiffré dans votre dépôt GitHub privé ; l'ordinateur le récupère avec votre code.", "Par internet", { non: "Par courriel" });
  if (choix === null) return "annule";
  if (!choix) return "courriel";
  const l = vers || (await lien());
  dire("Envoi par internet…");
  try {
    await deposer(fichier, l);
    dire("Envoyé par internet. L'ordinateur le signale par sa cloche.");
    return "envoye";
  } catch (e) {
    console.error(e);
    dire(message(e) + " Rien n'est noté comme envoyé.", true);
    return "annule";
  }
}

// Synchronisation avec un ordinateur relié (nature : « gav » ou « cameras ») : textes encore chiffrés pour l'appareil. Seulement sur un appui.
export async function depotSynchro(nature, id) {
  const r = await reglage(), d = depotDe(r);
  return { lister: () => d.lister([id], { sens: nature + "-poste" }), lire: async x => dechiffrerAvecCode(await d.telecharger(x), r.code), deposer: async t => d.deposer(id, await chiffrerAvecCode(t, r.code), { sens: nature + "-tel" }), supprimer: x => d.supprimer(x) };
}

// Pack en attente dans le dépôt (le plus récent), déposé par l'un des ordinateurs reliés, ou null.
// Sans réglage ni réseau : null.
export async function packEnAttente() {
  const r = await reglage(), ids = (await liens()).map(l => l.id);
  if (!r || !ids.length || navigator.onLine === false) return null;
  const l = await depotDe(r).lister(ids, { sens: "pack" });
  return l.sort((a, b) => a.quand.localeCompare(b.quand)).at(-1) || null;
}
// Le texte du pack (encore chiffré pour ce téléphone), ouvert avec le code des envois.
export async function telechargerPack(x) {
  const r = await reglage();
  return dechiffrerAvecCode(await depotDe(r).telecharger(x), r.code);
}
// Après l'import : ce pack et les plus anciens de la même liaison sont effacés du dépôt.
export async function effacerPacks(x) {
  const d = depotDe(await reglage());
  for (const y of await d.lister([x.liaison], { sens: "pack" })) if (y.branche <= x.branche) await d.supprimer(y);
}

export async function ecranInternet(zone, { aller }) {
  const r = (await reglage()) || {}, e = etat();
  const [lDepot, depot] = champ("i-depot", "Dépôt GitHub (privé)", { value: r.depot || "", placeholder: "propriétaire/procedia-envois", autocapitalize: "off", spellcheck: false });
  const [lCle, cle] = champ("i-cle", "Clé d'accès à grain fin", { type: "password", value: r.cle || "", autocapitalize: "off", spellcheck: false });
  const [lCode, code] = champ("i-code", `Votre code (${CODE_MIN} caractères au moins)`, { type: "password", value: r.code || "", autocapitalize: "off", spellcheck: false });
  const [lCode2, code2] = champ("i-code2", "Le même code, une seconde fois", { type: "password", value: r.code || "", autocapitalize: "off", spellcheck: false });
  const lire_ = () => {
    if (code.value !== code2.value) throw new Error("codes-differents");
    return controlerReglage({ depot: depot.value, cle: cle.value, code: code.value });
  };
  const dit = x => (x.message === "codes-differents" ? "Les deux codes ne sont pas identiques." : message(x));
  ajouter(zone, el("h1", { texte: "Envoi par internet" }),
    el("p", { classe: "aide", texte: "Vos dossiers, notes, photos, scellés, caméras et gardes à vue partent par GitHub plutôt que par courriel. Ils restent chiffrés pour votre ordinateur, et votre code les protège une seconde fois. Dans l'autre sens, l'ordinateur principal peut y déposer votre pack : l'accueil le signale." }),
    el("p", { classe: "aide", texte: "Le même dépôt, la même clé et le même code se règlent sur l'ordinateur, dans l'écran Téléphone. Demandez l'avis de votre RSSI avant d'y envoyer de vraies procédures." }),
    el("p", {}, [el("a", { classe: "btn sec", href: "/docs/notice-envoi-internet.pdf", target: "_blank", rel: "noopener", "data-b": "notice", texte: "Notice pas à pas (PDF)" })]),
    lDepot, depot, lCle, cle, lCode, code, lCode2, code2, e,
    el("div", { classe: "actions" }, [
      bouton("internet-enregistrer", "Vérifier et enregistrer", async () => {
        let n; try { n = lire_(); } catch (x) { return e.dire(dit(x), true); }
        e.dire("Vérification auprès de GitHub…");
        try { await depotDe(n).verifier(); } catch (x) { return e.dire(dit(x), true); }
        await ecrire(CLE, n); e.dire("Enregistré. Les prochains envois vous proposeront internet.");
      }),
      r.depot ? bouton("internet-retirer", "Ne plus envoyer par internet", async () => {
        if (!(await demander(zone, "Retirer le dépôt, la clé et le code de ce téléphone ? Les envois repasseront par courriel.", "Retirer", { danger: true }))) return;
        await effacer(CLE); await aller("internet");
      }, "danger") : null].filter(Boolean)));
}
