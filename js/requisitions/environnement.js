// Réquisitions d'environnement (EDF, CAF, banques, mairie…) : texte et manques, communs au poste et au téléphone.
import { xe, vo, sp, P } from "./odt.js";
import { ligneMagistrat } from "./cadres.js";

// Ce qui manque au bloc « Procédure ».
export function manquesCommuns(s){
  const m = [];
  if (!s.pv.trim()) m.push('n° de PV');
  if (!(s.mag || '').trim() && (s.cadre.cr || ligneMagistrat(s))) m.push(s.cadre.cr ? "juge d'instruction" : 'magistrat');
  if (s.cadre.cr && !s.crRef.trim()) m.push('n° de commission rogatoire');
  if (s.cadre.cr && !s.crDate) m.push('date de la commission rogatoire');
  if (s.cadre.cr && !s.crContre.trim()) m.push('information ouverte contre');
  if (s.cadre.cr && !s.crPour.trim()) m.push('infractions (« Pour »)');
  return m;
}

// s : nom, prenom, naissance, naissInc, adresse, adrInc, periode. orgs : organismes retenus.
export function manquesEnvironnement(s, orgs){
  const miss = manquesCommuns(s);
  if (!s.nom.trim()) miss.push('nom');
  if (!s.prenom.trim()) miss.push('prénom');
  if (!s.naissInc && !s.naissance.trim()) miss.push('date et lieu de naissance');
  if (!s.adrInc && !s.adresse.trim() && orgs.some(r => r.adresse)) miss.push('adresse');
  if (!s.periode.trim() && orgs.some(r => r.mission.includes('{PERIODE}'))) miss.push('période de traçabilité');
  return miss;
}

export function odtEnvironnement(r, s){
  return {cle: 'env:' + r.id, band:`Réquisition Environnement<text:line-break/>${xe(r.titre)}`, requerons:r.requerons, envoi:r.envoi, refus:r.refus,
    mission: () => {
      const mission = xe(r.mission).replaceAll('{PERIODE}', () => vo(s.periode, 'JJ/MM/AAAA'));
      return P('PindB', 'MISSION : ' + mission) + P('Pgap')
        + P('Pid', sp('Tbu','Identité') + ' : ' + vo(s.prenom,'Prénom') + ' ' + vo(s.nom ? s.nom.toUpperCase() : '','NOM'))
        + (s.naissInc ? '' : P('Pid', sp('Tbu','Né(e) le') + ' : ' + vo(s.naissance,'date et lieu de naissance')))
        + (r.adresse && !s.adrInc ? P('Pid', sp('Tbu','Adresse') + ' : ' + vo(s.adresse,'adresse')) : '')
        + (r.apres ? P('Pgap') + P('PindB', xe(r.apres)) : '');
    }};
}
