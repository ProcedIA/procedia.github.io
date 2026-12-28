// Attestation de fin de mission : remplissage du formulaire officiel (PDF), sans page ni réglages.
// Partagé par l'éditeur des réquisitions et par l'application du téléphone.
// Le formulaire et sa description (attestation-officielle.meta.json) sont fournis par l'appelant.
import { octetsDe, placeMarianne } from './requisitions/mariannes.js';
import { traitsEnPdf } from './requisitions/signature.js';
import { ajusterTexte, premiereLigne, interligne } from './champs-pdf.js';

// Correspondance des champs du formulaire officiel (version 01 du 22/10/2024)
const AF = {
  ref:'Texte7', jur:'Texte8', presta:'Texte1', adresse:'Texte2', mail:'Adresse e-mail48_es_:signer:email', tel:'Texte4',
  cosp:'COSP', noncosp:'non COSP', nonconc:'non concerné', autorite:'Texte5', service:'Texte6',
  gav:'Case à cocher2', gavInit:'Case à cocher1', gavProl:'Case à cocher21',
  sang:'Case à cocher11', prel:'Case à cocher9', prelDate:'Texte9', itt:'Case à cocher12',
  exp:'Case à cocher13', expMed:'Case à cocher29', expPsychiatre:'Case à cocher30', expPsycho:'Case à cocher31', expMedPsy:'Case à cocher32', expHors:'Case à cocher14',
  tox:'Case à cocher15', gen:'Case à cocher33',
  autre:'Case à cocher3', autreTxt:'Texte38', rapport:'Texte39',
  interp:'Case à cocher25', iDate:'Texte36', iDebH:'Texte32', iDebM:'Texte33', iFinH:'Texte34', iFinM:'Texte35', iSite:'Case à cocher5', iDom:'Case à cocher6',
  trad:'Case à cocher20', tDate:'Texte37', tPages:'Texte40', tSite:'Case à cocher7', tDom:'Case à cocher8',
  retr:'Case à cocher34', rDate:'Texte43', rDebH:'Texte45', rDebM:'Texte46', rFinH:'Texte47', rFinM:'Texte48', rSite:'Case à cocher50', rDom:'Case à cocher51',
  signNom:'Texte41', faitA:'Texte44', le:'Date49_es_:signer:date',
};
export const ATT_TYPES = {
  autre:  'Autre prestation (transport de corps, examen, mise à disposition…)',
  interp: 'Interprétariat',
  trad:   'Traduction écrite',
  retr:   "Retranscription d'écoutes téléphoniques",
  itt:    "Examen d'une victime avec fixation du taux d'incapacité (ITT)",
  sang:   'Examen clinique et prise de sang',
  prel:   'Examen clinique et prélèvement biologique',
  gav:    'Examen de compatibilité avec la garde à vue',
  exp:    'Expertise (médicale, psychiatrique, psychologique…)',
  tox:    'Analyse(s) toxicologique(s)',
  gen:    'Analyse(s) génétique(s)',
};
// largeurs Helvetica (caractères 32 à 126), pour dimensionner le texte dans les champs
const HELV_W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const latin1 = t => String(t || '').replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/[^\x00-\xff]/g, '?').replace(/[\r\n\t]+/g, ' ');
const baseCh = c => c.normalize('NFD')[0];
const txtW = (t, fs) => [...t].reduce((a, c) => { const k = baseCh(c).charCodeAt(0); return a + (k >= 32 && k <= 126 ? HELV_W[k - 32] : 556); }, 0) * fs / 1000;
const pdfStr = t => '(' + t.replace(/[\\()]/g, m => '\\' + m) + ')';
const pdfUtf16 = t => { let h = 'FEFF'; for (const c of String(t)) { const cp = c.codePointAt(0); if (cp > 0xffff){ const v = cp - 0x10000; h += ((0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 0x3ff)).toString(16)).toUpperCase().padStart(8,'0'); } else h += cp.toString(16).toUpperCase().padStart(4, '0'); } return '<' + h + '>'; };
function wrapLines(t, fs, w){
  const out = []; let cur = '';
  for (const word of t.split(' ')){
    const tryL = cur ? cur + ' ' + word : word;
    if (txtW(tryL, fs) <= w || !cur) cur = tryL; else { out.push(cur); cur = word; }
  }
  if (cur) out.push(cur);
  return out;
}
// flux d'apparence d'un champ texte (affichage identique dans toutes les visionneuses) : le texte tient dans la case,
// 9 pt au plus ; `coupe` signale un texte trop long, terminé par « ... »
function textAppearance(f, value){
  const W = f.w, H = f.h, pad = 2;
  const a = ajusterTexte(latin1(value), W, H, {multiligne: !!f.ml, mesure: txtW});
  const fs = a.taille, lead = interligne(fs);
  let y = premiereLigne(H, fs, a.lignes.length), ops = '';
  for (const l of a.lignes){
    const lw = txtW(l, fs);
    const x = f.q === 2 ? W - pad - lw : f.q === 1 ? (W - lw) / 2 : pad;
    ops += `BT /Helv ${fs.toFixed(1)} Tf 0 g ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(l)} Tj ET\n`;
    y -= lead;
  }
  return {ap: `/Tx BMC\nq 1 1 ${(W-2).toFixed(2)} ${(H-2).toFixed(2)} re W n\n${ops}Q\nEMC\n`, fs, coupe: a.coupe, lignes: a.lignes.length};
}
// Le formulaire officiel laisse la taille de police « automatique » : une visionneuse qui redessine le champ grossit
// alors le texte jusqu'à remplir la case. On inscrit la taille retenue dans le champ.
// Texte d'une seule ligne dans une case « multiligne » : la case redevient d'une ligne, sinon ces mêmes visionneuses
// (Aperçu sur Mac) collent le texte en haut de la case et le rognent.
const tailleFixe = (head, fs, uneLigne) => (uneLigne ? head.replace(/\/Ff\s+4096\s*/, '') : head).replace(/\/DA\s*\((?:[^()\\]|\\.)*\)\s*/, '') + `/DA (/Helv ${fs.toFixed(1)} Tf 0 g)\n`;
const AT_SIGNATURE = 'Bloc de signature50_es_:signer:signatureblock';
const nombresDe = (dict, cle) => dict.match(new RegExp(`/${cle}\\s*\\[([^\\]]*)\\]`))[1].trim().split(/\s+/).map(Number);
// Page qui porte un champ, lue dans le formulaire lui-même : la description déjà reçue par un téléphone ne la donne pas.
function pageDuChamp(base, champ){
  const [, num, gen] = champ.dict.match(/\/P\s+(\d+)\s+(\d+)\s+R/), latin = new TextDecoder('latin1').decode(base);
  const debut = latin.search(new RegExp(`[\\r\\n]${num} ${gen} obj\\b`)), corps = latin.indexOf('<<', debut);
  return {num: +num, gen: +gen, dict: latin.slice(corps, latin.indexOf('endobj', corps)).trim()};
}
// remplit le PDF par une mise à jour incrémentale (le formulaire d'origine reste intact et modifiable)
// `meta` : description des champs du formulaire ; `ajouts` : { marianne (partie visible, voir cadrerMarianne), signature }.
export function remplirAttestation(base, meta, values, ajouts = {}){
  const M = meta;
  let next = M.size, out = '', off = base.length;
  const entries = [], coupes = [];
  const add = (num, gen, body) => { entries.push([num, gen, off + out.length]); out += `${num} ${gen} obj\n${body}\nendobj\n`; };
  for (const [name, val] of Object.entries(values)){
    const f = M.fields[name]; if (!f) continue;
    const head = f.dict.slice(0, f.dict.lastIndexOf('>>'));
    if (f.ft === 'Btn'){
      if (!val) continue;
      if (f.kid){   // champ parent (valeur) + case visible enfant (état d'affichage)
        add(f.obj, f.gen, `${head}/V /Oui\n>>`);
        add(f.kid.obj, f.kid.gen, `${f.kid.dict.slice(0, f.kid.dict.lastIndexOf('>>'))}/AS /Oui\n>>`);
      } else add(f.obj, f.gen, `${head}/V /Oui\n/AS /Oui\n>>`);
      continue;
    }
    const v = String(val ?? '').trim(); if (!v) continue;
    const a = textAppearance(f, v), ap = a.ap, apNum = next++;
    if (a.coupe) coupes.push(name);
    add(apNum, 0, `<< /Type /XObject /Subtype /Form /BBox [0 0 ${f.w} ${f.h}] /Resources << /Font << /Helv ${M.helv} 0 R >> >> /Length ${ap.length} >>\nstream\n${ap}endstream`);
    add(f.obj, f.gen, `${tailleFixe(head, a.fs, a.lignes === 1)}/V ${pdfUtf16(v)}\n/AP << /N ${apNum} 0 R >>\n>>`);
  }
  // Marianne de l'unité : dessinée dans la page, car à sa vraie taille elle dépasse la case de signature.
  // Signature tracée : dans la case, à gauche, par-dessus la Marianne (alors poussée au bord droit de la case).
  const bloc = M.fields[AT_SIGNATURE];
  if (bloc && ajouts.marianne){
    const {num, gen, dict} = pageDuChamp(base, bloc), [px0, py0, px1, py1] = nombresDe(dict, 'MediaBox'), [x0, y0, x1, y1] = nombresDe(bloc.dict, 'Rect');
    const m = ajouts.marianne, t = placeMarianne(m, {x: x0 - px0, y: y0 - py0, w: x1 - x0, h: y1 - y0}, {w: px1 - px0, h: py1 - py0}, !!ajouts.signature);
    let bin = ''; const jpg = octetsDe(m.jpg);
    for (let k = 0; k < jpg.length; k += 8192) bin += String.fromCharCode.apply(null, jpg.subarray(k, k + 8192));
    const imNum = next++, avant = next++, apres = next++;
    add(imNum, 0, `<< /Type /XObject /Subtype /Image /Width ${m.w} /Height ${m.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bin.length} >>\nstream\n${bin}\nendstream`);
    const ops = `\nQ q /GSMarianne gs ${t.w.toFixed(2)} 0 0 ${t.h.toFixed(2)} ${(px0 + t.x).toFixed(2)} ${(py0 + t.y).toFixed(2)} cm /ImMarianne Do Q\n`;
    add(avant, 0, '<< /Length 2 >>\nstream\nq\n\nendstream');   // le dessin d'origine, encadré, ne dérègle pas la position du cachet
    add(apres, 0, `<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`);
    add(num, gen, dict.replace(/\/Contents\s+(\d+\s+\d+\s+R)/, `/Contents [ ${avant} 0 R $1 ${apres} 0 R ]`)
      .replace(/\/XObject\s*<</, `/XObject << /ImMarianne ${imNum} 0 R`)
      .replace(/\/ExtGState\s*<</, '/ExtGState << /GSMarianne << /Type /ExtGState /BM /Multiply >>'));   // le blanc de l'image ne masque pas le texte du formulaire
  }
  if (bloc && ajouts.signature){
    const W = bloc.w, H = bloc.h, pad = 3, apNum = next++, head = bloc.dict.slice(0, bloc.dict.lastIndexOf('>>'));
    const ops = traitsEnPdf(ajouts.signature, {x: pad, y: pad, w: W * (ajouts.marianne ? 0.6 : 1) - 2 * pad, h: H - 2 * pad});
    add(apNum, 0, `<< /Type /XObject /Subtype /Form /BBox [0 0 ${W} ${H}] /Resources << >> /Length ${ops.length} >>\nstream\n${ops}endstream`);
    add(bloc.obj, bloc.gen, `${head}/Ff 1\n/AP << /N ${apNum} 0 R >>\n>>`);
  }
  entries.sort((a, b) => a[0] - b[0]);
  const xrefOff = off + out.length;
  let xref = 'xref\n';
  for (const [num, gen, o] of entries) xref += `${num} 1\n${String(o).padStart(10, '0')} ${String(gen).padStart(5, '0')} n \n`;
  const id = M.id ? ` /ID [<${M.id[0]}> <${M.id[1]}>]` : '';
  out += xref + `trailer\n<< /Size ${next} /Root ${M.root} 0 R${M.info ? ` /Info ${M.info} 0 R` : ''} /Prev ${M.prev}${id} >>\nstartxref\n${xrefOff}\n%%EOF\n`;
  const upd = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) upd[i] = out.charCodeAt(i) & 0xff;
  const res = new Uint8Array(base.length + upd.length); res.set(base); res.set(upd, base.length);
  res.coupes = coupes;   // champs dont le texte, trop long, a été coupé
  return res;
}

function dateCourte(iso){ if (!iso) return ''; const [y,m,d] = iso.split('-'); return `${d}/${m}/${y}`; }
const hhmm = t => (t || '').split(':');
// Saisie de l'attestation → valeur de chaque champ du formulaire officiel.
// s = { ref, jur, presta, adresse, mail, tel, statut, autorite, service, sign, faitA, dateDoc, type, txt, date, heure, fin, pages, lieu, gavType, expType }
export function valeursAttestation(s){
  const a = k => String(s[k] ?? '').trim(), type = s.type, val = {};
  const ref = a('ref'), d = a('dateDoc');
  Object.assign(val, {[AF.ref]: ref, [AF.jur]: a('jur'), [AF.presta]: a('presta'), [AF.adresse]: a('adresse'), [AF.mail]: a('mail'), [AF.tel]: a('tel'),
    [AF.autorite]: a('autorite'), [AF.service]: a('service'), [AF.signNom]: a('sign'), [AF.faitA]: a('faitA'), [AF.le]: dateCourte(d)});
  const st = a('statut'); if (st) val[AF[st]] = true;
  const pd = a('date'), jourDate = iso => iso ? new Date(iso + 'T12:00').toLocaleDateString('fr-FR', {weekday:'long'}).toUpperCase() + ' ' + dateCourte(iso) : '';
  const site = a('lieu');
  if (type === 'autre'){ val[AF.autre] = true; val[AF.autreTxt] = a('txt'); val[AF.rapport] = dateCourte(pd); }
  if (type === 'interp'){ val[AF.interp] = true; val[AF.iDate] = jourDate(pd); const [h1,m1] = hhmm(a('heure')), [h2,m2] = hhmm(a('fin'));
    Object.assign(val, {[AF.iDebH]: h1, [AF.iDebM]: m1, [AF.iFinH]: h2, [AF.iFinM]: m2}); val[site === 'dom' ? AF.iDom : AF.iSite] = true; }
  if (type === 'trad'){ val[AF.trad] = true; val[AF.tDate] = dateCourte(pd); val[AF.tPages] = a('pages'); val[site === 'dom' ? AF.tDom : AF.tSite] = true; }
  if (type === 'retr'){ val[AF.retr] = true; val[AF.rDate] = jourDate(pd); const [h1,m1] = hhmm(a('heure')), [h2,m2] = hhmm(a('fin'));
    Object.assign(val, {[AF.rDebH]: h1, [AF.rDebM]: m1, [AF.rFinH]: h2, [AF.rFinM]: m2}); val[site === 'dom' ? AF.rDom : AF.rSite] = true; }
  if (type === 'itt'){ val[AF.itt] = true; val[AF.rapport] = dateCourte(pd); }
  if (type === 'sang' || type === 'prel'){ val[AF[type]] = true; val[AF.prelDate] = [dateCourte(pd), a('heure').replace(':', 'h')].filter(Boolean).join(' à '); }
  if (type === 'gav'){ val[AF.gav] = true; val[a('gavType') === 'prol' ? AF.gavProl : AF.gavInit] = true; }
  if (type === 'exp'){ val[AF.exp] = true; val[AF[a('expType')]] = true; val[AF.rapport] = dateCourte(pd); }
  if (type === 'tox' || type === 'gen'){ val[AF[type]] = true; val[AF.rapport] = dateCourte(pd); }
  return val;
}
// Ce qu'il reste à saisir avant d'éditer (libellés affichés à l'écran).
export function manquesAttestation(s){
  const a = k => String(s[k] ?? '').trim(), miss = [];
  if (!a('ref')) miss.push("référence de l'affaire");
  if (!a('presta')) miss.push('prestataire');
  if (s.type === 'autre' && !a('txt')) miss.push('prestation réalisée');
  if (['interp','retr'].includes(s.type) && (!a('heure') || !a('fin'))) miss.push('heures de début et de fin');
  return miss;
}

// « CODE/PV/ANNEE » → { code, pv, annee } ; null si la référence n'a pas cette forme.
export function lireReference(ref){
  const m = String(ref || '').trim().match(/^(\d{1,5})\s*\/\s*(\d{1,5})\s*\/\s*(\d{2,4})$/);
  return m ? {code: m[1], pv: m[2], annee: m[3]} : null;
}

// Document signé : l'aspect de chaque champ est dessiné dans la page, puis les champs disparaissent. Plus rien n'est
// modifiable dans une visionneuse. (form.flatten() de pdf-lib refuse ce formulaire : des cases n'ont pas d'aspect.)
export async function figerPdf(octets){
  if (!window.PDFLib) await import('/vendor/pdf-lib.min.js');
  const L = window.PDFLib, N = L.PDFName.of;
  const doc = await L.PDFDocument.load(octets), ctx = doc.context;
  let n = 0;
  for (const page of doc.getPages()){
    const annots = page.node.Annots();
    if (!annots) continue;
    const gardees = [];
    for (let i = 0; i < annots.size(); i++){
      const w = ctx.lookup(annots.get(i), L.PDFDict);
      if (w.lookup(N('Subtype')) !== N('Widget')){ gardees.push(annots.get(i)); continue; }
      const drapeaux = w.lookup(N('F')), ap = w.lookup(N('AP'));
      if (drapeaux && drapeaux.asNumber() & 2 || !(ap instanceof L.PDFDict)) continue;   // champ caché, ou sans aspect
      let ref = ap.get(N('N')), aspect = ctx.lookup(ref);
      if (aspect instanceof L.PDFDict){   // case à cocher : un aspect par état
        ref = aspect.get(w.lookup(N('AS')) || N('Off'));
        aspect = ref && ctx.lookup(ref);
      }
      if (!(aspect instanceof L.PDFStream) || !(ref instanceof L.PDFRef)) continue;
      const nombres = (d, cle) => { const t = d.lookup(N(cle)); return t ? t.asArray().map(x => ctx.lookup(x).asNumber()) : null; };
      const [x0, y0, x1, y1] = nombres(w, 'Rect'), [b0, b1, b2, b3] = nombres(aspect.dict, 'BBox') || [0, 0, x1 - x0, y1 - y0];
      const kx = b2 === b0 ? 1 : (x1 - x0) / (b2 - b0), ky = b3 === b1 ? 1 : (y1 - y0) / (b3 - b1);
      // Aspect posé comme un objet ordinaire de la page.
      aspect.dict.set(N('Type'), N('XObject')); aspect.dict.set(N('Subtype'), N('Form'));
      const nom = N(`Fige${++n}`);
      page.node.setXObject(nom, ref);
      page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(kx, 0, 0, ky, x0 - b0 * kx, y0 - b1 * ky), L.drawObject(nom), L.popGraphicsState());
    }
    page.node.set(N('Annots'), ctx.obj(gardees));
  }
  doc.catalog.delete(N('AcroForm'));
  return doc.save({updateFieldAppearances: false});
}
