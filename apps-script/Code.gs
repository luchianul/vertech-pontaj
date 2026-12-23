/* =====================================================================
   VerTech Pontaj — SERVER (Google Apps Script)
   ---------------------------------------------------------------------
   Unde se pune: în Google Sheet-ul NOU → Extensii → Apps Script →
   șterge tot ce e în Code.gs și lipește acest fișier.

   Ce face:
   - păstrează toate datele în foile acestui Google Sheet
   - răspunde la cererile aplicației (web, Android, PC, iPhone) prin doPost
   - fiecare utilizator are un link personal cu cod secret (?u=...)
   - panoul admin este protejat cu PIN
   - meniul „VerTech” din Sheet: configurare, PIN, import date vechi
   ===================================================================== */

const CONFIG = {
  // Adresa aplicației publicate pe GitHub Pages (linkurile utilizatorilor pornesc de aici)
  APP_URL: 'https://luchianul.github.io/vertech-pontaj/',
  // Sheet-ul vechi „Jesus 2027”, folosit doar pentru importul datelor
  OLD_SPREADSHEET_ID: '16HHxst25_yeb68r8a-L941sByUeyreW91ZzWfMYPuI4',
  // Tarife implicite pentru utilizatorii noi
  TARIF_H: 30,
  TARIF_KM: 0.45,
  // Cât timp rămâne conectat adminul pe un dispozitiv (zile)
  ADMIN_SESSION_DAYS: 30
};

/* =====================================================================
   STRUCTURA FOILOR
   [câmp în aplicație, titlu coloană în Sheet]; „text” = coloane păstrate ca text
   ===================================================================== */
const SCHEMA = {
  users:  { sheet: 'Utilizatori', text: ['slug', 'nume', 'data', 'rol', 'token', 'taburi'],
            cols: [['id', 'ID'], ['slug', 'Slug'], ['nume', 'NumeAfisat'], ['data', 'DataCreare'], ['activ', 'Activ'], ['rol', 'Rol'], ['token', 'CodLink'], ['tH', 'TarifH'], ['tK', 'TarifKm'], ['taburi', 'Taburi']] },
  jurnal: { sheet: 'Jurnal', text: ['id', 'slug', 'data', 'in', 'out', 'strada'],
            cols: [['id', 'ID'], ['slug', 'Utilizator'], ['data', 'Data'], ['in', 'In'], ['out', 'Out'], ['strada', 'Strada'], ['ore', 'Ore'], ['km', 'KM'], ['parcare', 'Parcare'], ['cash', 'Cash'], ['tH', 'TarifH'], ['tK', 'TarifKm']] },
  plati:  { sheet: 'Plati', text: ['slug', 'data'],
            cols: [['slug', 'Utilizator'], ['an', 'An'], ['sapt', 'Saptamana'], ['data', 'DataPlata']] },
  facturi:{ sheet: 'Facturi', text: ['id', 'slug', 'numar', 'saptamani', 'dataCreare', 'obs', 'status'],
            cols: [['id', 'ID'], ['slug', 'Utilizator'], ['numar', 'Numar'], ['saptamani', 'Saptamani'], ['totalH', 'TotalH'], ['totalKM', 'TotalKM'], ['totalParcare', 'TotalParcare'], ['total', 'Total'], ['an', 'An'], ['dataCreare', 'DataCreare'], ['obs', 'Observatii'], ['avans', 'Avans'], ['status', 'Status']] },
  links:  { sheet: 'LinkuriExterne', text: ['nume', 'url', 'data', 'api'],
            cols: [['id', 'ID'], ['nume', 'Nume'], ['url', 'URL'], ['data', 'DataCreare'], ['api', 'AdresaAPI']] },
  ch:     { sheet: 'ChantiersListe', text: ['id', 'slug', 'nume', 'data', 'bons', 'autor'],
            cols: [['id', 'ID'], ['slug', 'Slug'], ['nume', 'Nom'], ['data', 'DataCreare'], ['bons', 'Bons'], ['modif', 'Modif'], ['autor', 'Autor']] },
  items:  { sheet: 'ChantiersItems', text: ['id', 'chId', 'slug', 'tip', 'text', 'status', 'data', 'autor', 'qte', 'modPar', 'modLe'],
            cols: [['id', 'ID'], ['chId', 'ChantierID'], ['slug', 'Slug'], ['tip', 'Tip'], ['text', 'Text'], ['status', 'Status'], ['data', 'Data'], ['autor', 'Autor'], ['qte', 'Qte'], ['modPar', 'ModifPar'], ['modLe', 'ModifLe']] },
  fin:    { sheet: 'FinanteChantiers', text: ['id', 'nom', 'data', 'suiviId', 'santier'],
            cols: [['id', 'ID'], ['nom', 'Nom'], ['facture', 'Facture'], ['mo', 'MainOeuvre'], ['data', 'DataCreare'], ['budget', 'Budget'], ['suiviId', 'SuiviID'], ['santier', 'SantierPontaj']] },
  finMat: { sheet: 'FinanteMateriaux', text: ['id', 'chId', 'desc', 'data', 'url', 'cat'],
            cols: [['id', 'ID'], ['chId', 'ChantierID'], ['desc', 'Description'], ['montant', 'Montant'], ['data', 'Date'], ['url', 'PDF'], ['cat', 'Categorie']] },
  abs:    { sheet: 'Absences', text: ['slug', 'data', 'tip'],
            cols: [['slug', 'Utilizator'], ['data', 'Data'], ['tip', 'Tip']] }
};

const STATUTS = { materiel: ['A commander', 'Commandé', 'Livré'], probleme: ['Ouvert', 'Résolu'], afaire: ['À faire', 'Fait'], suppl: ['À facturer', 'Facturé'] };
const TABS_DEF = { stats: true, facturi: true, santiere: true, suivi: true };

/* =====================================================================
   ACCES LA FOI (citire / scriere)
   ===================================================================== */
function sh_(key) {
  const s = SCHEMA[key];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(s.sheet);
  if (!sh) {
    sh = ss.insertSheet(s.sheet);
    sh.getRange(1, 1, 1, s.cols.length).setValues([s.cols.map(c => c[1])]).setFontWeight('bold').setBackground('#EEF0FF');
    sh.setFrozenRows(1);
    s.cols.forEach((c, i) => { if (s.text.indexOf(c[0]) !== -1) sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@'); });
  } else if (sh.getLastColumn() < s.cols.length) {
    sh.getRange(1, 1, 1, s.cols.length).setValues([s.cols.map(c => c[1])]).setFontWeight('bold').setBackground('#EEF0FF');
  }
  return sh;
}
function tz_() { return Session.getScriptTimeZone(); }
function cellText_(v) {
  if (v instanceof Date) return v.getFullYear() < 1901 ? Utilities.formatDate(v, tz_(), 'HH:mm') : Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : String(v);
}
function all_(key) {
  const s = SCHEMA[key], sh = sh_(key), n = sh.getLastRow();
  if (n < 2) return [];
  const vals = sh.getRange(2, 1, n - 1, s.cols.length).getValues();
  const out = [];
  vals.forEach((r, i) => {
    if (r.every(v => v === '' || v === null)) return;
    const o = { _row: i + 2 };
    s.cols.forEach((c, j) => {
      const v = r[j];
      o[c[0]] = s.text.indexOf(c[0]) !== -1 ? cellText_(v) : (v instanceof Date ? cellText_(v) : v);
    });
    out.push(o);
  });
  return out;
}
function fmts_(key, n) { const s = SCHEMA[key]; const row = s.cols.map(c => s.text.indexOf(c[0]) !== -1 ? '@' : 'General'); const a = []; for (let i = 0; i < n; i++) a.push(row); return a; }
function rowOf_(key, o) { return SCHEMA[key].cols.map(c => { const v = o[c[0]]; return v === undefined || v === null ? '' : v; }); }
function append_(key, objs) {
  objs = [].concat(objs);
  if (!objs.length) return;
  const sh = sh_(key), start = sh.getLastRow() + 1, w = SCHEMA[key].cols.length;
  const rng = sh.getRange(start, 1, objs.length, w);
  rng.setNumberFormats(fmts_(key, objs.length));
  rng.setValues(objs.map(o => rowOf_(key, o)));
}
function update_(key, o) {
  const rng = sh_(key).getRange(o._row, 1, 1, SCHEMA[key].cols.length);
  rng.setNumberFormats(fmts_(key, 1));
  rng.setValues([rowOf_(key, o)]);
}
function remove_(key, pred) {
  const sh = sh_(key);
  const rows = all_(key).filter(pred).map(o => o._row).sort((a, b) => b - a);
  rows.forEach(r => sh.deleteRow(r));
  return rows.length;
}

/* =====================================================================
   UTILITARE
   ===================================================================== */
const r2_ = n => Math.round((+n || 0) * 100) / 100;
const num_ = (v, d) => (v === '' || v === null || v === undefined || isNaN(+v)) ? d : +v;
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }
function uid_() { return Utilities.getUuid().replace(/-/g, '').substring(0, 8); }
function safeTxt_(t) { t = String(t === null || t === undefined ? '' : t).trim(); return /^[=+@-]/.test(t) ? ' ' + t : t; }
function isoWeek_(ds) {
  const p = String(ds).split('-').map(Number);
  const t = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const ys = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { an: t.getUTCFullYear(), sapt: Math.ceil(((t - ys) / 864e5 + 1) / 7) };
}
function calcOre_(a, b) {
  if (!a || !b) return 0;
  const x = String(a).split(':').map(Number), y = String(b).split(':').map(Number);
  let d = y[0] * 60 + y[1] - (x[0] * 60 + x[1]);
  if (d < 0) d += 1440;
  return r2_(d / 60);
}
function slugify_(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function parseStrada_(str, totalH) {
  str = String(str || '').trim();
  if (!str) return [];
  const out = [];
  str.split(' + ').forEach(p => {
    p = p.trim(); if (!p) return;
    const m = p.match(/^(.*?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*h\s*\)$/i);
    if (m) out.push({ nume: m[1].trim(), ore: parseFloat(m[2].replace(',', '.')) });
    else out.push({ nume: p, ore: null });
  });
  if (out.length === 1 && out[0].ore === null) out[0].ore = totalH;
  return out;
}
function santKey_(n) { return String(n || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function hiddenSant_() { return json_(PropertiesService.getScriptProperties().getProperty('SANT_HIDDEN'), []); }
function setHiddenSant_(l) { PropertiesService.getScriptProperties().setProperty('SANT_HIDDEN', JSON.stringify(l)); }
function newToken_(slug) { return slug + '-' + Utilities.getUuid().replace(/-/g, '').substring(0, 10); }
function hash_(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
function json_(s, d) { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } }

/* =====================================================================
   UTILIZATORI, SESIUNI, PERMISIUNI
   ===================================================================== */
function users_() { return all_('users'); }
function userBySlug_(slug) {
  const u = users_().find(x => x.slug === slug && x.activ === true);
  if (!u) throw new Error('Utilisateur inconnu ou désactivé.');
  return u;
}
function adminUser_() { return users_().find(u => u.rol === 'admin' && u.activ === true) || null; }
function userOut_(u, adm) {
  adm = adm === undefined ? adminUser_() : adm;
  return {
    id: u.id, slug: u.slug, nume: u.nume, data: u.data, activ: u.activ === true, rol: u.rol || 'user',
    esteAdmin: u.rol === 'admin', link: CONFIG.APP_URL + '?u=' + encodeURIComponent(u.token),
    suiviSlug: adm ? adm.slug : u.slug
  };
}
function tabOk_(slug, tab) {
  const u = users_().find(x => x.slug === slug && x.activ === true);
  if (!u) return false;
  if (u.rol === 'admin') return true;
  if (u.rol === 'colab') return tab === 'suivi';
  return json_(u.taburi, TABS_DEF)[tab] !== false;
}
function who_(token) {
  token = String(token || '');
  if (token.indexOf('A.') === 0) {
    const exp = +PropertiesService.getScriptProperties().getProperty('adm_' + token.substring(2));
    if (exp && exp > Date.now()) return { admin: true };
    throw new Error('SESSION_EXPIRED');
  }
  if (!token) throw new Error('LINK_INVALID');
  const u = users_().find(x => x.token === token && x.activ === true);
  if (!u) throw new Error('LINK_INVALID');
  return { admin: false, slug: u.slug, rol: u.rol };
}

const PUBLIC_FN = ['loginAdmin', 'loginLink'];
const ADMIN_FN = ['santierNames', 'getSantiereToti', 'hideSantier', 'unhideSantier', 'deleteSantierDays', 'listUsers', 'createUser', 'deactivateUser', 'reactivateUser', 'deleteUser', 'regenLink', 'setTarife', 'setTaburi', 'getStatsToti', 'getSemaine', 'getPresences', 'setAbsence', 'getExtPay',
                  'listLinks', 'addLink', 'editLink', 'delLink', 'getFinante', 'suiviList', 'saveFin', 'delFin', 'addMats', 'attachMat', 'delMat', 'logoutAdmin'];
const SELF_FN = ['getUser', 'getTarife', 'getTaburi', 'getAppData', 'saveDay', 'deleteDay', 'markWeekPaid', 'unmarkWeekPaid', 'getFacturi', 'createFactura',
                 'editFactura', 'deleteFactura', 'setAvans', 'getSantiere']; // primul argument = slug-ul utilizatorului
const SUIVI_FN = ['getSuivi', 'suiviCount', 'createChantier', 'addBon', 'delBon', 'delChantier', 'addItem', 'modItem', 'delItem'];

function dispatch_(fn, args, token) {
  if (!Object.prototype.hasOwnProperty.call(API, fn)) throw new Error('Fonction inconnue : ' + fn);
  if (PUBLIC_FN.indexOf(fn) !== -1) return API[fn].apply(null, args);
  const who = who_(token);
  if (ADMIN_FN.indexOf(fn) !== -1) {
    if (!who.admin) throw new Error("Accès réservé à l'administrateur.");
    if (fn === 'logoutAdmin') args = [token];
  } else if (SELF_FN.indexOf(fn) !== -1) {
    if (!who.admin && args[0] !== who.slug) throw new Error('Accès interdit.');
  } else if (SUIVI_FN.indexOf(fn) !== -1) {
    if (!who.admin && !tabOk_(who.slug, 'suivi')) throw new Error('Accès interdit.');
    if (fn === 'getSuivi') args = [who.admin ? '__admin' : who.slug];
  } else {
    throw new Error('Accès interdit.');
  }
  return API[fn].apply(null, args);
}

/* =====================================================================
   PUNCTE DE INTRARE WEB
   ===================================================================== */
function doGet(e) {
  const p = (e && e.parameter) || {};
  let out = { ok: true, app: 'VerTech Pontaj API', time: now_() };
  // contorul pentru aplicațiile externe (cifra roșie Suivi): ?api=compteurs&u=<codul din link>
  if (p.api === 'compteurs') {
    try {
      const who = who_(p.u);
      if (!who.admin && !tabOk_(who.slug, 'suivi')) throw new Error('Accès interdit.');
      out = API.suiviCount();
    } catch (err) { out = { error: (err && err.message) || String(err), materiel: 0 }; }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
const READ_FN_ = /^(get|list)[A-Z]/, READ_LIST_ = ['suiviCount', 'santierNames', 'suiviList', 'loginLink'];
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}'), fn = String(req.fn || '');
    // citirile nu stau la coadă; doar scrierile se fac una câte una (ca să nu se strice datele)
    if (READ_FN_.test(fn) || READ_LIST_.indexOf(fn) !== -1) out = { data: dispatch_(fn, req.args || [], req.token) };
    else {
      const lock = LockService.getScriptLock();
      lock.waitLock(25000);
      try { out = { data: dispatch_(fn, req.args || [], req.token) }; }
      finally { lock.releaseLock(); }
    }
  } catch (err) {
    out = { error: (err && err.message) || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* =====================================================================
   STATISTICI PE SĂPTĂMÂNĂ — calculate din jurnal (valori reale)
   ===================================================================== */
function weekStats_(slug, an, jurnal, plati, facturi) {
  jurnal = jurnal || all_('jurnal'); plati = plati || all_('plati'); facturi = facturi || all_('facturi');
  const map = {};
  jurnal.forEach(r => {
    if (r.slug !== slug) return;
    const w = isoWeek_(r.data); if (w.an != an) return;
    const m = map[w.sapt] = map[w.sapt] || { an: w.an, sapt: w.sapt, h: 0, km: 0, sumH: 0, sumK: 0, prk: 0, zile: 0, zileCash: 0 };
    const ore = +r.ore || 0, km = +r.km || 0;
    m.h += ore; m.km += km; m.prk += +r.parcare || 0;
    m.sumH += ore * (+r.tH || 0); m.sumK += km * (+r.tK || 0);
    m.zile++; if (r.cash === true) m.zileCash++;
  });
  const fact = facturi.filter(f => f.slug === slug && f.an == an).map(factOut_);
  const paid = {};
  plati.forEach(p => { if (p.slug === slug) paid[p.an + '-' + p.sapt] = true; });
  return Object.keys(map).map(k => {
    const m = map[k];
    const f = fact.find(x => x.saptamani.indexOf(m.sapt) !== -1);
    return {
      an: m.an, sapt: m.sapt, h: r2_(m.h), km: r2_(m.km), sumH: r2_(m.sumH), sumK: r2_(m.sumK), prk: r2_(m.prk),
      total: r2_(m.sumH + m.sumK + m.prk), zile: m.zile, cash: m.zile > 0 && m.zileCash === m.zile,
      facturat: !!f, factura: f ? f.numar : '', platit: !!paid[m.an + '-' + m.sapt] || !!(f && f.status === 'Platit')
    };
  }).sort((a, b) => b.sapt - a.sapt);
}
function dayOut_(r) {
  return { id: r.id, data: r.data, in: r.in, out: r.out, strada: r.strada, ore: +r.ore || 0, km: +r.km || 0, parcare: +r.parcare || 0, cash: r.cash === true, tH: +r.tH || 0, tK: +r.tK || 0 };
}
function factOut_(f) {
  return { id: f.id, numar: f.numar, saptamani: String(f.saptamani).split(',').map(s => +s.trim()).filter(Boolean), totalH: +f.totalH || 0, totalKM: +f.totalKM || 0,
           totalParcare: +f.totalParcare || 0, total: +f.total || 0, an: +f.an, dataCreare: f.dataCreare, obs: f.obs, avans: +f.avans || 0, status: f.status || 'Neplatit' };
}
function markPaid_(slug, an, weeks) {
  const plati = all_('plati');
  const add = weeks.filter(w => !plati.some(p => p.slug === slug && p.an == an && p.sapt == w)).map(w => ({ slug: slug, an: +an, sapt: +w, data: today_() }));
  append_('plati', add);
}

/* =====================================================================
   PDF ÎN DRIVE (bonuri de livrare și facturi de materiale)
   ===================================================================== */
function folder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}
function pdfFromPhotos_(title, fileName, folderName, photos) {
  const doc = DocumentApp.create('tmp_' + uid_());
  const body = doc.getBody();
  body.setMarginTop(30).setMarginBottom(30).setMarginLeft(30).setMarginRight(30);
  body.appendParagraph(title).setFontSize(9);
  photos.forEach((p, i) => {
    const b64 = String(p.data).split(',')[1];
    const img = body.appendImage(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', 'img' + i + '.jpg'));
    const w = Number(p.w) || 800, h = Number(p.h) || 1000, s = Math.min(530 / w, 670 / h);
    img.setWidth(Math.round(w * s)).setHeight(Math.round(h * s));
    if (i < photos.length - 1) body.appendPageBreak();
  });
  doc.saveAndClose();
  const safe = String(fileName).replace(/[\\\/:*?"<>|]/g, ' ').substring(0, 80);
  const file = folder_(folderName).createFile(doc.getAs('application/pdf').setName(safe + '.pdf'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  DriveApp.getFileById(doc.getId()).setTrashed(true);
  return file.getUrl();
}
function trashUrl_(url) {
  const m = String(url || '').match(/[-\w]{25,}/);
  if (!m) return;
  try { DriveApp.getFileById(m[0]).setTrashed(true); } catch (e) {}
}

/* =====================================================================
   ORELE DIN APLICAȚIILE EXTERNE (eTime, Pontaj Ionuț…)
   Se cere getAppData(an) de la serverul fiecărui link extern (adresa API sau URL-ul linkului).
   ===================================================================== */
function extUrl_(l) {
  const u = String(l.api || l.url || '').trim();
  return /^https:\/\/script\.google\.com\/.+\/exec/.test(u) ? u.split('?')[0] : '';
}
function extMonth_(d, an) {
  d = String(d || '').trim(); let y, m;
  let x = d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (x) { y = +x[1]; m = +x[2]; }
  else if ((x = d.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/))) { y = +x[3]; m = +x[2]; }
  else return -1;
  return y == an ? m - 1 : -1;
}
// jurnalul fiecărei aplicații externe pe un an: rânduri [data, strada, ore, km, parcare, tarifH, tarifKm]
function extDate_(d) {
  d = String(d || '').trim(); let x = d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const p = n => ('0' + n).slice(-2);
  if (x) return x[1] + '-' + p(x[2]) + '-' + p(x[3]);
  if ((x = d.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/))) return x[3] + '-' + p(x[2]) + '-' + p(x[1]);
  return '';
}
function extPay_(an) {
  const list = all_('links').map(l => ({ l: l, u: extUrl_(l) })).filter(x => x.u);
  if (!list.length) return [];
  const reqs = [];
  list.forEach(x => [['getAppData', [an]], ['getFacturiGS', []], ['getFacturi', [an]]].forEach(c =>
    reqs.push({ url: x.u, method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({ fn: c[0], args: c[1] }), muteHttpExceptions: true, followRedirects: true })));
  let resp = [];
  try { resp = UrlFetchApp.fetchAll(reqs); } catch (e) { resp = []; }
  const body = i => { try { const j = JSON.parse(resp[i].getContentText()); if (j.error || j.ok === false) return null; return j.data !== undefined ? j.data : (j.result !== undefined ? j.result : j); } catch (e) { return null; } };
  const nr = v => parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')) || 0;
  const r2 = x => Math.round(x * 100) / 100;
  const W = isoWeek_(today_());
  return list.map((x, k) => {
    const d = body(k * 3), fGS = body(k * 3 + 1), fIo = body(k * 3 + 2);
    if (!d || !Array.isArray(d.istoric)) return { id: x.l.id, nume: x.l.nume, ok: false, weeks: [], facts: [] };
    const weeks = {};
    d.istoric.forEach(r => {
      const ds = extDate_(r[1]); if (!ds) return;
      const w = isoWeek_(ds); if (String(w.an) !== an) return;
      const eTime = r.length <= 12 && isNaN(parseFloat(r[11]));
      const prk = eTime ? 0 : nr(r[9]), tH = eTime ? nr(r[9]) : nr(r[10]), tK = eTime ? nr(r[10]) : nr(r[11]);
      const ore = nr(r[5]), km = nr(r[6]), cash = String(r[8]).toLowerCase() === 'true';
      const o = weeks[w.sapt] = weeks[w.sapt] || { w: w.sapt, h: 0, km: 0, prk: 0, total: 0, nCash: 0, days: [] };
      o.h += ore; o.km += km; o.prk += prk; o.total += ore * tH + km * tK + prk; if (cash) o.nCash++;
      o.days.push([ds, String(r[4] || ''), String(r[2] || ''), String(r[3] || ''), r2(ore), r2(km), cash]);
    });
    const paid = {};
    (d.statistici || []).forEach(s => {
      if (String(s[7]) !== an && String(s[7]) !== String(+an)) return;
      if (s.slice(8).some(v => String(v).trim().toLowerCase() === 'platit')) paid[+s[6]] = true;
    });
    const wl = Object.values(weeks).map(o => {
      o.days.sort((a, b) => a[0] < b[0] ? 1 : -1);
      const st = paid[o.w] ? 'P' : (o.days.length && o.nCash === o.days.length) ? 'C' : (+an === W.an && o.w === W.sapt) ? 'E' : 'R';
      return { w: o.w, h: r2(o.h), km: r2(o.km), prk: r2(o.prk), total: r2(o.total), st: st, days: o.days };
    }).sort((a, b) => b.w - a.w);
    const have = {}; wl.forEach(o => { have[o.w] = o; });
    let facts = [];
    if (Array.isArray(fGS) && fGS.length && fGS[0] && typeof fGS[0] === 'object' && !Array.isArray(fGS[0])) {
      facts = fGS.map(f => ({ nom: String(f.nom || ''), weeks: (f.saptamani || []).map(Number), total: r2(nr(f.totalC)), avans: r2(nr(f.avans)), st: '' }));
    } else if (Array.isArray(fIo)) {
      facts = fIo.filter(r => Array.isArray(r) && String(r[7]) === an).map(r => ({ nom: String(r[1] || ''), weeks: String(r[2] || '').split(/[,;+ ]+/).map(Number).filter(Boolean),
        total: r2(nr(r[6])), avans: r2(nr(r[10])), st: String(r[11] || '') }));
    }
    facts = facts.filter(f => f.weeks.some(w => have[w])).map(f => {
      const allPaid = f.st.toLowerCase() === 'platit' || f.weeks.every(w => have[w] && have[w].st === 'P');
      return { nom: f.nom, weeks: f.weeks.sort((a, b) => a - b), total: f.total, avans: allPaid ? f.total : Math.min(f.avans, f.total), paid: allPaid };
    });
    return { id: x.l.id, nume: x.l.nume, ok: true, weeks: wl, facts: facts };
  });
}
function extFetch_(an, links) {
  const cache = CacheService.getScriptCache(), key = 'exti2_' + an;
  const hit = cache.get(key); if (hit) return json_(hit, []);
  const list = links.map(l => ({ l: l, u: extUrl_(l) })).filter(x => x.u);
  if (!list.length) return [];
  let resp = [];
  try {
    resp = UrlFetchApp.fetchAll(list.map(x => ({ url: x.u, method: 'post', contentType: 'text/plain;charset=utf-8',
      payload: JSON.stringify({ fn: 'getAppData', args: [String(an)] }), muteHttpExceptions: true, followRedirects: true })));
  } catch (e) { resp = []; }
  const nr = v => parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')) || 0;
  const out = list.map((x, i) => {
    let ok = false; const rows = [];
    try {
      const j = JSON.parse(resp[i].getContentText());
      const d = j.data || j.result || j;
      const ist = (d && d.istoric) || [];
      if (Array.isArray(ist)) {
        ok = true;
        ist.forEach(r => { if (extMonth_(r[1], an) < 0) return; // doar rândurile din anul cerut (fără dubluri între ani)
          // două formate:
          //  - vechi (Pontaj Ionuț / Apps Script): Ziua, Data, In, Out, Strada, Ore, KM, Nume, Cash, Parcare, TarifH, TarifKm, rând
          //  - eTime: Ziua, Data, In, Out, Strada, Ore, KM, Nume, Cash, TarifH, TarifKm, ID   (fără parcare)
          const eTime = r.length <= 12 && isNaN(parseFloat(r[11]));
          const prk = eTime ? 0 : nr(r[9]), tH = eTime ? nr(r[9]) : nr(r[10]), tK = eTime ? nr(r[10]) : nr(r[11]);
          rows.push([String(r[1] || ''), String(r[4] || ''), nr(r[5]), nr(r[6]), prk, tH, tK]); });
      }
    } catch (e) { ok = false; }
    return { nume: x.l.nume, ok: ok, rows: rows };
  });
  try { cache.put(key, JSON.stringify(out), 600); } catch (e) {}
  return out;
}
function extHours_(an, links) {
  return extFetch_(an, links).map(x => {
    const luni = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    x.rows.forEach(r => { const m = extMonth_(r[0], an); if (m >= 0) luni[m] += r[2]; });
    return { nume: x.nume, extern: true, ok: x.ok, luni: luni.map(h => Math.round(h * 10) / 10) };
  });
}
// orele și costurile tuturor (interni + externi) pe un șantier din pontaje
// câmpul SantierPontaj: o adresă (text) sau mai multe (listă JSON)
function santList_(v) {
  v = String(v || '').trim(); if (!v) return [];
  if (v.charAt(0) === '[') return json_(v, []).map(x => String(x).trim()).filter(Boolean);
  return [v];
}
function santierCost_(keys, interne, externe, names) {
  keys = [].concat(keys);
  const res = { ore: 0, cost: 0, depl: 0, zile: 0, useri: {} };
  const add = (who, strada, ore, km, prk, tH, tK) => {
    parseStrada_(strada, ore).forEach(x => {
      if (keys.indexOf(santKey_(x.nume)) === -1) return;
      const f = ore > 0 ? (x.ore || 0) / ore : 1;          // la zilele cu mai multe adrese: km și parcarea se împart după ore
      const o = x.ore || 0, c = o * tH, d = f * (km * tK + prk);
      res.ore += o; res.cost += c; res.depl += d; res.zile++;
      const u = res.useri[who] = res.useri[who] || { nume: who, ore: 0, cost: 0, depl: 0 };
      u.ore += o; u.cost += c; u.depl += d;
    });
  };
  interne.forEach(r => add(names[r.slug] || r.slug, r.strada, +r.ore || 0, +r.km || 0, +r.parcare || 0, +r.tH || 0, +r.tK || 0));
  externe.forEach(e => e.rows.forEach(r => add(e.nume + ' (externe)', r[1], r[2], r[3], r[4], r[5], r[6])));
  return { ore: r2_(res.ore), cost: r2_(res.cost), depl: r2_(res.depl), zile: res.zile,
           useri: Object.keys(res.useri).map(k => ({ nume: k, ore: r2_(res.useri[k].ore), cost: r2_(res.useri[k].cost), depl: r2_(res.useri[k].depl) })).sort((a, b) => b.ore - a.ore) };
}

/* =====================================================================
   API — aceleași nume de funcții ca în aplicație
   ===================================================================== */
const API = {
  /* ---- conectare ---- */
  loginAdmin: function (pin) {
    const cache = CacheService.getScriptCache();
    const fails = +(cache.get('pin_fails') || 0);
    if (fails >= 5) throw new Error('Trop de tentatives. Réessayez dans 10 minutes.');
    const p = PropertiesService.getScriptProperties();
    const h = p.getProperty('ADMIN_PIN_HASH');
    if (!h) throw new Error("Le PIN administrateur n'est pas encore défini (menu VerTech dans le Sheet).");
    if (hash_(p.getProperty('PIN_SALT') + String(pin)) !== h) {
      cache.put('pin_fails', String(fails + 1), 600);
      throw new Error('Code PIN incorrect.');
    }
    cache.remove('pin_fails');
    const t = Utilities.getUuid().replace(/-/g, '');
    p.setProperty('adm_' + t, String(Date.now() + CONFIG.ADMIN_SESSION_DAYS * 864e5));
    return { token: 'A.' + t };
  },
  logoutAdmin: function (token) { PropertiesService.getScriptProperties().deleteProperty('adm_' + String(token).substring(2)); return true; },
  loginLink: function (token) {
    const u = users_().find(x => x.token === String(token) && x.activ === true);
    if (!u) throw new Error('LINK_INVALID');
    return userOut_(u);
  },

  /* ---- utilizatori ---- */
  getUser: function (slug) { return userOut_(userBySlug_(slug)); },
  listUsers: function () { const adm = adminUser_(); return users_().map(u => userOut_(u, adm)); },
  createUser: function (nume, rol) {
    nume = String(nume || '').trim();
    if (!nume) throw new Error("Le nom de l'utilisateur est vide.");
    rol = ['admin', 'user', 'colab'].indexOf(rol) !== -1 ? rol : 'user';
    let slug = slugify_(nume);
    if (!slug) throw new Error('Nom invalide.');
    if (slug === 'admin') slug = 'admin-pontaj';
    const users = users_();
    if (users.some(u => u.slug === slug)) throw new Error('Il existe déjà un utilisateur : ' + slug);
    if (rol === 'admin' && users.some(u => u.rol === 'admin' && u.activ === true)) throw new Error('Il existe déjà un compte administrateur.');
    const u = { id: users.reduce((m, x) => Math.max(m, +x.id || 0), 0) + 1, slug: slug, nume: safeTxt_(nume), data: today_(), activ: true, rol: rol,
                token: newToken_(slug), tH: CONFIG.TARIF_H, tK: CONFIG.TARIF_KM, taburi: '' };
    append_('users', u);
    return userOut_(u);
  },
  regenLink: function (id) {
    const u = users_().find(x => x.id == id); if (!u) throw new Error('Utilisateur introuvable.');
    u.token = newToken_(u.slug); update_('users', u); return userOut_(u);
  },
  deactivateUser: function (id) { const u = users_().find(x => x.id == id); if (u) { u.activ = false; update_('users', u); } return true; },
  reactivateUser: function (id) { const u = users_().find(x => x.id == id); if (u) { u.activ = true; update_('users', u); } return true; },
  deleteUser: function (id) {
    const u = users_().find(x => x.id == id); if (!u) throw new Error('Utilisateur introuvable.');
    ['jurnal', 'plati', 'facturi'].forEach(k => remove_(k, r => r.slug === u.slug));
    const chIds = all_('ch').filter(c => c.slug === u.slug).map(c => c.id);
    remove_('items', i => chIds.indexOf(i.chId) !== -1);
    remove_('ch', c => c.slug === u.slug);
    remove_('users', x => x.id == id);
    return { slug: u.slug };
  },
  getTarife: function (slug) { const u = userBySlug_(slug); return { tH: num_(u.tH, CONFIG.TARIF_H), tK: num_(u.tK, CONFIG.TARIF_KM) }; },
  setTarife: function (slug, tH, tK) { const u = userBySlug_(slug); u.tH = +tH || 0; u.tK = +tK || 0; update_('users', u); return true; },
  getTaburi: function (slug) { return json_(userBySlug_(slug).taburi, TABS_DEF); },
  setTaburi: function (slug, t) {
    const u = userBySlug_(slug);
    u.taburi = JSON.stringify({ stats: !!t.stats, facturi: !!t.facturi, santiere: !!t.santiere, suivi: !!t.suivi });
    update_('users', u); return true;
  },

  /* ---- jurnal ---- */
  getAppData: function (slug, an) {
    userBySlug_(slug);
    const jurnal = all_('jurnal');
    const ist = jurnal.filter(r => r.slug === slug && isoWeek_(r.data).an == an).map(dayOut_).sort((a, b) => b.data.localeCompare(a.data));
    return { istoric: ist, stats: weekStats_(slug, an, jurnal) };
  },
  saveDay: function (slug, o) {
    const u = userBySlug_(slug);
    if (!o || !o.data || !/^\d{4}-\d{2}-\d{2}$/.test(o.data)) throw new Error('Choisissez une date !');
    const jurnal = all_('jurnal');
    if (jurnal.some(r => r.slug === slug && r.data === o.data && r.id !== o.id)) throw new Error('ALERTE : il existe déjà un pointage le ' + o.data);
    let tH = num_(u.tH, CONFIG.TARIF_H), tK = num_(u.tK, CONFIG.TARIF_KM);
    const isNew = !o.id || !jurnal.some(r => r.id === o.id && r.slug === slug);
    if (u.rol === 'admin' && o.tH !== undefined && o.tH !== '') {
      tH = +o.tH || 0; tK = +o.tK || 0;
      if (isNew) { u.tH = tH; u.tK = tK; update_('users', u); } // doar o zi nouă schimbă tariful implicit
    }
    const old = o.id ? jurnal.find(r => r.id === o.id && r.slug === slug) : null;
    if (old && u.rol !== 'admin') { tH = +old.tH || tH; tK = +old.tK || tK; } // la modificare păstrăm tariful zilei
    const row = { id: old ? old.id : uid_(), slug: slug, data: o.data, in: String(o.in || ''), out: String(o.out || ''), strada: safeTxt_(o.strada),
                  ore: calcOre_(o.in, o.out), km: +o.km || 0, parcare: +o.parcare || 0, cash: !!o.cash, tH: tH, tK: tK };
    if (old) { row._row = old._row; update_('jurnal', row); } else append_('jurnal', row);
    return true;
  },
  deleteDay: function (slug, id) { remove_('jurnal', r => r.slug === slug && r.id === id); return true; },
  markWeekPaid: function (slug, an, sapt) {
    markPaid_(slug, an, [+sapt]);
    const plati = all_('plati');
    all_('facturi').forEach(f => {
      if (f.slug !== slug || f.an != an || f.status === 'Platit') return;
      const fo = factOut_(f);
      if (fo.saptamani.every(w => plati.some(p => p.slug === slug && p.an == an && p.sapt == w))) { f.avans = fo.total; f.status = 'Platit'; update_('facturi', f); }
    });
    return true;
  },

  // anulează „plătit” pe o săptămână marcată din greșeală
  unmarkWeekPaid: function (slug, an, sapt) {
    const f = all_('facturi').map(factOut_).find(x => x.an == an && x.status === 'Platit' && x.saptamani.indexOf(+sapt) !== -1 &&
                                                   all_('facturi').some(r => r.id === x.id && r.slug === slug));
    if (f) throw new Error('Cette semaine fait partie de la facture « ' + f.numar + ' », marquée payée. Modifiez d\'abord le paiement de la facture.');
    remove_('plati', p => p.slug === slug && p.an == an && p.sapt == sapt);
    return true;
  },

  /* ---- facturi ---- */
  getFacturi: function (slug, an) {
    if (!tabOk_(slug, 'facturi')) throw new Error('Accès interdit.');
    return all_('facturi').filter(f => f.slug === slug && f.an == an).map(factOut_);
  },
  createFactura: function (slug, o) {
    const numar = String(o.numar || '').trim();
    if (!numar) throw new Error('Saisissez le numéro de facture !');
    const want = (o.saptamani || []).map(Number);
    const sel = weekStats_(slug, o.an).filter(s => want.indexOf(s.sapt) !== -1);
    if (!sel.length) throw new Error('Sélectionnez au moins une semaine !');
    if (sel.some(s => s.facturat)) throw new Error('Une des semaines est déjà facturée.');
    const sum = k => r2_(sel.reduce((a, s) => a + s[k], 0));
    const f = { id: uid_(), slug: slug, numar: safeTxt_(numar), saptamani: sel.map(s => s.sapt).sort((a, b) => a - b).join(', '),
                totalH: sum('h'), totalKM: sum('km'), totalParcare: sum('prk'), total: sum('total'), an: +o.an, dataCreare: today_(),
                obs: safeTxt_(o.obs || ''), avans: 0, status: 'Neplatit' };
    append_('facturi', f);
    return factOut_(f);
  },
  editFactura: function (slug, id, numar, obs) {
    const f = all_('facturi').find(x => x.slug === slug && x.id === id); if (!f) throw new Error('Facture introuvable.');
    if (!String(numar || '').trim()) throw new Error('Saisissez le numéro !');
    f.numar = safeTxt_(numar); f.obs = safeTxt_(obs || ''); update_('facturi', f); return true;
  },
  deleteFactura: function (slug, id) { remove_('facturi', f => f.slug === slug && f.id === id); return true; },
  setAvans: function (slug, id, avans, platit) {
    const f = all_('facturi').find(x => x.slug === slug && x.id === id); if (!f) throw new Error('Facture introuvable.');
    const total = +f.total || 0;
    const a = platit ? total : Math.min(Math.max(+avans || 0, 0), total);
    f.avans = r2_(a);
    f.status = a <= 0 ? 'Neplatit' : (a >= total ? 'Platit' : 'Partial');
    update_('facturi', f);
    const weeks = factOut_(f).saptamani;
    if (f.status === 'Platit') markPaid_(slug, f.an, weeks);
    else remove_('plati', p => p.slug === slug && p.an == f.an && weeks.indexOf(+p.sapt) !== -1); // factura nu mai e plătită → nici săptămânile ei
    return { avans: f.avans, status: f.status, rest: r2_(total - f.avans) };
  },

  /* ---- șantiere și statistici ---- */
  getSantiere: function (slug, an) {
    if (!tabOk_(slug, 'santiere')) throw new Error('Accès interdit.');
    const hid = hiddenSant_();
    const acc = {};
    all_('jurnal').forEach(r => {
      if (r.slug !== slug) return;
      const a = String(r.data).substring(0, 4); if (an && a != an) return;
      parseStrada_(r.strada, +r.ore || 0).forEach(x => {
        if (hid.indexOf(santKey_(x.nume)) !== -1) return;
        const k = a + '|' + x.nume.toLowerCase().replace(/\s+/g, ' ');
        if (!acc[k]) acc[k] = { santier: x.nume, an: a, ore: 0, zile: 0 };
        acc[k].ore += x.ore || 0; acc[k].zile++;
      });
    });
    return Object.keys(acc).map(k => { acc[k].ore = r2_(acc[k].ore); return acc[k]; }).sort((a, b) => b.ore - a.ore);
  },
  // toate șantierele, de la toți utilizatorii, cu orele fiecăruia
  getSantiereToti: function (an) {
    const names = {}; users_().forEach(u => names[u.slug] = u.nume);
    const hid = hiddenSant_();
    const acc = {};
    all_('jurnal').forEach(r => {
      const a = String(r.data).substring(0, 4); if (an && a != an) return;
      parseStrada_(r.strada, +r.ore || 0).forEach(x => {
        const k = santKey_(x.nume);
        if (hid.indexOf(k) !== -1) return;
        const c = acc[k] = acc[k] || { santier: x.nume, an: a, ore: 0, zile: 0, ultima: '', useri: {} };
        c.ore += x.ore || 0; c.zile++; if (r.data > c.ultima) c.ultima = r.data;
        const u = c.useri[r.slug] = c.useri[r.slug] || { slug: r.slug, nume: names[r.slug] || r.slug, ore: 0, zile: 0 };
        u.ore += x.ore || 0; u.zile++;
      });
    });
    return Object.keys(acc).map(k => {
      const c = acc[k];
      return { santier: c.santier, an: c.an, ore: r2_(c.ore), zile: c.zile, ultima: c.ultima,
               useri: Object.keys(c.useri).map(s => ({ slug: s, nume: c.useri[s].nume, ore: r2_(c.useri[s].ore), zile: c.useri[s].zile })).sort((a, b) => b.ore - a.ore) };
    }).sort((a, b) => b.ore - a.ore).concat([{ _hidden: hid }]);
  },
  hideSantier: function (nume) { const k = santKey_(nume); if (!k) throw new Error('Nom vide.'); const l = hiddenSant_(); if (l.indexOf(k) === -1) l.push(k); setHiddenSant_(l); return true; },
  unhideSantier: function (k) { setHiddenSant_(hiddenSant_().filter(x => x !== santKey_(k))); return true; },
  // șterge zilele de pontaj care au DOAR această adresă; zilele cu mai multe adrese rămân (se raportează)
  deleteSantierDays: function (nume) {
    const k = santKey_(nume); if (!k) throw new Error('Nom vide.');
    let mixte = 0;
    const n = remove_('jurnal', r => {
      const p = parseStrada_(r.strada, +r.ore || 0);
      if (!p.some(x => santKey_(x.nume) === k)) return false;
      if (p.length === 1) return true;
      mixte++; return false;
    });
    if (!mixte) API.unhideSantier(k);
    return { sterse: n, mixte: mixte };
  },
  getStatsToti: function (an) {
    const jurnal = all_('jurnal');
    return users_().filter(u => u.activ === true && u.rol !== 'colab').map(u => {
      const luni = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      jurnal.forEach(r => { if (r.slug === u.slug && String(r.data).substring(0, 4) == an) luni[+String(r.data).substring(5, 7) - 1] += +r.ore || 0; });
      return { nume: u.nume, esteAdmin: u.rol === 'admin', luni: luni.map(h => Math.round(h * 10) / 10) };
    }).concat(extHours_(an, all_('links')));
  },

  // săptămâna curentă pentru ecranul de telefon: orele fiecăruia, externii, facturile neplătite
  getSemaine: function () {
    const W = isoWeek_(today_()), same = ds => { const x = isoWeek_(ds); return x.an === W.an && x.sapt === W.sapt; };
    const jurnal = all_('jurnal').filter(r => same(String(r.data)));
    const us = users_().filter(u => u.rol !== 'colab');
    const users = us.map(u => { const L = jurnal.filter(r => r.slug === u.slug); return { slug: u.slug, h: Math.round(L.reduce((s, r) => s + (+r.ore || 0), 0) * 100) / 100, d: L.length }; });
    const neplatite = all_('facturi').filter(f => String(f.status || 'Neplatit') !== 'Platit').map(f => { const u = us.find(x => x.slug === f.slug); return { slug: f.slug, nume: u ? u.nume : f.slug, numar: f.numar }; });
    return { an: W.an, sapt: W.sapt, users: users, neplatite: neplatite };
  },

  // prezența angajaților pe un an: zilele pontate și zilele marcate (congé / maladie)
  getPresences: function (an) {
    an = String(an || today_().substring(0, 4));
    const yr = d => { const y = String(d).substring(0, 4); return y == an || y == +an - 1 || y == +an + 1; };
    const jurnal = all_('jurnal').filter(r => yr(r.data)), marks = all_('abs').filter(r => yr(r.data));
    const users = users_().filter(u => u.activ === true && u.rol !== 'colab' && u.rol !== 'admin').map(u => {
      const zile = {}, m = {};
      jurnal.forEach(r => { if (r.slug === u.slug) zile[r.data] = Math.round(((zile[r.data] || 0) + (+r.ore || 0)) * 100) / 100; });
      marks.forEach(r => { if (r.slug === u.slug && r.tip) m[r.data] = r.tip; });
      return { slug: u.slug, nume: u.nume, tH: num_(u.tH, CONFIG.TARIF_H), data: String(u.data || '').substring(0, 10), zile: zile, marks: m };
    });
    return { an: +an, today: today_(), users: users };
  },
  setAbsence: function (slug, data, tip) {
    data = String(data || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Date invalide.');
    tip = ['conge', 'maladie'].indexOf(tip) !== -1 ? tip : '';
    userBySlug_(slug);
    remove_('abs', r => r.slug === slug && r.data === data);
    if (tip) append_('abs', { slug: slug, data: data, tip: tip });
    return true;
  },

  // plățile externilor (eTime, Pontaj Ioan): săptămâni, zile, facturi — doar citire
  getExtPay: function (an) {
    an = String(an || today_().substring(0, 4));
    const cache = CacheService.getScriptCache(), key = 'extpay1_' + an, hit = cache.get(key);
    if (hit) return json_(hit, []);
    const out = extPay_(an);
    try { cache.put(key, JSON.stringify(out), 300); } catch (e) {}
    return out;
  },

  /* ---- linkuri externe ---- */
  listLinks: function () { return all_('links').map(l => ({ id: l.id, nume: l.nume, url: l.url, data: l.data, api: l.api || '' })); },
  addLink: function (nume, url, api) {
    nume = String(nume || '').trim(); url = String(url || '').trim();
    if (!nume || !url) throw new Error('Veuillez renseigner le nom et le lien.');
    const l = all_('links');
    append_('links', { id: l.reduce((m, x) => Math.max(m, +x.id || 0), 0) + 1, nume: safeTxt_(nume), url: url, data: today_(), api: String(api || '').trim() });
    CacheService.getScriptCache().removeAll(['exti2_' + new Date().getFullYear(), 'exti2_' + (new Date().getFullYear() - 1)]);
    return true;
  },
  editLink: function (id, nume, url, api) {
    const l = all_('links').find(x => x.id == id); if (!l) throw new Error('Lien introuvable.');
    if (!String(nume || '').trim() || !String(url || '').trim()) throw new Error('Veuillez renseigner le nom et le lien.');
    l.nume = safeTxt_(nume); l.url = String(url).trim(); if (api !== undefined) l.api = String(api || '').trim(); update_('links', l);
    CacheService.getScriptCache().removeAll(['exti2_' + new Date().getFullYear(), 'exti2_' + (new Date().getFullYear() - 1)]);
    return true;
  },
  delLink: function (id) { remove_('links', x => x.id == id); return true; },

  /* ---- suivi chantiers ---- */
  getSuivi: function (viewer) {
    const adm = adminUser_(); if (!adm) return [];
    const items = all_('items');
    return all_('ch').filter(c => c.slug === adm.slug).map((c, i) => ({
      id: c.id, slug: c.slug, nume: c.nume, data: c.data, bons: json_(c.bons, []), modif: +c.modif || 0, autor: c.autor, _i: i,
      items: items.filter(x => x.chId === c.id).map(x => ({ id: x.id, chId: x.chId, slug: x.slug, tip: x.tip, text: x.text, status: x.status, data: x.data, autor: x.autor, qte: x.qte, modPar: x.modPar, modLe: x.modLe }))
    })).sort((a, b) => (b.modif - a.modif) || (b._i - a._i));
  },
  suiviCount: function () { return { materiel: all_('items').filter(i => i.tip === 'materiel' && i.status === 'A commander').length }; },
  createChantier: function (nume, items, autor, photos) {
    nume = String(nume || '').trim(); if (!nume) throw new Error('Le nom du chantier est vide.');
    const adm = adminUser_(); if (!adm) throw new Error('Aucun compte administrateur.');
    const id = uid_(), azi = today_();
    const bons = (photos && photos.length) ? [{ url: pdfFromPhotos_('Bon de livraison – ' + nume + ' – ' + azi, 'Bon - ' + nume + ' - ' + azi, 'Pontaj - Bons de livraison', photos), date: azi, n: photos.length }] : [];
    append_('ch', { id: id, slug: adm.slug, nume: safeTxt_(nume), data: azi, bons: JSON.stringify(bons), modif: Date.now(), autor: safeTxt_(autor) });
    append_('items', (items || []).filter(it => STATUTS[it.tip] && String(it.text || '').trim()).map(it => ({
      id: uid_(), chId: id, slug: adm.slug, tip: it.tip, text: safeTxt_(it.text), status: STATUTS[it.tip][0], data: azi, autor: safeTxt_(autor), qte: safeTxt_(it.qte || ''), modPar: '', modLe: ''
    })));
    return true;
  },
  addBon: function (chId, photos) {
    if (!photos || !photos.length) throw new Error('Aucune photo fournie.');
    const c = all_('ch').find(x => x.id === chId); if (!c) throw new Error('Chantier introuvable.');
    const azi = today_(), bons = json_(c.bons, []);
    bons.push({ url: pdfFromPhotos_('Bon de livraison – ' + c.nume + ' – ' + azi, 'Bon - ' + c.nume + ' - ' + azi, 'Pontaj - Bons de livraison', photos), date: azi, n: photos.length });
    c.bons = JSON.stringify(bons); c.modif = Date.now(); update_('ch', c); return true;
  },
  delBon: function (chId, k, date) {
    const c = all_('ch').find(x => x.id === chId); if (!c) throw new Error('Chantier introuvable.');
    const bons = json_(c.bons, []), b = bons[+k];
    if (!b || (date && b.date !== date)) throw new Error('Bon introuvable (la liste a changé). Rechargez.');
    trashUrl_(b.url); bons.splice(+k, 1);
    c.bons = JSON.stringify(bons); c.modif = Date.now(); update_('ch', c); return true;
  },
  delChantier: function (id) {
    if (!all_('ch').some(c => c.id === id)) throw new Error('Chantier introuvable.');
    remove_('items', i => i.chId === id); remove_('ch', c => c.id === id); return true;
  },
  addItem: function (chId, tip, text, autor, qte) {
    if (!STATUTS[tip]) throw new Error('Type inconnu : ' + tip);
    text = String(text || '').trim(); if (!text) throw new Error('Le texte est vide.');
    const c = all_('ch').find(x => x.id === chId); if (!c) throw new Error('Chantier introuvable.');
    append_('items', { id: uid_(), chId: chId, slug: c.slug, tip: tip, text: safeTxt_(text), status: STATUTS[tip][0], data: today_(), autor: safeTxt_(autor), qte: safeTxt_(qte || ''), modPar: '', modLe: '' });
    touch_(chId); return true;
  },
  modItem: function (id, text, status, qte, autor) {
    const i = all_('items').find(x => x.id === id); if (!i) throw new Error('Ligne introuvable.');
    if (text !== null && text !== undefined) { if (!String(text).trim()) throw new Error('Le texte est vide.'); i.text = safeTxt_(text); }
    if (status) { if (!STATUTS[i.tip] || STATUTS[i.tip].indexOf(status) === -1) throw new Error('Statut invalide.'); i.status = status; }
    if (qte !== null && qte !== undefined) i.qte = safeTxt_(qte);
    i.modPar = safeTxt_(autor); i.modLe = now_();
    update_('items', i); touch_(i.chId); return true;
  },
  delItem: function (id) {
    const i = all_('items').find(x => x.id === id);
    remove_('items', x => x.id === id); if (i) touch_(i.chId); return true;
  },

  /* ---- control financiar ---- */
  getFinante: function () {
    const sv = {}; API.getSuivi('__admin').forEach(c => sv[c.id] = c);
    const mats = all_('finMat');
    const CATS = ['mat', 'colab', 'sal', 'autre'];
    return all_('fin').map(r => {
      const m = mats.filter(x => x.chId === r.id).map(x => ({ id: x.id, chId: x.chId, desc: x.desc, montant: +x.montant || 0, data: x.data, url: x.url, cat: CATS.indexOf(x.cat) !== -1 ? x.cat : 'mat' }));
      const tot = {}; CATS.forEach(k => tot[k] = r2_(m.filter(x => x.cat === k).reduce((a, x) => a + x.montant, 0)));
      const matTotal = r2_(m.reduce((a, x) => a + x.montant, 0));
      const s = r.suiviId ? sv[r.suiviId] : null;
      return { id: r.id, nom: r.nom, facture: +r.facture || 0, mo: +r.mo || 0, data: r.data, budget: +r.budget || 0, suiviId: r.suiviId, mats: m, tot: tot, matTotal: matTotal,
               profit: r2_((+r.facture || 0) - (+r.mo || 0) - matTotal),
               suivi: s ? { nume: s.nume, bons: s.bons, materiel: s.items.filter(x => x.tip === 'materiel'), suppl: s.items.filter(x => x.tip === 'suppl') } : null };
    }).reverse();
  },
  suiviList: function () { return API.getSuivi('__admin').map(c => ({ id: c.id, nume: c.nume })); },
  santierNames: function () {
    const seen = {}, hid = hiddenSant_(), y = new Date().getFullYear();
    const add = (n, d) => { const k = santKey_(n); if (!k || hid.indexOf(k) !== -1) return;
      if (!seen[k]) seen[k] = { nume: String(n).trim(), d: d || '' }; else if (d > seen[k].d) seen[k].d = d; }; // numele rămâne cel din pontajele interne
    all_('jurnal').forEach(r => parseStrada_(r.strada, +r.ore || 0).forEach(x => add(x.nume, r.data)));
    [].concat(extFetch_(y, all_('links')), extFetch_(y - 1, all_('links'))).forEach(e => e.rows.forEach(r => parseStrada_(r[1], r[2]).forEach(x => add(x.nume, r[0]))));
    return Object.keys(seen).map(k => seen[k]).sort((a, b) => String(b.d).localeCompare(String(a.d))).map(x => x.nume);
  },
  saveFin: function (o) {
    const nom = String(o.nom || '').trim(); if (!nom) throw new Error('Le nom du chantier est vide.');
    const v = { nom: safeTxt_(nom), facture: +o.facture || 0, mo: +o.mo || 0, budget: +o.budget || 0, suiviId: String(o.suiviId || '') };
    if (o.id) {
      const f = all_('fin').find(x => x.id === o.id); if (!f) throw new Error('Chantier introuvable.');
      Object.keys(v).forEach(k => f[k] = v[k]); update_('fin', f);
    } else {
      v.id = uid_(); v.data = today_(); append_('fin', v);
    }
    return true;
  },
  delFin: function (id) {
    all_('finMat').filter(m => m.chId === id).forEach(m => trashUrl_(m.url));
    remove_('finMat', m => m.chId === id); remove_('fin', f => f.id === id); return true;
  },
  addMats: function (chId, items) {
    const ok = (items || []).filter(it => String(it.desc || '').trim() && +it.montant > 0);
    if (!ok.length) throw new Error('Aucune facture valide.');
    append_('finMat', ok.map(it => ({
      id: uid_(), chId: chId, desc: safeTxt_(it.desc), montant: r2_(it.montant), data: today_(), cat: ['mat', 'colab', 'sal', 'autre'].indexOf(it.cat) !== -1 ? it.cat : 'mat',
      url: (it.photos && it.photos.length) ? pdfFromPhotos_('Facture – ' + it.desc + ' – ' + today_(), 'Facture - ' + it.desc + ' - ' + today_(), 'Pontaj - Factures materiaux', it.photos) : ''
    })));
    return true;
  },
  attachMat: function (id, photos) {
    if (!photos || !photos.length) throw new Error('Aucune photo fournie.');
    const m = all_('finMat').find(x => x.id === id); if (!m) throw new Error('Facture introuvable.');
    const url = pdfFromPhotos_('Facture – ' + m.desc + ' – ' + today_(), 'Facture - ' + m.desc + ' - ' + today_(), 'Pontaj - Factures materiaux', photos);
    trashUrl_(m.url); m.url = url; update_('finMat', m); return true;
  },
  delMat: function (id) {
    const m = all_('finMat').find(x => x.id === id); if (m) trashUrl_(m.url);
    remove_('finMat', x => x.id === id); return true;
  }
};
function touch_(chId) { const c = all_('ch').find(x => x.id === chId); if (c) { c.modif = Date.now(); update_('ch', c); } }

/* =====================================================================
   MENIUL „VerTech” DIN SHEET
   ===================================================================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('VerTech')
    .addItem('1. Créer les feuilles', 'menuSetup')
    .addItem('2. Définir le PIN administrateur', 'menuPin')
    .addItem('3. Importer les anciennes données', 'menuImport')
    .addSeparator()
    .addItem('Afficher les liens des utilisateurs', 'menuLinks')
    .addItem('Déconnecter tous les administrateurs', 'menuLogoutAll')
    .addToUi();
}
function menuSetup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMA).forEach(sh_);
  ss.getSheets().forEach(s => {
    const known = Object.keys(SCHEMA).some(k => SCHEMA[k].sheet === s.getName());
    if (!known && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
  DriveApp.getRootFolder(); // cere de la început permisiunea Drive (pentru PDF-uri)
  SpreadsheetApp.getUi().alert('Les feuilles sont prêtes. Étape suivante : menu VerTech → 2. Définir le PIN administrateur.');
}
function menuPin() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('PIN administrateur', 'Choisissez un code PIN (au moins 6 chiffres ou lettres). Il protège le panneau Administration.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const pin = r.getResponseText().trim();
  if (pin.length < 6) return ui.alert('Le PIN doit contenir au moins 6 caractères. Rien n\'a été changé.');
  const p = PropertiesService.getScriptProperties();
  const salt = Utilities.getUuid();
  p.setProperty('PIN_SALT', salt);
  p.setProperty('ADMIN_PIN_HASH', hash_(salt + pin));
  menuLogoutAll(true);
  ui.alert('PIN enregistré. Les anciennes connexions administrateur ont été fermées.');
}
function menuLogoutAll(silent) {
  const p = PropertiesService.getScriptProperties();
  Object.keys(p.getProperties()).forEach(k => { if (k.indexOf('adm_') === 0) p.deleteProperty(k); });
  if (silent !== true) SpreadsheetApp.getUi().alert('Tous les administrateurs ont été déconnectés.');
}
function menuLinks() {
  const html = users_().map(u => '<p><b>' + u.nume + '</b> (' + u.rol + (u.activ === true ? '' : ', inactif') + ')<br><input style="width:100%" readonly value="' +
    CONFIG.APP_URL + '?u=' + encodeURIComponent(u.token) + '" onclick="this.select()"></p>').join('') || '<p>Aucun utilisateur.</p>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput('<div style="font-family:sans-serif;font-size:13px">' + html + '</div>').setWidth(520).setHeight(420), 'Liens des utilisateurs');
}

/* =====================================================================
   IMPORT DIN SHEET-UL VECHI („Jesus 2027”)
   - utilizatorii (cu linkuri noi), jurnalele, săptămânile plătite, facturile
   - datele vechi din Sheet1 / Sheet2 / Facturi merg la utilizatorul „Ionut”
   - Suivi chantiers, Contrôle financier, linkurile externe
   ===================================================================== */
function menuImport() {
  const ui = SpreadsheetApp.getUi();
  if (all_('jurnal').length || all_('users').length) {
    const c = ui.alert('Des données existent déjà', 'Ce Sheet contient déjà des utilisateurs ou des pointages. Importer quand même ? (risque de doublons)', ui.ButtonSet.YES_NO);
    if (c !== ui.Button.YES) return;
  }
  const rep = importOld_();
  ui.alert('Import terminé', rep.join('\n'), ui.ButtonSet.OK);
}
function oldRows_(ss, name) {
  const s = ss.getSheetByName(name);
  if (!s || s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, s.getLastColumn()).getValues().filter(r => r.some(v => v !== '' && v !== null));
}
function importOld_() {
  const old = SpreadsheetApp.openById(CONFIG.OLD_SPREADSHEET_ID);
  const rep = [];
  const existing = users_();
  let nextId = existing.reduce((m, x) => Math.max(m, +x.id || 0), 0) + 1;
  const slugs = existing.map(u => u.slug);
  const newUsers = [];
  const addUser = (slug, nume, rol, activ, data) => {
    if (slugs.indexOf(slug) !== -1) return;
    slugs.push(slug);
    newUsers.push({ id: nextId++, slug: slug, nume: nume, data: data || today_(), activ: activ, rol: rol, token: newToken_(slug), tH: CONFIG.TARIF_H, tK: CONFIG.TARIF_KM, taburi: '' });
  };

  // 1. utilizatori (coloana F din vechiul sheet conține rolul)
  oldRows_(old, 'Utilizatori').forEach(r => {
    const slug = String(r[1]).trim(); if (!slug) return;
    addUser(slug, String(r[2] || slug), String(r[5] || 'user').trim() || 'user', r[4] !== false && String(r[4]).toUpperCase() !== 'FALSE', cellText_(r[3]));
  });
  // 2. Ionut — datele vechi din Sheet1
  const legacy = oldRows_(old, 'Sheet1');
  if (legacy.length) addUser('ionut', 'Ionut', 'user', true, '2026-01-01');
  append_('users', newUsers);
  rep.push(newUsers.length + ' utilisateur(s) importé(s) avec de nouveaux liens.');

  // 3. jurnale: Sheet1 → ionut, <slug>_Jurnal → slug
  const days = [], seen = {};
  const pushDays = (slug, rows) => rows.forEach(r => {
    const data = cellText_(r[1]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return;
    if (/^test/i.test(String(r[4] || ''))) return; // rânduri de test
    const k = slug + '|' + data; if (seen[k]) return; seen[k] = 1;
    const inn = cellText_(r[2]), out = cellText_(r[3]);
    days.push({ id: uid_(), slug: slug, data: data, in: inn, out: out, strada: safeTxt_(r[4]), ore: (inn && out) ? calcOre_(inn, out) : (+r[5] || 0),
                km: +r[6] || 0, parcare: +r[9] || 0, cash: r[8] === true || String(r[8]).toUpperCase() === 'TRUE', tH: num_(r[10], CONFIG.TARIF_H), tK: num_(r[11], CONFIG.TARIF_KM) });
  });
  pushDays('ionut', legacy);
  slugs.forEach(s => pushDays(s, oldRows_(old, s + '_Jurnal')));
  append_('jurnal', days);
  rep.push(days.length + ' journée(s) de pointage importée(s).');

  // 4. săptămâni plătite: Sheet2 → ionut, <slug>_Stats → slug  (coloane: ID,TotH,TotKM,SumH,SumKM,Total,Sapt,An,Parcare,Status)
  const pl = [], seenP = {};
  const pushPaid = (slug, rows) => rows.forEach(r => {
    if (String(r[9]).trim().toLowerCase() !== 'platit') return;
    const k = slug + '|' + r[7] + '|' + r[6]; if (seenP[k] || !r[6] || !r[7]) return; seenP[k] = 1;
    pl.push({ slug: slug, an: +r[7], sapt: +r[6], data: today_() });
  });
  if (legacy.length) pushPaid('ionut', oldRows_(old, 'Sheet2'));
  slugs.forEach(s => pushPaid(s, oldRows_(old, s + '_Stats')));
  append_('plati', pl);
  rep.push(pl.length + ' semaine(s) payée(s) importée(s).');

  // 5. facturi: Facturi → ionut, <slug>_Facturi → slug
  const fc = [];
  const pushFact = (slug, rows) => rows.forEach(r => {
    if (!r[1] && !r[6]) return;
    const total = +r[6] || 0, avans = +r[10] || 0;
    fc.push({ id: uid_(), slug: slug, numar: safeTxt_(r[1]), saptamani: String(r[2]), totalH: +r[3] || 0, totalKM: +r[4] || 0, totalParcare: +r[5] || 0, total: total,
              an: +r[7] || 2026, dataCreare: cellText_(r[8]), obs: safeTxt_(r[9] || ''), avans: avans, status: String(r[11] || (avans >= total && total > 0 ? 'Platit' : 'Neplatit')) });
  });
  if (legacy.length) pushFact('ionut', oldRows_(old, 'Facturi'));
  slugs.forEach(s => pushFact(s, oldRows_(old, s + '_Facturi')));
  append_('facturi', fc);
  rep.push(fc.length + ' facture(s) importée(s). Vérifiez les heures : l\'ancien système arrondissait les demi-heures sur les factures.');

  // 6. linkuri externe
  const ln = oldRows_(old, 'LinkuriExterne').map((r, i) => ({ id: i + 1, nume: safeTxt_(r[1]), url: String(r[2]), data: cellText_(r[3]) }));
  append_('links', ln);

  // 7. Suivi chantiers (totul trece sub contul admin)
  const adm = adminUser_();
  const admSlug = adm ? adm.slug : 'jesus';
  const ch = oldRows_(old, 'ChantiersListe').map(r => ({ id: String(r[0]), slug: admSlug, nume: safeTxt_(r[2]), data: cellText_(r[3]), bons: String(r[4] || '[]') || '[]', modif: (+r[5] || 0) < 1e11 ? (+r[5] || 0) * 1000 : +r[5], autor: safeTxt_(r[6] || '') }));
  append_('ch', ch);
  const it = oldRows_(old, 'ChantiersItems').map(r => ({ id: String(r[0]), chId: String(r[1]), slug: admSlug, tip: String(r[3]), text: safeTxt_(r[4]), status: String(r[5]), data: cellText_(r[6]),
                                                          autor: safeTxt_(r[7] || ''), qte: safeTxt_(r[8] === '' ? '' : String(r[8])), modPar: safeTxt_(r[9] || ''), modLe: cellText_(r[10]) }));
  append_('items', it);
  rep.push(ch.length + ' chantier(s) Suivi et ' + it.length + ' ligne(s) importés.');

  // 8. Contrôle financier
  const fi = oldRows_(old, 'FinanteChantiers').map(r => ({ id: String(r[0]), nom: safeTxt_(r[1]), facture: +r[2] || 0, mo: +r[3] || 0, data: cellText_(r[4]), budget: +r[5] || 0, suiviId: String(r[6] || '') }));
  append_('fin', fi);
  const fm = oldRows_(old, 'FinanteMateriaux').map(r => ({ id: String(r[0]), chId: String(r[1]), desc: safeTxt_(r[2]), montant: +r[3] || 0, data: cellText_(r[4]), url: String(r[5] || '') }));
  append_('finMat', fm);
  rep.push(fi.length + ' chantier(s) financier(s) et ' + fm.length + ' facture(s) matériaux importés.');
  rep.push('Les anciens tarifs par utilisateur ne sont pas lisibles depuis l\'ancien script : vérifiez-les dans Administration → Tarifs.');
  return rep;
}

/* =====================================================================
   PERMISIUNI — rulează o dată din editor (selectezi „autorizeaza” → Run)
   după o actualizare care cere acces nou (ex. orele din aplicațiile externe).
   ===================================================================== */
function autorizeaza() {
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  DriveApp.getRootFolder();
  Logger.log('Permisiuni OK');
}
