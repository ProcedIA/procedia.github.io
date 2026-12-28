// Texte des réquisitions en OpenDocument : gabarit commun, cartouche, styles. Partagé par l'éditeur du poste et le téléphone,
// pour que les deux produisent le même document. Aucune adresse ni aucun nom de service ici : ils viennent des réglages.
import { octetsDe, dansCadre, MARIANNE_CM } from "./mariannes.js";
import { ligneMagistrat } from "./cadres.js";
import { zip } from "../zip.js";

export function dateLongue(iso){
  if (!iso) return '';
  const [y,m,d] = iso.split('-').map(Number);
  return new Date(y, m-1, d).toLocaleDateString('fr-FR', {weekday:'long', day:'2-digit', month:'long', year:'numeric'});
}
export function dateCourte(iso){ if (!iso) return ''; const [y,m,d] = iso.split('-'); return `${d}/${m}/${y}`; }
export function heureLongue(hm){ if (!hm) return ''; const [h,m] = hm.split(':'); return ` à ${h} heures ${m} minute${m === '01' || m === '00' ? '' : 's'}`; }
// « M. NOM Prénom, Juge d'instruction au TJ de VILLE » -> [nom, qualité]
export function jugeParts(j){ const t = String(j || '').trim(); const i = t.indexOf(','); return i < 0 ? [t, ''] : [t.slice(0, i).trim(), t.slice(i + 1).trim()]; }
export function fileName(parts){
  return parts.filter(Boolean).join('_').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9_-]+/g,'_');
}
export const splitMails = t => String(t || '').split(/[;,\s]+/).map(x => x.trim()).filter(Boolean);

// Les caractères de commande (collés depuis un autre logiciel) rendraient le document illisible.
export const xe = t => String(t ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export const vo = (val, ph) => val && String(val).trim() ? xe(String(val).trim()) : `<text:span text:style-name="Thl">${xe(ph)}</text:span>`;
export const sp = (st, t) => `<text:span text:style-name="${st}">${t}</text:span>`;
export const P = (st, inner='') => `<text:p text:style-name="${st}">${inner}</text:p>`;
export const cell = (cst, pst, inner, extra='') => `<table:table-cell table:style-name="${cst}" office:value-type="string"${extra}>${P(pst, inner)}</table:table-cell>`;
export const COV = '<table:covered-table-cell/>';
let tblN = 0;
export const numeroTable = () => ++tblN;   // nom unique de chaque tableau du document

// o = {band, sousTitre, requerons, mission (ODT), envoi, refus, telco, art, code}
// code (gav.js) : demande du code d'un téléphone à la personne gardée à vue, avec ses motifs, ses rappels et sa déclaration.
// Le cartouche d'une commission rogatoire prend de la place : les motifs y sont écrits plus petit et serrés, pour tenir sur la page.
// Images du .odt en cours de fabrication : nom de fichier → octets (PNG).
let ODT_IMG = new Map();
export const viderImages = () => { ODT_IMG = new Map(); };
export const imagesPosees = () => [...ODT_IMG];
export function odtImage(nom, fichier, url, taille){
  if (!ODT_IMG.has(fichier)) ODT_IMG.set(fichier, octetsDe(url));
  return `<draw:frame draw:name="${nom}" text:anchor-type="as-char" svg:width="${taille.w.toFixed(2)}cm" svg:height="${taille.h.toFixed(2)}cm" draw:z-index="0"><draw:image xlink:href="Pictures/${fichier}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;
}
// Cellules sous les intitulés de signature : signature de la personne requise ; signature de l'OPJ et Marianne (partie visible, voir mariannes.js).
const signe = (g, nom, fichier) => g ? odtImage(nom, fichier, g.url, dansCadre(g.w, g.h, 4.4, 2.2)) : '';
export const signatureRequise = (s, n) => signe(s.sigReq, `Signature_requise_${n}`, 'signature-requise.png');
export function signatureOpj(s, n){
  const mar = s.marianne ? odtImage(`Marianne_${n}`, 'marianne.png', s.marianne.png, dansCadre(s.marianne.w, s.marianne.h, MARIANNE_CM, MARIANNE_CM)) : '';
  return [signe(s.sigOpj, `Signature_${n}`, 'signature-opj.png'), mar].filter(Boolean).join('<text:s/>');
}
export const sigCellsODT = (s, n) => cell('CN', 'Pc', signatureRequise(s, n)) + cell('CN', 'Pc', signatureOpj(s, n));
// s.reception (téléphone) : { nom, reponse: "sans" | "avec" | "refus", quand } ; absente, ces lignes restent à remplir à la main.
// reglages : { chorus, coordAdresse, coordTel, coordMail } (mentions de bas de page des opérateurs).
export function odtRequisition(s, o, reglages = {}){
  return first => {
    const c = s.cadre, n = numeroTable(), r = s.reception, choix = k => r && r.reponse === k ? '(X)' : '( )';
    const sig = s.qualite.startsWith('Agent') ? 'L&apos;Agent de Police Judiciaire' : 'L&apos;Officier de Police Judiciaire';
    const left = [sp('Tb','GENDARMERIE NATIONALE'), xe(s.compagnie), xe(s.redacteur)].concat(s.unite ? ['Au profit de la', xe(s.unite)] : []).join('<text:line-break/>');
    const art = o.art && o.art.trim() ? xe(o.art.trim()) : `Article ${c.art} du code de procédure pénale`;
    return `
<table:table table:name="Entete_${n}" table:style-name="${first ? 'THd' : 'THdBreak'}">
  ${'ABCDEFG'.split('').map(k => `<table:table-column table:style-name="THd.${k}"/>`).join('')}
  <table:table-row>
    ${cell('CB','Pc', left, ' table:number-columns-spanned="4"')}${COV}${COV}${COV}
    ${cell('CN','Pct', `${c.entete}<text:line-break/><text:line-break/>PROCÈS-VERBAL DE RÉQUISITION${o.sousTitre ? '<text:line-break/>' + xe(o.sousTitre) : ''}`, ' table:number-columns-spanned="3"')}${COV}${COV}
  </table:table-row>
  <table:table-row>
    ${cell('CB','Pcl','Code unité')}${cell('CB','Pcl','Nmr P.V.')}${cell('CB','Pcl','Année')}${cell('CB','Pcl','Nmr dossier justice')}
    ${cell('CN','Pc','',' table:number-rows-spanned="2"')}${cell('CB','Pcl','Nmr pièce')}${cell('CB','Pcl','N° feuillet')}
  </table:table-row>
  <table:table-row>
    ${cell('CB','Pcv',xe(s.code))}${cell('CB','Pcv',vo(s.pv,'N° PV'))}${cell('CB','Pcv',xe(s.annee))}${cell('CB','Pcv',xe(s.dossier))}
    ${COV}${cell('CB','Pcv',xe(o.piece || ''))}${cell('CB','Pcv','1/1')}
  </table:table-row>
</table:table>
<table:table table:name="Titre_${n}" table:style-name="TBand"><table:table-column table:style-name="TBand.A"/>
  <table:table-row>${cell('CBand','Pcb', o.band)}</table:table-row>
</table:table>
${P('Pn', 'Le ' + vo(dateLongue(s.date), 'date') + xe(heureLongue(s.heure)) + '.')}
${P('Pn', `Nous soussigné ${sp('Tbi', xe(s.enq) + ', ' + xe(s.qualite))} en résidence à la ${xe(s.residence)}`)}
${P('Pn', `Vu les articles 16 à 19 et ${c.gen} du Code de Procédure Pénale.`)}${o.code ? '\n' + P('Pn', xe(o.code.visa)) : ''}
${P('Pn', `Nous trouvant ${o.lieu ? xe(o.lieu) : 'au bureau de notre unité à ' + xe(s.lieu)}, rapportons les opérations suivantes${c.cr ? ', que nous avons effectuées en exécution de la commission rogatoire jointe.' : ' :'}`)}
${P('Pgap')}
${c.cr ? cartoucheODT(s, n) + P('Pgap') : ligneMagistrat(s) ? P('Pind', sp('Tu', xe(c.mag)) + ' : ' + vo(s.mag, 'magistrat')) + P('Pgap') : ''}
${P('Pind', sp('Tu','Article prévoyant la réquisition') + ' : ' + art)}
${P('Pgap')}
${o.code ? P('PindB', 'Considérant que :') + o.code.considerant.map(t => P(c.cr ? 'Psmall' : 'Pind', xe(t))).join('') + (c.cr ? '' : P('Pgap')) : ''}${P('Pind', sp('Tb','REQUÉRONS :') + ' ' + vo(o.requerons,'destinataire'))}
${P('Pgap')}${o.traitement ? '\n' + P('Pind', sp('Tb','TRAITEMENT :') + ' ' + (o.traitement === 'URGENT' ? sp('Turg', 'URGENT') : xe(o.traitement))) + P('Pgap') : ''}
${o.mission(n)}
${P('Pgap')}
${o.code ? suiteCode(s, o.code, sig, n) : `${P('Prap','Rappelons que :')}
${P('Prap','- Le secret professionnel ne peut être opposé, sauf motif légitime, pour refuser de répondre à la présente réquisition.')}
${P('Prap','- Le fait de s&apos;abstenir de répondre dans les meilleurs délais à la présente réquisition est puni d&apos;une amende de 3750 euros. Les personnes morales en sont responsables pénalement, dans les conditions prévues par l&apos;article 121-2 du code pénal.')}
${P('Prap','- Le destinataire de la présente réquisition est dépositaire d&apos;une information protégée par le secret de l&apos;enquête judiciaire, dont la révélation est réprimée par l&apos;article 434-7-2 du code pénal.')}
${P('Pgap')}
${o.envoi && !/@/.test(o.envoi) ? P('Pind', sp('Tb','ENVOI DE LA RÉQUISITION :') + ' ' + xe(o.envoi)) : splitMails(o.envoi).length ? P('Pind', sp('Tb','ENVOI DE LA RÉQUISITION :') + ' ' + splitMails(o.envoi).map(m => 'Envoi par mail : ' + xe(m)).join('<text:line-break/>')) : P('Pind', sp('Tb','ENVOI DE LA RÉQUISITION :') + ' Envoi par mail : ' + vo('','adresse mail'))}
${P('Pgap')}
${P('Pind', sp('Tb','RETOUR DE LA RÉQUISITION :') + (o.retour ? ' ' + xe(o.retour) : ' Envoi par mail : ' + vo(s.mail,'e-mail enquêteur')))}
${P('Pgap')}
${P('Pind', sp('Tb','PERSONNE RÉCEPTIONNANT LA RÉQUISITION :') + ' ' + (r && r.nom ? xe(r.nom) : '_____________'))}
${P('PindB','Déclaration concernant la réquisition :')}
${P('Psmall',`${choix('sans')} Accepte la mission et ne prête pas serment (${o.telco ? 'art. 60, 60-3, 77-1 et 157 CPP' : 'art.157 CPP'}).`)}
${P('Psmall',choix('avec') + ' Accepte la mission et prête serment d&apos;apporter son concours à la justice en son honneur et conscience.')}
${o.refus ? P('Psmall', choix('refus') + ' Refuse la mission et prend connaissance des sanctions encourues. (art. R642-1 du CP et 60-1, 60-2 du CPP)') : ''}
${o.telco ? P('Pgap') + P('Psecret','La personne destinataire de la présente réquisition est tenue au respect du secret de l&apos;enquête prévu à l&apos;article 11 du code de procédure pénale. Toute révélation d&apos;une information à caractère secret est punissable d&apos;un an d&apos;emprisonnement et de 15 000 euros d&apos;amende (article 226-13 du code pénal).') : ''}
<table:table table:name="Signatures_${n}" table:style-name="TSig"><table:table-column table:style-name="TSig.A" table:number-columns-repeated="2"/>
  <table:table-row>${cell('CN','Psig','La personne requise')}${cell('CN','Psig',sig)}</table:table-row>
  <table:table-row table:style-name="RSig">${sigCellsODT(s, n)}</table:table-row>
</table:table>
${P('Psmall','Date &amp; Heure de réception :' + (r && r.quand ? ' ' + dateCourte(r.quand.slice(0, 10)) + heureLongue(r.quand.slice(11, 16)) : ''))}
${o.telco && reglages.chorus ? P('Pfoot', `Pour un règlement plus rapide de vos mémoires de frais et un suivi en temps réel, saisissez en ligne sur https://chorus-pro.gouv.fr<text:line-break/>Coordonnées de l&apos;OPJ requérant : ${xe(s.enq)}, ${xe(reglages.coordAdresse)} - Tél : ${xe(reglages.coordTel)}<text:line-break/>Mail : ${xe(reglages.coordMail)}`) : ''}`}`;
  };
}
// Fin d'une demande de code : ni envoi, ni retour, ni serment. s.reception : { reponse: "communique" | "refuse", code, pin } ou rien.
export const BLANC_CODE = '____________________';
export const lignesCode = r => [
  `${r?.reponse === 'communique' ? '(X)' : '( )'} Accepte et communique le code de déverrouillage et le code PIN.`,
  `Code ou schéma de déverrouillage : ${r?.code || BLANC_CODE}`, `Code PIN : ${r?.pin || BLANC_CODE}`,
  `${r?.reponse === 'refuse' ? '(X)' : '( )'} Refuse de communiquer le code de déverrouillage et le code PIN.`];
const suiteCode = (s, code, sig, n) => { const [oui, ...reste] = lignesCode(s.reception), non = reste.pop(); return `${P('Prap','Rappelons que :')}
${code.rappels.map(t => P('Prap', xe(t))).join('\n')}
${s.cadre.cr ? '' : P('Pgap')}
${P('PindB','Déclaration de la personne gardée à vue :')}
${P('Pind', xe(oui))}
${reste.map(t => P('Pid', xe(t))).join('\n')}
${P('Pind', xe(non))}
<table:table table:name="Signatures_${n}" table:style-name="TSig"><table:table-column table:style-name="TSig.A" table:number-columns-repeated="2"/>
  <table:table-row>${cell('CN','Psig','La personne gardée à vue')}${cell('CN','Psig',sig)}</table:table-row>
  <table:table-row table:style-name="RSig">${sigCellsODT(s, n)}</table:table-row>
</table:table>`; };
export function cartoucheODT(s, n){
  const [nom, qual] = jugeParts(s.mag);
  const pour = s.crPour.trim() ? s.crPour.trim().split('\n').map(xe).join('<text:line-break/>') : vo('', 'infractions');
  const row = (lab, val, pos) => `<table:table-row>${cell('CCart' + pos, 'PcartL', lab)}${cell('CCart' + pos, 'Pcart', val)}</table:table-row>`;
  return `<table:table table:name="Delegation_${n}" table:style-name="TBox"><table:table-column table:style-name="TCart.A"/><table:table-column table:style-name="TCart.B"/>
    ${row(sp('Tbi','Délégation :'), `n° ${vo(s.crRef,'n° CR')} du ${vo(dateCourte(s.crDate),'date CR')}`, 'T')}
    ${row('', vo(nom,"juge d'instruction") + (qual ? ' – ' + xe(qual) : ''), 'M')}
    ${row('Information ouverte contre :', vo(s.crContre,'X'), 'M')}
    ${row('Pour :', pour, 'M')}
    ${row('Mission :', 'Voir commission rogatoire jointe.', 'B')}
  </table:table>`;
}

export const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3"';
export const W = 18.6, WB = 17.0;
const colW = [10,11,8,16,29,13,13].map(x => (W * x / 100).toFixed(2) + 'cm');
export const pStyle = (name, para, txt='') => `<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties ${para.includes('margin-top') ? '' : 'fo:margin-top="0cm" '}${para.includes('margin-bottom') ? '' : 'fo:margin-bottom="0cm" '}${para}/><style:text-properties ${txt}/></style:style>`;
export const tStyle = (name, txt) => `<style:style style:name="${name}" style:family="text"><style:text-properties ${txt}/></style:style>`;
export const B = 'fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"';
export const I = 'fo:font-style="italic" style:font-style-asian="italic" style:font-style-complex="italic"';
const U = 'style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"';
export const SZ = n => `fo:font-size="${n}pt" style:font-size-asian="${n}pt" style:font-size-complex="${n}pt"`;
export const AUTO_STYLES = `<office:automatic-styles>
  <style:style style:name="THd" style:family="table"><style:table-properties style:width="${W}cm" table:align="margins" fo:margin-bottom="0.1cm"/></style:style>
  <style:style style:name="THdBreak" style:family="table"><style:table-properties style:width="${W}cm" table:align="margins" fo:margin-bottom="0.1cm" fo:break-before="page"/></style:style>
  ${colW.map((w,i) => `<style:style style:name="THd.${'ABCDEFG'[i]}" style:family="table-column"><style:table-column-properties style:column-width="${w}"/></style:style>`).join('')}
  <style:style style:name="TBand" style:family="table"><style:table-properties style:width="${W}cm" table:align="margins" fo:margin-bottom="0.1cm"/></style:style>
  <style:style style:name="TBand.A" style:family="table-column"><style:table-column-properties style:column-width="${W}cm"/></style:style>
  <style:style style:name="TBox" style:family="table"><style:table-properties style:width="${WB}cm" fo:margin-left="1.6cm" table:align="left" fo:margin-top="0.05cm" fo:margin-bottom="0.05cm"/></style:style>
  <style:style style:name="TBox.A" style:family="table-column"><style:table-column-properties style:column-width="${WB}cm"/></style:style>
  <style:style style:name="TCart.A" style:family="table-column"><style:table-column-properties style:column-width="4.4cm"/></style:style>
  <style:style style:name="TCart.B" style:family="table-column"><style:table-column-properties style:column-width="${(WB-4.4).toFixed(2)}cm"/></style:style>
  <style:style style:name="CCartT" style:family="table-cell"><style:table-cell-properties style:vertical-align="top" fo:padding="0.03cm" fo:border-top="0.5pt solid #000000" fo:border-bottom="none" fo:border-left="none" fo:border-right="none"/></style:style>
  <style:style style:name="CCartM" style:family="table-cell"><style:table-cell-properties style:vertical-align="top" fo:padding="0.03cm" fo:border="none"/></style:style>
  <style:style style:name="CCartB" style:family="table-cell"><style:table-cell-properties style:vertical-align="top" fo:padding="0.03cm" fo:border-bottom="0.5pt solid #000000" fo:border-top="none" fo:border-left="none" fo:border-right="none"/></style:style>
  <style:style style:name="TBordT.A" style:family="table-column"><style:table-column-properties style:column-width="${(W-2.4).toFixed(2)}cm"/></style:style>
  <style:style style:name="TBordT.B" style:family="table-column"><style:table-column-properties style:column-width="2.4cm"/></style:style>
  <style:style style:name="TBord.A" style:family="table-column"><style:table-column-properties style:column-width="2.4cm"/></style:style>
  <style:style style:name="TBord.B" style:family="table-column"><style:table-column-properties style:column-width="${(W-2.4).toFixed(2)}cm"/></style:style>
  <style:style style:name="TIP.A" style:family="table-column"><style:table-column-properties style:column-width="4.5cm"/></style:style>
  <style:style style:name="TIP.B" style:family="table-column"><style:table-column-properties style:column-width="9cm"/></style:style>
  <style:style style:name="TIP.C" style:family="table-column"><style:table-column-properties style:column-width="3.5cm"/></style:style>
  <style:style style:name="TSig" style:family="table"><style:table-properties style:width="${W}cm" table:align="margins" fo:margin-top="0.3cm"/></style:style>
  <style:style style:name="TSig.A" style:family="table-column"><style:table-column-properties style:column-width="${(W/2).toFixed(2)}cm"/></style:style>
  <style:style style:name="RSig" style:family="table-row"><style:table-row-properties style:min-row-height="2.6cm"/></style:style>
  <style:style style:name="CB" style:family="table-cell"><style:table-cell-properties style:vertical-align="middle" fo:padding="0.06cm" fo:border="0.5pt solid #000000"/></style:style>
  <style:style style:name="CN" style:family="table-cell"><style:table-cell-properties style:vertical-align="middle" fo:padding="0.04cm" fo:border="none"/></style:style>
  <style:style style:name="CHd" style:family="table-cell"><style:table-cell-properties style:vertical-align="middle" fo:padding="0.04cm" fo:border="0.5pt solid #000000" fo:background-color="#d9e2f3"/></style:style>
  <style:style style:name="CBand" style:family="table-cell"><style:table-cell-properties style:vertical-align="middle" fo:padding="0.04cm" fo:border="0.5pt solid #000000" fo:background-color="#b4c7e7"/></style:style>
  ${pStyle('Pn','fo:text-align="start"', SZ(10))}
  ${pStyle('Pgap','', SZ(7))}
  ${pStyle('Pc','fo:text-align="center"', SZ(9))}
  ${pStyle('Pcl','fo:text-align="center"', SZ(7)+' '+I)}
  ${pStyle('Pcv','fo:text-align="center"', SZ(9)+' '+B)}
  ${pStyle('Pct','fo:text-align="center"', SZ(9.5)+' '+B)}
  ${pStyle('Pcb','fo:text-align="center"', SZ(10)+' '+B)}
  ${pStyle('Psig','fo:text-align="center"', SZ(10)+' '+B+' '+U)}
  ${pStyle('Pind','fo:margin-left="1.6cm" fo:text-align="justify"', SZ(10))}
  ${pStyle('PindB','fo:margin-left="1.6cm" fo:text-align="justify"', SZ(10)+' '+B)}
  ${pStyle('Pid','fo:margin-left="2.6cm" fo:text-align="start"', SZ(10))}
  ${pStyle('Pbox','fo:text-align="justify"', SZ(10))}
  ${pStyle('Pip','fo:text-align="start"', SZ(8.5))}
  ${pStyle('Pcart','fo:text-align="justify"', SZ(9))}
  <style:style style:name="TSer" style:family="table"><style:table-properties style:width="${W}cm" table:align="margins"/></style:style>
  <style:style style:name="TSerBreak" style:family="table"><style:table-properties style:width="${W}cm" table:align="margins" fo:break-before="page"/></style:style>
  ${pStyle('PserL','fo:text-align="start"', SZ(9))}
  ${pStyle('PserR','fo:text-align="end"', SZ(10))}
  ${pStyle('PserGap','fo:margin-top="2.2cm"', SZ(10))}
  ${pStyle('PserT','fo:text-align="center" fo:margin-bottom="0.15cm"', SZ(12)+' '+B)}
  ${pStyle('Psig2','fo:text-align="center" fo:margin-top="0.4cm"', SZ(10)+' '+B+' '+U)}
  ${pStyle('Psigr','fo:text-align="end" fo:margin-top="0.2cm"', SZ(10)+' '+B+' '+U)}
  ${pStyle('PindJ','fo:margin-left="1.6cm" fo:text-align="justify" fo:text-indent="1cm" fo:margin-bottom="0.1cm"', SZ(10))}
  ${pStyle('PbordT','fo:text-align="center" fo:margin-top="0.25cm" fo:margin-bottom="0.25cm"', SZ(15)+' '+B+' '+I)}
  ${pStyle('PbordN','fo:text-align="center"', SZ(22)+' '+B)}
  ${pStyle('PcartL','fo:text-align="start"', SZ(9)+' '+I)}
  ${pStyle('Pipb','fo:text-align="center"', SZ(8.5)+' '+B)}
  ${pStyle('Prap','fo:margin-left="1.6cm" fo:text-align="justify"', SZ(8.5)+' '+I)}
  ${pStyle('Psmall','fo:margin-left="1.6cm" fo:text-align="start"', SZ(8.5))}
  ${pStyle('Psecret','fo:margin-left="1.6cm" fo:text-align="justify"', SZ(9)+' '+B)}
  ${pStyle('Pfoot','fo:margin-left="1.6cm" fo:margin-top="0.15cm" fo:text-align="start"', SZ(7.5)+' '+I)}
  ${tStyle('Tb', B)}${tStyle('Ti', I)}${tStyle('Tbi', B+' '+I)}${tStyle('Tu', U)}${tStyle('Tbu', B+' '+U)}${tStyle('Thl','fo:background-color="#ffff00"')}${tStyle('Turg',B+' fo:background-color="#ffff00"')}
</office:automatic-styles>`;
export const STYLES_XML = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS}>
<office:font-face-decls><style:font-face style:name="Arial" svg:font-family="Arial" style:font-family-generic="swiss"/></office:font-face-decls>
<office:styles>
  <style:default-style style:family="paragraph"><style:text-properties style:font-name="Arial" fo:font-size="10pt" fo:language="fr" fo:country="FR"/></style:default-style>
  <style:style style:name="Standard" style:family="paragraph" style:class="text"><style:text-properties style:font-name="Arial" fo:font-size="10pt"/></style:style>
</office:styles>
<office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin-top="1cm" fo:margin-bottom="1cm" fo:margin-left="1.2cm" fo:margin-right="1.2cm"/></style:page-layout></office:automatic-styles>
<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1"/></office:master-styles>
</office:document-styles>`;
export const MANIFEST = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
 <manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;
const odtContent = docs => `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS}>
<office:font-face-decls><style:font-face style:name="Arial" svg:font-family="Arial" style:font-family-generic="swiss"/></office:font-face-decls>
${AUTO_STYLES}
<office:body><office:text>${docs.map((d,i) => d(i === 0)).join('')}</office:text></office:body>
</office:document-content>`;

/* --- générateur ZIP minimal (sans compression), suffisant pour un .odt --- */
// docs : ce que rend odtRequisition, un par réquisition. images : [[nom dans Pictures/, octets PNG]].
export function composerOdt(docs){
  tblN = 0; viderImages();
  return {contenu: odtContent(docs), images: imagesPosees()};
}
export const odtBlob = docs => {
  const {contenu, images} = composerOdt(docs);
  const manifeste = images.length ? MANIFEST.replace('</manifest:manifest>', images.map(([f]) => ` <manifest:file-entry manifest:full-path="Pictures/${f}" manifest:media-type="image/png"/>\n`).join('') + '</manifest:manifest>') : MANIFEST;
  return zip([['mimetype','application/vnd.oasis.opendocument.text'],['META-INF/manifest.xml',manifeste],['styles.xml',STYLES_XML],['content.xml',contenu], ...images.map(([f, o]) => ['Pictures/' + f, o])], 'application/vnd.oasis.opendocument.text');
};
