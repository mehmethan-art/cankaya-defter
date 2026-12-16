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
    govde.kod = durum.kod; govde.kim = durum.kim;
    if (!window.CA_EXEC || /BURAYA/.test(window.CA_EXEC)) return Promise.reject(new Error('Sunucu adresi henüz girilmedi (lib/ayar.js).'));
    return fetch(window.CA_EXEC, Object.assign({ method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(govde) },
      window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(govde.islem === 'foto' ? 60000 : 30000) } : {}))
      .then(r => r.json())
      .catch(() => {
        if (deneme >= 2) throw new Error('Sunucu yanıt vermedi. Bir dakika sonra tekrar deneyin; kayıt yapılmışsa ikinci kez açılmaz.');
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
  function hazir() { if (basladi) return; basladi = true; hazirFn && hazirFn(); }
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

  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  window.CA = { $, AYLAR, GUNLER, GUN_KISA, LOGO, durum, oku, yaz, jsonOku, ymd, tarih, gunEkle, pazartesi, uzunTarih, kisaTarih, bugun,
    esc, istekId, tl, telTemiz, haritaLink, tost, sor, basla, kimSor, katmanAc, katmanKapat, fotoKucult, fotoYukle, fotoGetir, buyukGoster, fotoBellek };
})();
