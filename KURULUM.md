# Çankaya Asansör Defter — kurulum

Yapı Halıcızade defteriyle aynı: GitHub Pages'te telefona kurulan uygulama + Google E-Tablosu (Apps Script) + fotoğraflar Drive'da.

1. Google Drive'da yeni bir E-Tablo açın: "Çankaya Asansör Defter".
2. Uzantılar → Apps Script. `apps-script/Code.gs` içeriğini yapıştırın, kaydedin.
3. Düzenleyicide `kurulum` işlevini seçip Çalıştır. İzinleri verin. Günlükte ekip kodu yazar (Ayarlar sayfasında da durur).
4. Dağıt → Yeni dağıtım → Web uygulaması. Çalıştıran: Ben. Erişim: Herkes. Verilen /exec adresini kopyalayın.
5. `site/lib/ayar.js` içindeki BURAYA_APPS_SCRIPT_EXEC_ADRESI yerine bu adresi yazın.
6. `site/` klasörünü yeni bir GitHub deposuna yükleyin, Settings → Pages'ten yayına alın.
7. İsterseniz alan adı: `site/CNAME` dosyasına ör. `defter.cankayaasansor.com` yazın, DNS'te CNAME kaydı açın.
8. Ekip telefonda adresi açar, "Ana ekrana ekle" der, ekip kodunu bir kez girer, adını seçer.

Güncelleme yaparken `site/sw.js` içindeki SURUM'u bir artırın.
