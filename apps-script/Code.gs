/* Çankaya Asansör Defter — sunucu (Google Apps Script)
   Bu dosya, defterin kayıtlarını tuttuğu Google E-Tablosu'na bağlı Apps Script projesine yapıştırılır.
   İlk kurulumda düzenleyicide "kurulum" işlevini bir kez çalıştırın: sayfaları, fotoğraf klasörünü ve ekip kodunu oluşturur.
   Sonra Dağıt → Yeni dağıtım → Web uygulaması (Çalıştıran: Ben, Erişim: Herkes). */

const SAYFALAR = {
  Binalar:  ['id', 'ad', 'adres', 'semt', 'yonetici', 'yoneticiTel', 'asansorler', 'sozlesme', 'not', 'acan', 'olusturma', 'guncelleyen', 'guncelleme', 'silindi', 'konum', 'harita', 'aylikUcret', 'yorumIstendi'],
  Kayitlar: ['id', 'binaId', 'tarih', 'tur', 'asansor', 'yapan', 'aciklama', 'parcalar', 'tutar', 'makbuzNo', 'etiket', 'fotolar', 'ekipNotu', 'durakId', 'acan', 'olusturma', 'guncelleyen', 'guncelleme', 'silindi', 'istekId', 'donem', 'kontrol', 'arizaId'],
  Guzergah: ['id', 'tarih', 'sira', 'saat', 'binaId', 'yer', 'adres', 'is', 'personel', 'not', 'durum', 'kayitId', 'acan', 'olusturma', 'guncelleyen', 'guncelleme', 'silindi', 'istekId', 'konum', 'harita'],
  Arizalar: ['id', 'binaId', 'yer', 'adres', 'asansor', 'arayan', 'telefon', 'sikayet', 'aciklama', 'acil', 'atanan', 'durum', 'kayitId', 'kapandi', 'not',
    'acan', 'olusturma', 'guncelleyen', 'guncelleme', 'silindi', 'istekId', 'konum'],
  Teklifler: ['id', 'ad', 'adres', 'semt', 'yetkili', 'telefon', 'tur', 'tutar', 'aylikUcret', 'durum', 'teklifTarihi', 'takipTarihi', 'not', 'binaId',
    'acan', 'olusturma', 'guncelleyen', 'guncelleme', 'silindi', 'istekId'],
  Personel: ['ad'],
  Fotolar:  ['istekId', 'dosyaId', 'tarih'],
  Ayarlar:  ['anahtar', 'deger']
};
const JSON_ALANLAR = { asansorler: 1, fotolar: 1, yapan: 1, personel: 1, kontrol: 1, atanan: 1 };

/* ---------- Kurulum (bir kez, düzenleyiciden) ---------- */
function kurulum() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.rename('Çankaya Asansör Defter');
  Object.keys(SAYFALAR).forEach(ad => {
    let s = ss.getSheetByName(ad);
    if (!s) s = ss.insertSheet(ad);
    const b = SAYFALAR[ad];
    s.getRange(1, 1, 1, b.length).setValues([b]).setFontWeight('bold');
    s.setFrozenRows(1);
    s.getRange(1, 1, s.getMaxRows(), b.length).setNumberFormat('@');   // tarihler metin kalsın, Sheets dönüştürmesin
  });
  const ilk = ss.getSheetByName('Sayfa1') || ss.getSheetByName('Sheet1');
  if (ilk && ss.getSheets().length > 1) ss.deleteSheet(ilk);

  if (!ayar('KOD')) ayarYaz('KOD', String(Math.floor(100000 + Math.random() * 900000)));
  if (!ayar('FOTO_KLASOR')) {
    const ara = DriveApp.getRootFolder().getFoldersByName('Claude');
    const claude = ara.hasNext() ? ara.next() : DriveApp.getRootFolder().createFolder('Claude');
    DriveApp.getFileById(ss.getId()).moveTo(claude);
    const k = claude.createFolder('Çankaya Asansör Defter — Fotoğraflar');
    ayarYaz('FOTO_KLASOR', k.getId());
  }
  Logger.log('Ekip kodu: ' + ayar('KOD'));
}

/* ---------- Giriş noktası ---------- */
function doPost(e) {
  let g;
  try { g = JSON.parse(e.postData.contents); } catch (x) { return cevap({ ok: false, hata: 'Geçersiz istek' }); }
  if (!g || String(g.kod || '') !== String(ayar('KOD'))) return cevap({ ok: false, kodHatali: true, hata: 'Ekip kodu hatalı.' });
  const islemler = { ozet, arizalar, arizaKaydet, teklifler, teklifKaydet, konumCoz, giris, personelEkle, binalar, binaKaydet, kayitlar, kayitKaydet, kayitSil, fotoYukle, foto, guzergah, durakKaydet, durakSil, siraKaydet };
  const f = islemler[g.islem];
  if (!f) return cevap({ ok: false, hata: 'Bilinmeyen işlem' });
  const yazma = /Kaydet|Ekle|Sil|Yukle/.test(g.islem);
  const kilit = LockService.getScriptLock();
  try {
    if (yazma) kilit.waitLock(25000);
    const r = f(g) || {};
    r.ok = true;
    return cevap(r);
  } catch (x) {
    return cevap({ ok: false, hata: x && x.message ? x.message : String(x) });
  } finally {
    if (yazma) try { kilit.releaseLock(); } catch (x) {}
  }
}
function doGet() { return cevap({ ok: true, ad: 'Çankaya Asansör Defter' }); }
function cevap(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- Tablo yardımcıları ---------- */
function sayfa(ad) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(ad);
  if (!s && SAYFALAR[ad]) {                          // yeni eklenen sayfa (Arızalar, Teklifler): ilk kullanımda kendiliğinden açılır
    s = ss.insertSheet(ad); const b = SAYFALAR[ad];
    s.getRange(1, 1, 1, b.length).setValues([b]).setFontWeight('bold'); s.setFrozenRows(1);
    s.getRange(1, 1, s.getMaxRows(), b.length).setNumberFormat('@');
  }
  return s;
}
function tablo(ad) {
  const s = sayfa(ad), b = SAYFALAR[ad], n = s.getLastRow() - 1;
  if (n < 1) return [];
  return s.getRange(2, 1, n, b.length).getValues().map((r, i) => {
    const o = { _satir: i + 2 };
    b.forEach((k, j) => { let v = r[j]; if (v instanceof Date) v = Utilities.formatDate(v, 'Europe/Istanbul', 'yyyy-MM-dd'); o[k] = JSON_ALANLAR[k] ? jsonOku(v) : String(v); });
    return o;
  });
}
function jsonOku(v) { if (!v) return []; try { return JSON.parse(v); } catch (x) { return []; } }
function satirYaz(ad, o) {
  const s = sayfa(ad), b = SAYFALAR[ad];
  if (s.getLastColumn() < b.length) s.getRange(1, 1, 1, b.length).setValues([b]).setFontWeight('bold');   // yeni sütun eklendiyse başlığı güncelle
  const r = b.map(k => { const v = o[k]; return JSON_ALANLAR[k] ? JSON.stringify(v || []) : (v == null ? '' : String(v)); });
  if (o._satir) s.getRange(o._satir, 1, 1, b.length).setValues([r]);
  else { s.appendRow(r); o._satir = s.getLastRow(); }
  return o;
}
function temiz(o) { const x = Object.assign({}, o); delete x._satir; delete x.istekId; return x; }
function simdi() { return Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd HH:mm'); }
function yeniId(on) { return on + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function ayar(k) {
  const s = sayfa('Ayarlar'); if (!s || s.getLastRow() < 2) return '';
  const v = s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().find(r => r[0] === k);
  return v ? String(v[1]) : '';
}
function ayarYaz(k, v) {
  const s = sayfa('Ayarlar'), n = s.getLastRow();
  if (n >= 2) { const r = s.getRange(2, 1, n - 1, 1).getValues().findIndex(x => x[0] === k); if (r >= 0) { s.getRange(r + 2, 2).setValue(v); return; } }
  s.appendRow([k, v]);
}
function personelListe() { return tablo('Personel').map(p => p.ad).filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr')); }

/* ---------- İşlemler ---------- */
function giris() { return { personel: personelListe() }; }

function personelEkle(g) {
  const ad = String(g.ad || '').trim().replace(/\s+/g, ' ');
  if (!ad) throw new Error('Ad boş olamaz.');
  const var_ = personelListe().some(x => x.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'));
  if (!var_) sayfa('Personel').appendRow([ad]);
  return { personel: personelListe() };
}

function binalar() {
  const k = tablo('Kayitlar').filter(x => x.silindi !== '1');
  const son = {}, say = {}, bakim = {}, muayene = {}, odenen = {};
  k.forEach(x => {
    const b = x.binaId;
    say[b] = (say[b] || 0) + 1;
    if (!son[b] || x.tarih > son[b].tarih) son[b] = { tarih: x.tarih, tur: x.tur };
    if (x.tur === 'Aylık bakım' && (!bakim[b] || x.tarih > bakim[b])) bakim[b] = x.tarih;
    if (x.tur === 'Periyodik kontrol') {                       // asansör başına en son kontrol ('' = binadaki tüm asansörler)
      const m = muayene[b] = muayene[b] || {}, a = x.asansor || '';
      if (!m[a] || x.tarih > m[a].tarih) m[a] = { asansor: a, tarih: x.tarih, etiket: x.etiket || '' };
    }
    if (x.tur === 'Tahsilat / makbuz') String(x.donem || '').split(',').map(d => d.trim()).filter(d => /^\d{4}-\d{2}$/.test(d))
      .forEach(d => { (odenen[b] = odenen[b] || {})[d] = 1; });
  });
  const liste = tablo('Binalar').filter(b => b.silindi !== '1').map(b => Object.assign(temiz(b), {
    sonKayit: son[b.id] || null, kayitSay: say[b.id] || 0, sonBakim: bakim[b.id] || '',
    muayene: Object.values(muayene[b.id] || {}), odenen: Object.keys(odenen[b.id] || {}).sort().slice(-36)
  }));
  liste.sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  return { binalar: liste, personel: personelListe() };
}

function binaKaydet(g) {
  const v = g.veri || {};
  const t = tablo('Binalar');
  let o = v.id ? t.find(x => x.id === v.id) : null;
  if ((!o || 'ad' in v) && !String(v.ad || '').trim()) throw new Error('Bina adı boş olamaz.');
  const alanlar = ['ad', 'adres', 'semt', 'yonetici', 'yoneticiTel', 'asansorler', 'sozlesme', 'not', 'silindi', 'konum', 'harita', 'aylikUcret', 'yorumIstendi'];
  if (o) { alanlar.forEach(k => { if (k in v) o[k] = v[k]; }); o.guncelleyen = g.kim || ''; o.guncelleme = simdi(); }
  else {
    o = { id: yeniId('b'), acan: g.kim || '', olusturma: simdi() };
    alanlar.forEach(k => { o[k] = v[k] == null ? '' : v[k]; });
  }
  satirYaz('Binalar', o);
  return { bina: temiz(o) };
}

function kayitlar(g) {
  const l = tablo('Kayitlar').filter(x => x.binaId === g.binaId && x.silindi !== '1').map(temiz);
  l.sort((a, b) => (b.tarih + b.olusturma).localeCompare(a.tarih + a.olusturma));
  return { kayitlar: l };
}

function kayitKaydet(g) {
  const v = g.veri || {};
  if (!v.binaId) throw new Error('Bina seçilmedi.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.tarih || '')) throw new Error('Tarih eksik.');
  if (!v.tur) throw new Error('İşlem türünü seçin.');
  const t = tablo('Kayitlar');
  if (g.istekId && !v.id) { const ayni = t.find(x => x.istekId === g.istekId); if (ayni) return { kayit: temiz(ayni) }; }
  let o = v.id ? t.find(x => x.id === v.id) : null;
  const alanlar = ['binaId', 'tarih', 'tur', 'asansor', 'yapan', 'aciklama', 'parcalar', 'tutar', 'makbuzNo', 'etiket', 'fotolar', 'ekipNotu', 'durakId', 'donem', 'kontrol', 'arizaId'];
  if (o) { alanlar.forEach(k => { if (k in v) o[k] = v[k]; }); o.guncelleyen = g.kim || ''; o.guncelleme = simdi(); }
  else {
    o = { id: yeniId('k'), acan: g.kim || '', olusturma: simdi(), istekId: g.istekId || '' };
    alanlar.forEach(k => { o[k] = v[k] == null ? '' : v[k]; });
  }
  satirYaz('Kayitlar', o);
  if (o.durakId) {                                   // güzergahtan gelen kayıt: durağı bu kayda bağla ve "Yapıldı" yap
    const d = tablo('Guzergah').find(x => x.id === o.durakId);
    if (d) { d.kayitId = o.id; if (d.durum !== 'İptal') d.durum = 'Yapıldı'; d.guncelleyen = g.kim || ''; d.guncelleme = simdi(); satirYaz('Guzergah', d); }
  }
  if (o.arizaId) {                                   // arızadan gelen kayıt: arızayı kapat
    const a = tablo('Arizalar').find(x => x.id === o.arizaId);
    if (a) { a.kayitId = o.id; a.durum = 'Çözüldü'; if (!a.kapandi) a.kapandi = simdi(); a.binaId = a.binaId || o.binaId; a.guncelleyen = g.kim || ''; a.guncelleme = simdi(); satirYaz('Arizalar', a); }
  }
  return { kayit: temiz(o) };
}

function kayitSil(g) {
  const o = tablo('Kayitlar').find(x => x.id === g.id);
  if (!o) throw new Error('Kayıt bulunamadı.');
  o.silindi = '1'; o.guncelleyen = g.kim || ''; o.guncelleme = simdi();
  satirYaz('Kayitlar', o);
  return {};
}

function fotoYukle(g) {
  const t = tablo('Fotolar');
  if (g.istekId) { const ayni = t.find(x => x.istekId === g.istekId); if (ayni) return { id: ayni.dosyaId }; }
  const m = String(g.veri || '').match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (!m) throw new Error('Fotoğraf okunamadı.');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'foto-' + Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyyMMdd-HHmmss') + '.jpg');
  const f = DriveApp.getFolderById(ayar('FOTO_KLASOR')).createFile(blob);
  sayfa('Fotolar').appendRow([g.istekId || '', f.getId(), simdi()]);
  return { id: f.getId() };
}

function foto(g) {
  const f = DriveApp.getFileById(g.id);
  const b = f.getBlob();
  return { veri: 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()) };
}

function guzergah(g) {
  const l = tablo('Guzergah').filter(x => x.silindi !== '1' && x.tarih >= g.bas && x.tarih <= g.bit).map(temiz);
  l.sort((a, b) => a.tarih === b.tarih ? (Number(a.sira) || 0) - (Number(b.sira) || 0) : a.tarih.localeCompare(b.tarih));
  return { duraklar: l, personel: personelListe() };
}

function durakKaydet(g) {
  const v = g.veri || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.tarih || '')) throw new Error('Gün seçilmedi.');
  if (!String(v.yer || v.adres || '').trim()) throw new Error('Bina ya da adres girin.');
  const t = tablo('Guzergah');
  if (g.istekId && !v.id) { const ayni = t.find(x => x.istekId === g.istekId); if (ayni) return { durak: temiz(ayni) }; }
  let o = v.id ? t.find(x => x.id === v.id) : null;
  const alanlar = ['tarih', 'saat', 'binaId', 'yer', 'adres', 'is', 'personel', 'not', 'durum', 'konum', 'harita'];
  if (o) {
    if (o.tarih !== v.tarih) o.sira = String(sonSira(t, v.tarih) + 1);
    alanlar.forEach(k => { if (k in v) o[k] = v[k]; }); o.guncelleyen = g.kim || ''; o.guncelleme = simdi();
  } else {
    o = { id: yeniId('d'), sira: String(sonSira(t, v.tarih) + 1), acan: g.kim || '', olusturma: simdi(), istekId: g.istekId || '', kayitId: '' };
    alanlar.forEach(k => { o[k] = v[k] == null ? '' : v[k]; });
    if (!o.durum) o.durum = 'Planlandı';
  }
  satirYaz('Guzergah', o);
  return { durak: temiz(o) };
}
function sonSira(t, tarih) { return t.filter(x => x.tarih === tarih && x.silindi !== '1').reduce((m, x) => Math.max(m, Number(x.sira) || 0), 0); }

function durakSil(g) {
  const o = tablo('Guzergah').find(x => x.id === g.id);
  if (!o) throw new Error('Durak bulunamadı.');
  o.silindi = '1'; o.guncelleyen = g.kim || ''; o.guncelleme = simdi();
  satirYaz('Guzergah', o);
  return {};
}

function siraKaydet(g) {
  const t = tablo('Guzergah');
  (g.sira || []).forEach((id, i) => { const o = t.find(x => x.id === id); if (o && String(o.sira) !== String(i + 1)) { o.sira = String(i + 1); satirYaz('Guzergah', o); } });
  return {};
}

/* ---------- Google Maps bağlantısından konum ---------- */
/* Kısa bağlantılar (maps.app.goo.gl) tarayıcıdan açılamaz; sunucu yönlendirmeyi izleyip asıl adresi bulur */
function konumCoz(g) {
  let url = String(g.url || '').trim();
  if (!/^https?:\/\//i.test(url)) throw new Error('Bu bir Google Maps bağlantısı değil.');
  if (!/google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\./i.test(url)) throw new Error('Bu bir Google Maps bağlantısı değil.');
  for (let i = 0; i < 6; i++) {
    const r = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true, headers: { 'Accept-Language': 'tr' } });
    const k = r.getResponseCode();
    if (k >= 300 && k < 400) {
      const h = r.getHeaders(), yer = h.Location || h.location;
      if (!yer) break;
      url = /^https?:/i.test(yer) ? yer : 'https://www.google.com' + yer;
      continue;
    }
    break;
  }
  const s = konumAyikla(url);   // yalnız yönlenen adresten okunur; sayfa gövdesindeki varsayılan harita merkezi yanlış konum verir
  if (!s.konum && !s.ad) throw new Error('Bağlantıdan konum okunamadı. Google Maps\'te yeri seçip "Paylaş → Bağlantıyı kopyala" ile tekrar deneyin.');
  s.harita = url;
  return s;
}
function konumAyikla(url) {
  let u = url; try { u = decodeURIComponent(url); } catch (x) {}
  const sayi = '(-?\\d{1,3}\\.\\d+)';
  const m = u.match(new RegExp('!3d' + sayi + '!4d' + sayi)) || u.match(new RegExp('@' + sayi + ',' + sayi)) ||
    u.match(new RegExp('[?&](?:q|query|ll|destination|daddr|center)=' + sayi + ',\\s*' + sayi));
  const p = u.match(/\/place\/([^/@?]+)/), q = u.match(/[?&](?:q|query)=([^&]+)/);
  let ad = p ? p[1] : (q && !/^-?\d/.test(q[1]) ? q[1] : '');
  ad = ad.replace(/\+/g, ' ').trim();
  return { konum: m ? (+m[1]).toFixed(6) + ',' + (+m[2]).toFixed(6) : '', ad: ad };
}

/* ---------- Arızalar ---------- */
function arizalar() {
  const sinir = Utilities.formatDate(new Date(Date.now() - 45 * 864e5), 'Europe/Istanbul', 'yyyy-MM-dd');
  const l = tablo('Arizalar').filter(x => x.silindi !== '1' && (['Çözüldü', 'İptal'].indexOf(x.durum) < 0 || String(x.kapandi || x.guncelleme).slice(0, 10) >= sinir)).map(temiz);
  l.sort((a, b) => b.olusturma.localeCompare(a.olusturma));
  return { arizalar: l, personel: personelListe() };
}
function arizaKaydet(g) {
  const v = g.veri || {};
  const t = tablo('Arizalar');
  if (g.istekId && !v.id) { const ayni = t.find(x => x.istekId === g.istekId); if (ayni) return { ariza: temiz(ayni) }; }
  let o = v.id ? t.find(x => x.id === v.id) : null;
  if (!o && !String(v.yer || '').trim()) throw new Error('Bina adını girin.');
  const alanlar = ['binaId', 'yer', 'adres', 'asansor', 'arayan', 'telefon', 'sikayet', 'aciklama', 'acil', 'atanan', 'durum', 'not', 'silindi', 'konum'];
  if (o) { alanlar.forEach(k => { if (k in v) o[k] = v[k]; }); o.guncelleyen = g.kim || ''; o.guncelleme = simdi(); }
  else {
    o = { id: yeniId('a'), acan: g.kim || '', olusturma: v.olusturma && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v.olusturma) ? v.olusturma : simdi(), istekId: g.istekId || '', kayitId: '', kapandi: '' };
    alanlar.forEach(k => { o[k] = v[k] == null ? '' : v[k]; });
    if (!o.durum) o.durum = 'Açık';
  }
  if (['Çözüldü', 'İptal'].indexOf(o.durum) >= 0) { if (!o.kapandi) o.kapandi = simdi(); } else o.kapandi = '';
  satirYaz('Arizalar', o);
  return { ariza: temiz(o) };
}

/* ---------- Teklifler / yeni işler ---------- */
function teklifler() {
  const l = tablo('Teklifler').filter(x => x.silindi !== '1').map(temiz);
  l.sort((a, b) => b.olusturma.localeCompare(a.olusturma));
  return { teklifler: l, personel: personelListe() };
}
function teklifKaydet(g) {
  const v = g.veri || {};
  const t = tablo('Teklifler');
  if (g.istekId && !v.id) { const ayni = t.find(x => x.istekId === g.istekId); if (ayni) return { teklif: temiz(ayni) }; }
  let o = v.id ? t.find(x => x.id === v.id) : null;
  if ((!o || 'ad' in v) && !String(v.ad || '').trim()) throw new Error('Bina ya da müşteri adını girin.');
  const alanlar = ['ad', 'adres', 'semt', 'yetkili', 'telefon', 'tur', 'tutar', 'aylikUcret', 'durum', 'teklifTarihi', 'takipTarihi', 'not', 'binaId', 'silindi'];
  if (o) { alanlar.forEach(k => { if (k in v) o[k] = v[k]; }); o.guncelleyen = g.kim || ''; o.guncelleme = simdi(); }
  else {
    o = { id: yeniId('t'), acan: g.kim || '', olusturma: simdi(), istekId: g.istekId || '' };
    alanlar.forEach(k => { o[k] = v[k] == null ? '' : v[k]; });
    if (!o.durum) o.durum = 'Görüşülecek';
  }
  satirYaz('Teklifler', o);
  return { teklif: temiz(o) };
}

/* ---------- Ana menü özeti: tek çağrıda günün sayıları ---------- */
function ozet() {
  const bugun = Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd'), ay = bugun.slice(0, 7);
  const bl = binalar().binalar;
  const yilSonra = t => { const p = String(t).split('-').map(Number); return Utilities.formatDate(new Date(p[0] + 1, p[1] - 1, p[2], 12), 'Europe/Istanbul', 'yyyy-MM-dd'); };
  const gunSonra = (t, n) => { const p = String(t).split('-').map(Number); return Utilities.formatDate(new Date(p[0], p[1] - 1, p[2] + n, 12), 'Europe/Istanbul', 'yyyy-MM-dd'); };
  let muayeneAcil = 0;
  bl.forEach(b => (b.muayene || []).forEach(m => {
    const son = m.etiket === 'Kırmızı' ? gunSonra(m.tarih, 60) : m.etiket === 'Sarı' ? gunSonra(m.tarih, 120) : yilSonra(m.tarih);
    if (m.etiket === 'Kırmızı' || m.etiket === 'Sarı' || son < bugun) muayeneAcil++;
  }));
  const ACIK = ['Açık', 'Yolda', 'Parça bekleniyor'];
  const a = tablo('Arizalar').filter(x => x.silindi !== '1' && ACIK.indexOf(x.durum) >= 0);
  const t = tablo('Teklifler').filter(x => x.silindi !== '1' && ['Görüşülecek', 'Teklif verildi'].indexOf(x.durum) >= 0);
  const d = tablo('Guzergah').filter(x => x.silindi !== '1' && x.tarih === bugun && x.durum !== 'İptal');
  return {
    bugun, bina: bl.length, bakimKalan: bl.filter(b => String(b.sonBakim || '').slice(0, 7) !== ay).length, muayeneAcil,
    tahsilatBekleyen: bl.filter(b => Number(b.aylikUcret) > 0 && (b.odenen || []).indexOf(ay) < 0).length,
    acikAriza: a.length, acilAriza: a.filter(x => x.acil === '1').length,
    acikTeklif: t.length, aranacak: t.filter(x => x.takipTarihi && x.takipTarihi <= bugun).length,
    durakBugun: d.length, durakKalan: d.filter(x => x.durum !== 'Yapıldı').length
  };
}
