/* Çankaya Asansör Defter — ortak parçalar: sunucu, giriş ve "siz kimsiniz", tarih, fotoğraf, katmanlar */
(function () {
  const $ = id => document.getElementById(id);
  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const GUN_KISA = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const LOGO = '<svg viewBox="0 0 120 140" aria-hidden="true"><path fill="#fff" fill-rule="evenodd" d="M60 6 L116 92 L4 92 Z M60 40 L92 84 L28 84 Z"/><path fill="#F09E40" d="M30 88 L90 88 L60 134 Z"/></svg>';

  function oku(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function yaz(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} }
  function jsonOku(k, d) { try { return JSON.parse(oku(k)) || d; } catch (e) { return d; } }

  const durum = { kod: oku('ca_kod'), kim: oku('ca_kim'), personel: jsonOku('ca_personel', []) };

  /* ---------- Tarih ---------- */
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function tarih(s) { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
  function gunEkle(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function pazartesi(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); return gunEkle(x, -((x.getDay() + 6) % 7)); }
  function uzunTarih(s) { const d = tarih(s); return d.getDate() + ' ' + AYLAR[d.getMonth()] + ' ' + GUNLER[d.getDay()]; }
  function kisaTarih(s) { if (!s) return ''; const d = tarih(s); return d.getDate() + ' ' + AYLAR[d.getMonth()] + ' ' + d.getFullYear(); }
  function bugun() { return ymd(new Date()); }

  /* ---------- Yardımcılar ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function istekId(veri) {   /* aynı içerik → aynı kimlik: "Kaydet"e iki kez basılırsa kayıt ikinci kez açılmaz */
    const m = JSON.stringify(veri || {}) + (durum.kim || ''); let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < m.length; i++) { const c = m.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; }
    return 'i' + h1.toString(36) + h2.toString(36) + m.length.toString(36);
  }
  const tl = n => (Math.round(Number(String(n).replace(',', '.')) * 100) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' ₺';
  function telTemiz(t) { let d = String(t || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '9' + d; else if (d.length === 10) d = '90' + d; return d; }
  function haritaLink(adres) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(adres + (/ankara/i.test(adres) ? '' : ', Ankara')); }

  let tostZaman;
  function tost(m, hata) {
    let t = $('caTost');
    if (!t) { t = document.createElement('div'); t.id = 'caTost'; t.className = 'tost'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = m; t.classList.toggle('hata', !!hata); t.classList.add('goster');
    clearTimeout(tostZaman); tostZaman = setTimeout(() => t.classList.remove('goster'), hata ? 4200 : 2400);
  }

  /* ---------- Sunucu ---------- */
  function sor(govde, deneme) {
    deneme = deneme || 0;
    govde.kod = durum.kod; if (!govde.kim) govde.kim = durum.kim;
    if (!window.CA_EXEC || /BURAYA/.test(window.CA_EXEC)) return Promise.reject(new Error('Sunucu adresi henüz girilmedi (lib/ayar.js).'));
    return fetch(window.CA_EXEC, Object.assign({ method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(govde) },
      window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(govde.islem === 'foto' ? 60000 : 30000) } : {}))
      .then(r => r.json())
      .catch(() => {
        if (deneme >= 2 || navigator.onLine === false) {
          const h = new Error(navigator.onLine === false ? 'İnternet yok. Kaydettikleriniz telefonda bekliyor, sinyal gelince kendiliğinden gider.' : 'Sunucu yanıt vermedi. Bir dakika sonra tekrar deneyin; kayıt yapılmışsa ikinci kez açılmaz.');
          h.agHatasi = true; throw h;
        }
        return new Promise(c => setTimeout(c, 1200 * (deneme + 1))).then(() => sor(govde, deneme + 1));
      })
      .then(r => {
        if (!r.ok) {
          if (r.kodHatali) { yaz('ca_kod', ''); durum.kod = ''; girisGoster(r.hata); }
          throw new Error(r.hata || 'Sunucu hatası');
        }
        if (Array.isArray(r.personel)) personelGuncelle(r.personel);
        return r;
      });
  }

  /* ---------- Çekmeyen yerde kayıt: gönderilemeyen kayıt telefonda bekler, sinyal gelince gider ---------- */
  const KUYRUK_ANAHTAR = { kayitKaydet: 'kayit', durakKaydet: 'durak', arizaKaydet: 'ariza' };
  function kuyrukOku() { return jsonOku('ca_kuyruk', []); }
  function kuyrukYaz(l) { try { l.length ? localStorage.setItem('ca_kuyruk', JSON.stringify(l)) : localStorage.removeItem('ca_kuyruk'); return true; } catch (e) { return false; } }
  function sahte(g, kim, zaman) {               /* sunucu cevabı gibi görünen geçici kayıt: listede "sinyal bekliyor" diye görünür */
    const v = g.veri || {}, t = new Date(zaman || Date.now());
    const o = Object.assign({}, v, { id: v.id || 'bekleyen-' + g.istekId, _bekliyor: true, acan: v.acan || kim || durum.kim,
      olusturma: v.olusturma || (ymd(t) + ' ' + ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2)) });
    if (g.islem === 'arizaKaydet' && !o.durum) o.durum = 'Açık';
    if (g.islem === 'durakKaydet' && !o.durum) o.durum = 'Planlandı';
    return o;
  }
  function fotolariYukle(g, fotolar) {           /* sırayla yükler; yüklenen fotoğraf kayda bağlanır, kalan listede kalır */
    if (!fotolar || !fotolar.length) return Promise.resolve();
    g.veri.fotolar = g.veri.fotolar || [];
    return fotoYukle(fotolar[0]).then(id => { g.veri.fotolar.push(id); fotolar.shift(); return fotolariYukle(g, fotolar); });
  }
  function kaydet(govde, fotolar) {
    fotolar = (fotolar || []).slice();
    if (!govde.istekId && !(govde.veri && govde.veri.id)) govde.istekId = istekId(govde.veri);
    const kuyruga = () => {
      const g = Object.assign({}, govde); delete g.kod; delete g.kim;
      const zaman = Date.now(), l = kuyrukOku(); l.push({ g, fotolar, kim: durum.kim, zaman });
      if (!kuyrukYaz(l)) throw new Error('Telefonda yer kalmadı, kayıt saklanamadı. Fotoğrafları azaltıp tekrar deneyin.');
      serit();
      const r = { ok: true, bekliyor: true }; r[KUYRUK_ANAHTAR[govde.islem]] = sahte(g, durum.kim, zaman); return r;
    };
    if (navigator.onLine === false) return Promise.resolve().then(kuyruga);
    return fotolariYukle(govde, fotolar).then(() => sor(govde)).catch(e => { if (e.agHatasi) return kuyruga(); throw e; });
  }
  function bekleyenler(islem) { return kuyrukOku().filter(x => x.g.islem === islem).map(x => sahte(x.g, x.kim, x.zaman)); }
  let gonderiyor = false;
  function kuyrukGonder() {
    if (gonderiyor || !durum.kod || navigator.onLine === false) return Promise.resolve();
    const l = kuyrukOku(); if (!l.length) { serit(); return Promise.resolve(); }
    gonderiyor = true; serit();
    const ilk = l[0], g = Object.assign({}, ilk.g, { kim: ilk.kim });
    const ilkiAt = () => { const k = kuyrukOku(); if (k.length && k[0].zaman === ilk.zaman) k.shift(); kuyrukYaz(k); };
    return fotolariYukle(g, ilk.fotolar).then(() => sor(g)).then(r => {
      ilkiAt(); gonderiyor = false;
      if (window.CA && CA.onGonderildi) try { CA.onGonderildi(ilk.g.islem, r); } catch (x) {}
      if (!kuyrukOku().length) tost('Bekleyen kayıtlar gönderildi');
      return kuyrukGonder();
    }).catch(e => {
      gonderiyor = false;
      if (e.agHatasi) { const k = kuyrukOku(); if (k.length && k[0].zaman === ilk.zaman) { k[0] = ilk; kuyrukYaz(k); } serit(); return; }
      ilkiAt(); tost('Bekleyen bir kayıt sunucuya kabul edilmedi: ' + e.message, true); return kuyrukGonder();
    });
  }
  function serit() {
    let el = $('caSerit'); const n = kuyrukOku().length;
    if (!n) { if (el) el.hidden = true; return; }
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.id = 'caSerit'; el.className = 'serit';
      el.addEventListener('click', () => { kuyrukGonder(); if (navigator.onLine === false) tost('İnternet yok. Sinyal gelince kendiliğinden gönderilecek.'); });
      document.body.appendChild(el);
    }
    el.hidden = false; el.textContent = gonderiyor ? '⏳ Gönderiliyor… (' + n + ')' : '📶 ' + n + ' kayıt sinyal bekliyor · Gönder';
  }
  window.addEventListener('online', () => kuyrukGonder());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kuyrukGonder(); });
  setInterval(() => { if (kuyrukOku().length) kuyrukGonder(); }, 20000);

  /* ---------- Giriş ve "siz kimsiniz" ---------- */
  let hazirFn = null, basladi = false, kimDegisti = null;
  function katmanlarEkle(baslik) {
    const d = document.createElement('div');
    d.innerHTML =
      '<div class="katman" id="caGiris" hidden><div class="giris-kutu">' +
      '<div class="logo-satir"><span class="logo">' + LOGO + '</span><div><div class="marka">Çankaya Asansör</div><h1>' + esc(baslik) + '</h1></div></div>' +
      '<p>Ekip kodunu girin. Bu telefonda bir kez sorulur.</p><div id="caGirisHata" class="hata-kutu" hidden></div>' +
      '<input type="text" class="kod" id="caKod" inputmode="numeric" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore placeholder="••••••" aria-label="Ekip kodu">' +
      '<button class="ana-dugme" id="caGirisDugme" type="button">Defteri aç</button></div></div>' +
      '<div class="katman" id="caKim" hidden><div class="giris-kutu">' +
      '<div class="marka">Çankaya Asansör · Defter</div><h1>Siz kimsiniz?</h1><p>Açtığınız ve değiştirdiğiniz kayıtlarda adınız görünür.</p>' +
      '<div class="cipler" id="caKimCipler"></div>' +
      '<div class="ek-satir"><input type="text" id="caKimYeni" placeholder="Listede yoksam adım…" autocapitalize="words" aria-label="Yeni ekip üyesi adı"><button type="button" id="caKimEkle">Ekle</button></div>' +
      '</div></div>';
    while (d.firstChild) document.body.appendChild(d.firstChild);
    $('caGirisDugme').addEventListener('click', girisYap);
    $('caKod').addEventListener('keydown', e => { if (e.key === 'Enter') girisYap(); });
    $('caKimEkle').addEventListener('click', () => {
      const ad = $('caKimYeni').value.trim(); if (!ad) return;
      $('caKimEkle').disabled = true;
      sor({ islem: 'personelEkle', ad: ad })
        .then(r => { $('caKimYeni').value = ''; kimSec(r.personel.find(x => x.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr')) || ad); })
        .catch(e => tost(e.message, true)).finally(() => { $('caKimEkle').disabled = false; });
    });
  }
  function girisGoster(hata) {
    $('caKim').hidden = true; $('caGiris').hidden = false;
    $('caGirisHata').hidden = !hata; $('caGirisHata').textContent = hata || '';
    $('caKod').value = ''; setTimeout(() => $('caKod').focus(), 50);
  }
  function girisYap() {
    const kod = $('caKod').value.trim(); if (!kod) return;
    durum.kod = kod;
    $('caGirisDugme').disabled = true; $('caGirisDugme').textContent = 'Açılıyor…';
    sor({ islem: 'giris' })
      .then(() => { yaz('ca_kod', kod); $('caGiris').hidden = true; durum.kim && durum.personel.includes(durum.kim) ? hazir() : kimSor(); })
      .catch(e => { $('caGirisHata').hidden = false; $('caGirisHata').textContent = e.message; })
      .finally(() => { $('caGirisDugme').disabled = false; $('caGirisDugme').textContent = 'Defteri aç'; });
  }
  function kimSor() {
    const k = $('caKimCipler'); k.textContent = '';
    durum.personel.forEach(ad => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cip'; b.textContent = ad;
      b.setAttribute('aria-pressed', ad === durum.kim ? 'true' : 'false');
      b.addEventListener('click', () => kimSec(ad));
      k.appendChild(b);
    });
    if (!durum.personel.length) { const p = document.createElement('div'); p.className = 'bilgi'; p.textContent = 'Henüz kimse eklenmedi. Adınızı yazıp "Ekle"ye basın.'; k.appendChild(p); }
    $('caKim').hidden = false;
  }
  function kimSec(ad) {
    durum.kim = ad; yaz('ca_kim', ad);
    $('caKim').hidden = true;
    basladi ? (kimDegisti && kimDegisti(ad)) : hazir();
  }
  function hazir() { if (basladi) return; basladi = true; hazirFn && hazirFn(); serit(); setTimeout(kuyrukGonder, 800); }
  function personelGuncelle(liste) {
    durum.personel = liste; yaz('ca_personel', JSON.stringify(liste));
    const k = $('caKim'); if (k && !k.hidden) kimSor();
    window.CA && CA.onPersonel && CA.onPersonel(liste);
  }

  function basla(baslik, fn, kimFn) {
    hazirFn = fn; kimDegisti = kimFn || null;
    katmanlarEkle(baslik);
    if (!durum.kod) girisGoster(); else if (!durum.kim) kimSor(); else hazir();
  }

  /* ---------- Katman yığını: telefonun "geri" tuşu en üstteki katmanı kapatır ---------- */
  const yigin = [];
  function katmanAc(id, kapaninca) {
    $(id).hidden = false; $(id).scrollTop = 0;
    yigin.push({ id: id, f: kapaninca });
    try { history.pushState({ ca: yigin.length }, ''); } catch (e) {}
  }
  function katmanKapat() { if (yigin.length) history.back(); }
  window.addEventListener('popstate', () => {
    const k = yigin.pop(); if (!k) return;
    $(k.id).hidden = true; k.f && k.f();
  });

  /* ---------- Fotoğraf ---------- */
  const fotoBellek = {};
  function fotoKucult(dosya, uzun) {
    uzun = uzun || 1600;
    return new Promise((coz, red) => {
      const url = URL.createObjectURL(dosya), img = new Image();
      img.onload = () => {
        const o = Math.min(1, uzun / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); coz(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); red(new Error('Bu fotoğraf açılamadı. Yeniden çekip deneyin.')); };
      img.src = url;
    });
  }
  function fotoYukle(veri) {
    const id = istekId({ f: veri.slice(-2000), n: veri.length });
    return sor({ islem: 'fotoYukle', veri: veri, istekId: id }).then(r => { fotoBellek[r.id] = veri; return r.id; });
  }
  function fotoGetir(id) {
    if (fotoBellek[id]) return Promise.resolve(fotoBellek[id]);
    return sor({ islem: 'foto', id: id }).then(r => (fotoBellek[id] = r.veri));
  }
  function buyukGoster(id, yazi) {
    let b = $('caBuyuk');
    if (!b) {
      b = document.createElement('div'); b.id = 'caBuyuk'; b.className = 'buyuk'; b.hidden = true;
      b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', 'Fotoğraf');
      b.innerHTML = '<div class="ust2"><span id="caBuyukYazi"></span><button type="button" id="caBuyukKapat">Kapat</button></div><div class="resim" id="caBuyukResim"></div>';
      document.body.appendChild(b);
      $('caBuyukKapat').addEventListener('click', katmanKapat);
    }
    $('caBuyukYazi').textContent = yazi || '';
    const r = $('caBuyukResim'); r.innerHTML = '<span>Yükleniyor…</span>';
    katmanAc('caBuyuk');
    fotoGetir(id).then(v => { r.textContent = ''; const i = new Image(); i.src = v; i.alt = yazi || 'Fotoğraf'; r.appendChild(i); })
      .catch(e => { r.innerHTML = ''; const s = document.createElement('span'); s.textContent = e.message; r.appendChild(s); });
  }


  /* ---------- Google Maps konumu ---------- */
  function konumAyikla(metin) {
    let u = String(metin || ''); try { u = decodeURIComponent(u); } catch (e) {}
    const sayi = '(-?\\d{1,3}\\.\\d+)';
    const m = u.match(new RegExp('!3d' + sayi + '!4d' + sayi)) || u.match(new RegExp('@' + sayi + ',' + sayi)) ||
      u.match(new RegExp('[?&](?:q|query|ll|destination|daddr|center)=' + sayi + ',\\s*' + sayi)) ||
      u.match(new RegExp('^\\s*' + sayi + '\\s*,\\s*' + sayi + '\\s*$'));
    const p = u.match(/\/place\/([^/@?]+)/), q = u.match(/[?&](?:q|query)=([^&]+)/);
    let ad = p ? p[1] : (q && !/^-?\d/.test(q[1]) ? q[1] : '');
    ad = ad.replace(/\+/g, ' ').trim();
    return { konum: m ? (+m[1]).toFixed(6) + ',' + (+m[2]).toFixed(6) : '', ad: ad };
  }
  /* Paylaşılan metin ya da bağlantıdan konum: kısa bağlantılar (maps.app.goo.gl) sunucuda çözülür */
  function konumCoz(metin) {
    metin = String(metin || '').trim();
    const url = (metin.match(/https?:\/\/\S+/) || [''])[0];
    const yerel = konumAyikla(url || metin);
    const metinAd = url ? metin.replace(url, '').replace(/\s+/g, ' ').trim() : '';
    if (yerel.konum) return Promise.resolve({ konum: yerel.konum, ad: yerel.ad || metinAd, harita: url });
    if (!url) return Promise.reject(new Error('Google Maps bağlantısı bulunamadı. Haritada yeri seçip "Paylaş → Bağlantıyı kopyala" deyin.'));
    return sor({ islem: 'konumCoz', url: url }).then(r => ({ konum: r.konum, ad: r.ad || metinAd, harita: r.harita || url }));
  }
  function konumLink(konum, adres) { return konum ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(konum) : haritaLink(adres || ''); }
  function yolHedefi(konum, adres) { return konum ? konum : encodeURIComponent(adres + (/ankara/i.test(adres) ? '' : ', Ankara')); }

  /* Konum alanı: göster / yapıştır / bulunduğum yer / kaldır. d: {konum, harita}; degisti(yeni, adBilgisi) */
  function konumAlani(el, d, degisti, adresAl) {
    function ciz() {
      el.innerHTML = '';
      if (d.konum) {
        const k = document.createElement('div'); k.className = 'konum-secili';
        k.innerHTML = '<span class="konum-ikon">📍</span><div><b>Konum eklendi</b><span></span></div>';
        k.querySelector('span:last-child').textContent = d.konum.replace(',', ', ');
        const ac = document.createElement('a'); ac.className = 'kucuk-dugme'; ac.target = '_blank'; ac.rel = 'noopener'; ac.textContent = 'Haritada aç';
        ac.href = d.harita && /^https:\/\//.test(d.harita) ? d.harita : konumLink(d.konum);
        const sil = document.createElement('button'); sil.type = 'button'; sil.className = 'kucuk-dugme'; sil.textContent = 'Kaldır';
        sil.addEventListener('click', () => { d.konum = ''; d.harita = ''; degisti && degisti(d, null); ciz(); });
        k.appendChild(ac); k.appendChild(sil); el.appendChild(k);
        return;
      }
      const w = document.createElement('div');
      w.innerHTML = '<div class="ek-satir" style="margin-top:0"><input type="text" class="konum-gir" placeholder="Google Maps bağlantısını yapıştırın" autocomplete="off" inputmode="url" aria-label="Google Maps bağlantısı"><button type="button" class="konum-ekle">Ekle</button></div>' +
        '<div class="baglantilar"><button type="button" class="konum-pano">📋 Panodan yapıştır</button><button type="button" class="konum-ben">🎯 Bulunduğum yer</button><a class="konum-ara" target="_blank" rel="noopener">🗺️ Google Maps\'te bul</a></div>' +
        '<div class="bilgi">Google Maps\'te yeri seçin → <b>Paylaş</b> → <b>Bağlantıyı kopyala</b> → buraya yapıştırın. Android\'de Paylaş menüsünden doğrudan <b>Defter</b>\'i de seçebilirsiniz.</div><div class="hata-kutu konum-hata" hidden style="margin:8px 0 0"></div>';
      el.appendChild(w);
      const gir = w.querySelector('.konum-gir'), hata = w.querySelector('.konum-hata');
      const ara = w.querySelector('.konum-ara');
      const araGuncelle = () => { ara.href = haritaLink((adresAl && adresAl()) || 'Ankara'); };
      araGuncelle(); ara.addEventListener('pointerdown', araGuncelle); ara.addEventListener('focus', araGuncelle);
      function isle(metin) {
        if (!String(metin || '').trim()) return;
        hata.hidden = true; w.querySelector('.konum-ekle').disabled = true; w.querySelector('.konum-ekle').textContent = 'Okunuyor…';
        konumCoz(metin).then(r => {
          if (!r.konum) throw new Error('Bu bağlantı bir arama, kesin konum yok. Google Maps\'te yerin kendisine (kırmızı iğneye) dokunup oradan paylaşın.');
          d.konum = r.konum; d.harita = r.harita || ''; degisti && degisti(d, r); ciz(); tost('Konum eklendi');
        }).catch(e => { hata.hidden = false; hata.textContent = e.message; })
          .finally(() => { const b = w.querySelector('.konum-ekle'); if (b) { b.disabled = false; b.textContent = 'Ekle'; } });
      }
      w.querySelector('.konum-ekle').addEventListener('click', () => isle(gir.value));
      gir.addEventListener('paste', () => setTimeout(() => isle(gir.value), 0));
      gir.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); isle(gir.value); } });
      w.querySelector('.konum-pano').addEventListener('click', () => {
        if (!navigator.clipboard || !navigator.clipboard.readText) { gir.focus(); tost('Bağlantıyı kutuya yapıştırın'); return; }
        navigator.clipboard.readText().then(t => { gir.value = t; isle(t); }).catch(() => { gir.focus(); tost('Bağlantıyı kutuya yapıştırın'); });
      });
      w.querySelector('.konum-ben').addEventListener('click', () => {
        if (!navigator.geolocation) return tost('Bu telefonda konum alınamıyor', true);
        const b = w.querySelector('.konum-ben'); b.disabled = true; b.textContent = 'Konum alınıyor…';
        navigator.geolocation.getCurrentPosition(p => {
          d.konum = p.coords.latitude.toFixed(6) + ',' + p.coords.longitude.toFixed(6); d.harita = '';
          degisti && degisti(d, { konum: d.konum, ad: '' }); ciz(); tost('Bulunduğunuz yer eklendi');
        }, () => { b.disabled = false; b.textContent = '🎯 Bulunduğum yer'; tost('Konum izni verilmedi', true); }, { enableHighAccuracy: true, timeout: 15000 });
      });
    }
    ciz();
    return { ciz, isle: t => { d.konum = ''; ciz(); const g = el.querySelector('.konum-gir'); if (g) { g.value = t; el.querySelector('.konum-ekle').click(); } } };
  }


  /* ---------- Ay, muayene, yorum ---------- */
  const ayAnahtar = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  function ayEkle(anahtar, n) { const p = anahtar.split('-').map(Number); return ayAnahtar(new Date(p[0], p[1] - 1 + n, 15)); }
  function ayYazi(anahtar) { const p = anahtar.split('-').map(Number); return AYLAR[p[1] - 1] + ' ' + p[0]; }
  function gunFarki(a, b) { return Math.round((tarih(b) - tarih(a)) / 86400000); }
  /* Asansör Periyodik Kontrol Yönetmeliği m.11: kırmızıda 60, sarıda 120 gün; mavi ve yeşilde bir sonraki yıllık kontrol */
  function muayeneDurum(m) {
    if (!m || !m.tarih) return { yok: true, yazi: 'Kayıt yok', sinif: 'kisi', kalan: -99999 };
    const e = m.etiket || '';
    const d = tarih(m.tarih);
    let son, ne;
    if (e === 'Kırmızı') { son = gunEkle(d, 60); ne = 'Kırmızı: eksikler 60 gün içinde'; }
    else if (e === 'Sarı') { son = gunEkle(d, 120); ne = 'Sarı: eksikler 120 gün içinde'; }
    else { son = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate(), 12); ne = (e ? e + ' etiket · ' : '') + 'yıllık kontrol'; }
    const kalan = gunFarki(bugun(), ymd(son));
    return { son: ymd(son), kalan, ne, etiket: e, yazi: kalan < 0 ? (-kalan) + ' gün geçti' : kalan === 0 ? 'Bugün' : kalan + ' gün kaldı',
      sinif: kalan < 0 || e === 'Kırmızı' ? 'gecmis' : kalan <= 30 || e === 'Sarı' ? 'uyari' : 'tamam' };
  }
  /* ---------- Aylık bakım kontrol listesi ---------- */
  const KONTROL = [
    ['makine', 'Makine, motor ve redüktör (yağ, ses, ısınma)'], ['fren', 'Fren'], ['regulator', 'Hız regülatörü ve paraşüt fren'],
    ['pano', 'Kumanda panosu ve kontaktörler'], ['halat', 'Halatlar / kayışlar ve bağlantıları'], ['ray', 'Kılavuz raylar ve yağlama'],
    ['kuyu', 'Kuyu dibi, tampon ve kuyu temizliği'], ['kabinKapi', 'Kabin kapısı ve fotosel'], ['katKapi', 'Kat kapıları ve kilitleri'],
    ['stop', 'Acil stop ve kumanda butonları'], ['alarm', 'Alarm ve acil çağrı (interkom)'], ['isik', 'Kabin aydınlatması ve acil aydınlatma'],
    ['seviye', 'Kat seviyelemesi']
  ];
  function kontrolOzet(k) {
    const l = Array.isArray(k) ? k : []; if (!l.length) return null;
    const ad = m => (KONTROL.find(x => x[0] === m) || [m, m])[1];
    const tamam = l.filter(x => x.d === 'tamam').length, sorun = l.filter(x => x.d === 'sorun'), yok = l.filter(x => x.d === 'yok').length;
    return { tamam, yok, sorun: sorun.map(x => ad(x.m)), bakilan: tamam + sorun.length,
      yazi: 'Kontrol listesi: ' + tamam + '/' + (tamam + sorun.length) + ' tamam' + (sorun.length ? ' · Sorun: ' + sorun.map(x => ad(x.m)).join(', ') : '') + (yok ? ' · ' + yok + ' madde bu asansörde yok' : '') };
  }
  function sureYazi(bas, bit) {                 /* "2025-01-01 10:20" → "2 sa 15 dk" */
    const z = x => { const m = String(x || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; };
    const a = z(bas), b = bit ? z(bit) : new Date(); if (!a || !b) return '';
    const dk = Math.max(0, Math.round((b - a) / 60000));
    if (dk < 60) return dk + ' dk'; if (dk < 1440) return Math.floor(dk / 60) + ' sa ' + (dk % 60 ? dk % 60 + ' dk' : '');
    return Math.floor(dk / 1440) + ' gün ' + (Math.floor(dk % 1440 / 60) ? Math.floor(dk % 1440 / 60) + ' sa' : '');
  }
  const YORUM_LINK = 'https://search.google.com/local/writereview?placeid=ChIJ-yIso-ZP0xQRp41S06NrOlA';
  function yorumMesaji(b) {
    return 'Merhaba' + (b.yonetici ? ' ' + b.yonetici : '') + ',\n\nBugün ' + b.ad + ' asansörünün aylık bakımını yaptık. ' +
      'Hizmetimizden memnunsanız Google\'da birkaç cümlelik bir yorum bizim için çok değerli:\n' + YORUM_LINK + '\n\nTeşekkürler,\nÇankaya Asansör';
  }
  function yorumWaLink(b) { return 'https://wa.me/' + telTemiz(b.yoneticiTel) + '?text=' + encodeURIComponent(yorumMesaji(b)); }

  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  window.CA = { $, AYLAR, GUNLER, GUN_KISA, LOGO, durum, oku, yaz, jsonOku, ymd, tarih, gunEkle, pazartesi, uzunTarih, kisaTarih, bugun,
    esc, istekId, tl, telTemiz, haritaLink, tost, sor, basla, kimSor, katmanAc, katmanKapat, fotoKucult, fotoYukle, fotoGetir, buyukGoster, fotoBellek, konumAyikla, konumCoz, konumLink, yolHedefi, konumAlani,
    ayAnahtar, ayEkle, ayYazi, gunFarki, muayeneDurum, YORUM_LINK, yorumMesaji, yorumWaLink, kaydet, bekleyenler, kuyrukGonder, KONTROL, kontrolOzet, sureYazi };
})();
