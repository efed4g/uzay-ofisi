"""Uzay Ofisi testleri: yalnız standart kütüphane (unittest). Sunucu açılmaz; gerçek istek işleyici geçici bir portta denenir.

Çalıştırma (proje kökünden):  python -m unittest discover testler
Dosyaya yazan testler gerçek durum/ ve olaylar.jsonl yerine geçici bir klasör kullanır.
"""
import http.client
import json
import os
import re
import socket
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from unittest import mock

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, KOK)

from ofis import codex_motoru  # noqa: E402
import fikir_kutusu  # noqa: E402
from ofis import ortak  # noqa: E402
from ofis import sira  # noqa: E402
import sunucu  # noqa: E402


def oku(ad):
    """Proje kökündeki bir metin dosyasını okur (yalnız okuma)."""
    with open(os.path.join(KOK, ad), encoding="utf-8") as f:
        return f.read()


class SafKurallar(unittest.TestCase):
    """Dosyaya dokunmayan kurallar."""

    def test_sonra_dongusu_reddedilir(self):
        plan = [{"ajan": "a", "prompt": "x", "sonra": "b"}, {"ajan": "b", "prompt": "y", "sonra": "a"}]
        with self.assertRaises(sira.SiraHatasi):
            sira.plan_dogrula(plan)

    def test_sonra_plan_disi_ajani_gosteremez(self):
        with self.assertRaises(sira.SiraHatasi):
            sira.plan_dogrula([{"ajan": "a", "prompt": "x", "sonra": "yok"}])

    def test_sirasiz_plan_serbest(self):
        self.assertIsNone(sira.plan_dogrula([{"ajan": "a", "prompt": "x"}, {"ajan": "b", "prompt": "y"}]))

    def test_yol_temizle_ust_klasoru_reddeder(self):
        self.assertIsNone(fikir_kutusu.yol_temizle("../sunucu.py"))
        self.assertIsNone(fikir_kutusu.yol_temizle("C:/Windows/x"))
        self.assertEqual(fikir_kutusu.yol_temizle("./on-yuz\\stil.css"), "on-yuz/stil.css")

    def test_risk_on_yuz_disi_yuksek(self):
        self.assertEqual(fikir_kutusu.risk_hesapla("on-yuz", ["on-yuz/stil.css"], False), "normal")
        self.assertEqual(fikir_kutusu.risk_hesapla("on-yuz", ["sunucu.py"], False), "yuksek")

    def test_yama_on_yuz_disina_dokunamaz(self):
        yama = "diff --git a/sunucu.py b/sunucu.py\n@@ -1 +1 @@\n-a\n+b\n"
        with self.assertRaises(ValueError):
            fikir_kutusu.yama_denetle(yama)

    def test_codex_argumani_guvensiz_karakter(self):
        with self.assertRaises(ValueError):
            codex_motoru.argumanlari_denetle(["exec", "; rm -rf /"])

    def test_codex_ortami_sirlari_ayiklar(self):
        ortam = {"PATH": "p", "OPENAI_API_KEY": "s", "GITHUB_TOKEN": "s", "DB_PASSWORD": "s"}
        self.assertEqual(codex_motoru.guvenli_ortam(ortam), {"PATH": "p"})

    def test_sir_maskesi_anahtarlari_gizler(self):
        ornekler = {
            "export OPENAI_API_KEY=sk-proj-AAAAAAAAAAAAAAAAAAAAAAAA": "export OPENAI_API_KEY=«gizli»",
            "curl -H 'Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456' x": "curl -H 'Authorization: Bearer «gizli»' x",
            "git push https://ghp_AAAAAAAAAAAAAAAAAAAAAAAAAAAA@github.com/x/y": "git push https://«gizli»@github.com/x/y",
            "aws s3 ls --access-key AKIAABCDEFGHIJKLMNOP": "aws s3 ls --access-key «gizli»",
            "DB_PASSWORD=cokgizli123 npm start": "DB_PASSWORD=«gizli» npm start",
        }
        for ham, beklenen in ornekler.items():
            self.assertEqual(ortak.sir_maskele(ham), beklenen)

    def test_sir_maskesi_siradan_metni_ve_json_u_bozmaz(self):
        komut = "npm run build && node --check yardimci.js"
        self.assertEqual(ortak.sir_maskele(komut), komut)
        satir = '{"command": "export API_KEY=abc123456\\nls", "n": 1}'
        cozulen = json.loads(ortak.sir_maskele(satir))
        self.assertEqual(cozulen["command"], "export API_KEY=«gizli»\nls")

    def test_ajan_id_sonda_satir_sonu_kabul_edilmez(self):
        # desen bazı yerlerde .match ile kullanılıyor (ortak.py, sunucu.py); "frontend\n" geçmemeli
        self.assertIsNone(ortak.AJAN_ID_DESENI.match("frontend\n"))
        self.assertIsNotNone(ortak.AJAN_ID_DESENI.match("frontend"))


class Dayaniklilik(unittest.TestCase):
    """Dosya yazma kalıpları: gerçek durum/ klasörü ve olay günlüğü yerine geçici bir klasörde."""

    def setUp(self):
        gecici = tempfile.TemporaryDirectory()
        self.addCleanup(gecici.cleanup)
        self.klasor = gecici.name
        yamalar = [
            mock.patch.object(ortak, "DURUM_DIZINI", self.klasor),
            mock.patch.object(ortak, "OLAYLAR", os.path.join(self.klasor, "olaylar.jsonl")),
            mock.patch.object(sira, "SIRA_DOSYASI", os.path.join(self.klasor, "sira.json")),
            mock.patch.object(sira, "SIRA_KILIDI", os.path.join(self.klasor, "sira.lock")),
        ]
        for yama in yamalar:
            yama.start()
            self.addCleanup(yama.stop)

    def test_bozuk_sira_dosyasi_yedeklenir(self):
        bozuk = '[{"ajan": "test-yazari", "prompt": "testleri ko'
        with open(sira.SIRA_DOSYASI, "w", encoding="utf-8") as f:
            f.write(bozuk)
        sira._kilitli_degistir(lambda liste: liste)
        yedekler = [ad for ad in os.listdir(self.klasor) if ad.startswith("sira.json.bozuk-")]
        self.assertEqual(len(yedekler), 1, "bozuk kuyruğun yedeği alınmadı")
        with open(os.path.join(self.klasor, yedekler[0]), encoding="utf-8") as f:
            self.assertEqual(f.read(), bozuk)
        with open(ortak.OLAYLAR, encoding="utf-8") as f:
            son_olay = json.loads(f.readlines()[-1])
        self.assertEqual(son_olay["tur"], "dosya_bozuk")

    def test_olay_yaz_metin_alanlarini_maskeler(self):
        ortak.olay_yaz({"tur": "arac", "detay": "command=curl -H 'Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456'", "sayi": 3})
        with open(ortak.OLAYLAR, encoding="utf-8") as f:
            olay = json.loads(f.readlines()[-1])
        self.assertIn("Bearer «gizli»", olay["detay"])
        self.assertNotIn("abcdefghijklmnopqrstuvwxyz123456", olay["detay"])
        self.assertEqual(olay["sayi"], 3)

    def test_esanli_json_yaz_hata_vermez(self):
        yol = os.path.join(self.klasor, "yaris.json")
        hatalar = []

        def yaz(yazan):
            for tur in range(150):
                try:
                    ortak.json_yaz(yol, {"yazan": yazan, "tur": tur})
                except OSError as e:
                    hatalar.append(type(e).__name__)

        isciler = [threading.Thread(target=yaz, args=(yazan,)) for yazan in range(3)]
        for isci in isciler:
            isci.start()
        for isci in isciler:
            isci.join()
        self.assertEqual(hatalar, [], f"{len(hatalar)} yazım hatası: {sorted(set(hatalar))}")
        kalan_gecici = [ad for ad in os.listdir(self.klasor) if ad.endswith(".tmp")]
        self.assertEqual(kalan_gecici, [], "geçici dosya klasörde kaldı")
        self.assertEqual(ortak.json_oku(yol)["tur"], 149)


class HttpSiniri(unittest.TestCase):
    """Gerçek istek işleyici (sunucu.Isleyici) geçici bir portta; yalnız yan etkisiz istekler gönderilir."""

    @classmethod
    def setUpClass(cls):
        cls.sessiz = mock.patch.object(sunucu.Isleyici, "log_message", lambda self, *a: None)
        cls.sessiz.start()
        cls.sunucu = ThreadingHTTPServer(("127.0.0.1", 0), sunucu.Isleyici)
        cls.sunucu.daemon_threads = True
        cls.port = cls.sunucu.server_address[1]
        threading.Thread(target=cls.sunucu.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.sunucu.shutdown()
        cls.sunucu.server_close()
        cls.sessiz.stop()

    def ham_istek(self, satirlar, govde=b"", bekle=2.0):
        """Başlıkları elle yazılmış istek gönderir; cevabın ilk satırını ve tamamını döndürür."""
        baglanti = socket.create_connection(("127.0.0.1", self.port), timeout=bekle)
        try:
            baglanti.sendall(("\r\n".join(satirlar) + "\r\n\r\n").encode() + govde)
            veri = baglanti.recv(4096)
        except socket.timeout:
            return "ZAMAN AŞIMI", ""
        finally:
            baglanti.close()
        if not veri:
            return "BAĞLANTI KAPANDI", ""
        metin = veri.decode("utf-8", "replace")
        return metin.split("\r\n", 1)[0], metin

    def on_istek(self, origin, host=None):
        """Tarayıcının POST öncesi gönderdiği izin sorusu (OPTIONS); sunucuda yan etkisi yok."""
        return self.ham_istek([
            "OPTIONS /api/gorev HTTP/1.1",
            f"Host: {host or f'127.0.0.1:{self.port}'}",
            f"Origin: {origin}",
            "Access-Control-Request-Method: POST",
        ])

    def test_kendi_kokeni_kabul(self):
        ilk, _ = self.on_istek(f"http://127.0.0.1:{self.port}")
        self.assertIn(" 204", ilk)

    def test_localhost_adiyla_kendi_kokeni_kabul(self):
        ilk, _ = self.on_istek(f"http://localhost:{self.port}")
        self.assertIn(" 204", ilk)

    def test_yabanci_site_reddedilir(self):
        ilk, _ = self.on_istek("https://kotu.example")
        self.assertIn(" 403", ilk)

    def test_yabanci_host_reddedilir(self):
        ilk, _ = self.on_istek(f"http://127.0.0.1:{self.port}", host="kotu.example")
        self.assertIn(" 403", ilk)

    def test_baska_localhost_portu_reddedilir(self):
        # ör. bir ajanın kurduğu sitenin geliştirme sunucusu (Vite 5173) ofise iş yollayamamalı
        ilk, metin = self.on_istek("http://localhost:5173")
        self.assertIn(" 403", ilk)
        self.assertNotIn("Access-Control-Allow-Origin: http://localhost:5173", metin)

    def test_kendi_kokenden_post_kapidan_gecer(self):
        # arayüzün kendi POST'u güvenlik kapısından geçer; bilinmeyen yol yalnız 404 alır (403 değil)
        ilk, _ = self.ham_istek([
            "POST /api/yok HTTP/1.1",
            f"Host: 127.0.0.1:{self.port}",
            f"Origin: http://127.0.0.1:{self.port}",
            "Content-Type: application/json",
            "Content-Length: 2",
        ], govde=b"{}")
        self.assertIn(" 404", ilk)

    def test_negatif_uzunluk_400_doner(self):
        ilk, _ = self.ham_istek([
            "POST /api/yok HTTP/1.1",
            f"Host: 127.0.0.1:{self.port}",
            "Content-Type: application/json",
            "Content-Length: -1",
        ], govde=b"{}")
        self.assertIn(" 400", ilk)

    def test_sayi_olmayan_uzunluk_400_doner(self):
        ilk, _ = self.ham_istek([
            "POST /api/yok HTTP/1.1",
            f"Host: 127.0.0.1:{self.port}",
            "Content-Type: application/json",
            "Content-Length: abc",
        ], govde=b"{}")
        self.assertIn(" 400", ilk)

    def test_arayuz_sayfasi_acilir(self):
        baglanti = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(baglanti.close)
        baglanti.request("GET", "/")
        cevap = baglanti.getresponse()
        govde = cevap.read()
        self.assertEqual(cevap.status, 200)
        self.assertIn("text/html", cevap.getheader("Content-Type", ""))
        self.assertIn(b"importmap", govde)

    def test_canli_akis_baglanir(self):
        koken = f"http://127.0.0.1:{self.port}"
        baglanti = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(baglanti.close)
        baglanti.request("GET", "/api/olaylar?son=0", headers={"Origin": koken})
        cevap = baglanti.getresponse()
        self.assertEqual(cevap.status, 200)
        self.assertIn("text/event-stream", cevap.getheader("Content-Type", ""))
        self.assertEqual(cevap.getheader("Access-Control-Allow-Origin"), koken)


class BelgeTutarliligi(unittest.TestCase):
    """Belge ile kod aynı şeyi söylüyor mu? (README.md, CLAUDE.md, örnek ajan dosyası)"""

    def test_readme_api_tablosu_tum_rotalari_anlatir(self):
        rotalar = set(re.findall(r"[\"'](/api/[a-z\-/]+)[\"']", oku("sunucu.py"))) - {"/api/"}
        anlatilan = set(re.findall(r"/api/[a-z\-/{}|,]+", oku("README.md")))
        acik = set()
        for parca in anlatilan:
            # README "/api/{a,b}" ya da "/api/a|b" kısaltmalarını açar
            kok = re.match(r"(/api/(?:[a-z\-]+/)*)\{?([a-z\-,|]+)\}?", parca)
            if kok:
                acik |= {kok.group(1) + p for p in re.split(r"[,|]", kok.group(2))}
        eksik = sorted(rotalar - acik)
        self.assertEqual(eksik, [], f"{len(rotalar)} rotanın {len(eksik)} tanesi README'de yok")

    def test_atama_siniri_tek_kaynaktan(self):
        with mock.patch.object(sunucu, "ceo_defteri_bolumu", return_value=""), \
             mock.patch.object(sunucu, "sohbet_bolumu", return_value=""), \
             mock.patch.object(sunucu, "MAKS_ATAMA", 2):
            self.assertIn("En fazla 2 atama", sunucu.ceo_promptu("Örnek", {}))
            with self.assertRaisesRegex(ValueError, "çok fazla atama"):
                sunucu.ceo_dogrula({"cevap": "", "atamalar": [{}] * 3}, {}, "Örnek")
        degerler = {
            "CLAUDE.md": re.search(r"En fazla (\d+) atama", oku("CLAUDE.md")).group(1),
            "README.md": re.search(r"en fazla (\d+) atama", oku("README.md")).group(1),
            "MAKS_ATAMA (sunucu.py)": str(sunucu.MAKS_ATAMA),
        }
        self.assertEqual(len(set(degerler.values())), 1, f"belgeler ve sunucu sınırı: {degerler}")

    def test_claude_md_ajanlari_ornek_ekipte_var(self):
        tablo = re.findall(r"\|\s*`([a-z\-]+)`", oku("CLAUDE.md"))
        ornek = {a.get("id") for a in json.loads(oku("ajanlar.ekip.example.json")).get("ajanlar", [])}
        eksik = sorted(set(tablo) - ornek)
        self.assertEqual(eksik, [], "CLAUDE.md tablosundaki ajan örnek ekipte yok")

    def test_readme_baglantilari_kirik_degil(self):
        baglantilar = re.findall(r"\]\(([^)#\s]+)\)", oku("README.md"))
        kirik = sorted({b for b in baglantilar if not b.startswith("http") and not os.path.exists(os.path.join(KOK, b))})
        self.assertEqual(kirik, [], "README'de hedefi olmayan bağlantı")


if __name__ == "__main__":
    unittest.main(verbosity=2)
