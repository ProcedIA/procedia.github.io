// Cadres d'enquête et articles reportés dans les actes. À part de defauts.js, qui contient des adresses et ne va jamais en ligne.
export const CADRES = {
  P:   {grp:'Enquête préliminaire', label:'Préliminaire — réquisition art. 77-1-1', entete:'ENQUÊTE PRÉLIMINAIRE', gen:'75 à 78', art:'77-1-1', mag:'Magistrat', magDOffice:true},
  P2:  {grp:'Enquête préliminaire', label:'Préliminaire — réquisition art. 77-1-2', entete:'ENQUÊTE PRÉLIMINAIRE', gen:'75 à 78', art:'77-1-2', mag:'Magistrat', magDOffice:true},
  P3:  {grp:'Enquête préliminaire', label:'Préliminaire — réquisition art. 77-1 (personne qualifiée)', entete:'ENQUÊTE PRÉLIMINAIRE', gen:'75 à 78', art:'77-1', mag:'Magistrat', magDOffice:true},
  F:   {grp:'Enquête de flagrance', label:'Flagrance — réquisition art. 60-1',      entete:'ENQUÊTE DE FLAGRANCE', gen:'53 à 67', art:'60-1',   mag:'Magistrat'},
  F2:  {grp:'Enquête de flagrance', label:'Flagrance — réquisition art. 60-2',      entete:'ENQUÊTE DE FLAGRANCE', gen:'53 à 67', art:'60-2',   mag:'Magistrat'},
  F3:  {grp:'Enquête de flagrance', label:'Flagrance — réquisition art. 60 (personne qualifiée)', entete:'ENQUÊTE DE FLAGRANCE', gen:'53 à 67', art:'60', mag:'Magistrat'},
  DC:  {grp:'Article 74 — Découverte de cadavre', label:'Art. 74 — Découverte de cadavre / recherche des causes de la mort',         entete:'DÉCOUVERTE DE CADAVRE', gen:'74',     art:'74',     mag:'', noMag:true},
  CR:  {grp:'Commission rogatoire', label:'Commission rogatoire — réquisition art. 81',   entete:'COMMISSION ROGATOIRE', gen:'151 à 154-2', art:'81',   mag:'Magistrat mandant', cr:true},
  CR3: {grp:'Commission rogatoire', label:'Commission rogatoire — réquisition art. 99-3', entete:'COMMISSION ROGATOIRE', gen:'151 à 154-2', art:'99-3', mag:'Magistrat mandant', cr:true},
  CR2: {grp:'Commission rogatoire', label:'Commission rogatoire — réquisition art. 99-4', entete:'COMMISSION ROGATOIRE', gen:'151 à 154-2', art:'99-4', mag:'Magistrat mandant', cr:true},
};

// Ligne « Magistrat » : facultative en préliminaire (cochée d'office : magDOffice) et en flagrance (décochée d'office).
// Article 74 : jamais. Commission rogatoire : le juge est dans le cartouche « Délégation ».
export const MAGISTRATS_SANS_NOM = ['Madame la procureure de la République', 'Monsieur le procureur de la République'];
export const RAPPEL_MAGISTRAT = "Rappel : en préliminaire, le magistrat est normalement mentionné. La réquisition peut tout de même être faite.";
export const avecLigneMagistrat = cadre => !cadre.cr && !cadre.noMag;
// s.magOn absent : dossier d'avant la case, qui avait toujours sa ligne.
export const ligneMagistrat = s => avecLigneMagistrat(s.cadre) && s.magOn !== false;
