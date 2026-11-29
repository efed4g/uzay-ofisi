import io
import json
import sys
import tempfile
import unittest
from contextlib import ExitStack, redirect_stdout
from pathlib import Path
from unittest.mock import patch

import kosucu
import sunucu
from ofis import codex_motoru, ortak, sira, skill


class SkillAtamasi(unittest.TestCase):
    def setUp(self):
        self.yamali = ExitStack()
        self.addCleanup(self.yamali.close)
        self.kok = Path(self.yamali.enter_context(tempfile.TemporaryDirectory()))
        self.site = self.kok / "ornek"
        self.site.mkdir()
        self.tablo = {}
        for kimlik, motor in (("frontend", "claude"), ("tasarimci", "codex"),
                              ("test-yazari", "claude"), ("arastirmaci", "claude")):
            self.tablo[kimlik] = {
                "id": kimlik, "kurulu": True, "ad": kimlik, "motor": motor, "oda": "atolye",
                "cwd": str(self.kok), "ne_zaman_metin": "", "aciklama": "", "model": "sonnet",
                "izinli_araclar": ["Bash(npx playwright test:*)", "WebSearch", "WebFetch"],
            }
        self.yama(ortak, "ajanlari_yukle", return_value=({}, self.tablo))
        for alan in ("DURUM_DIZINI", "KOSU_DIZINI", "CIKTI_DIZINI", "HAFIZA_DIZINI"):
            dizin = self.kok / alan
            dizin.mkdir()
            self.yama(ortak, alan, new=str(dizin))
        self.yama(ortak, "OLAYLAR", new=str(self.kok / "olaylar.jsonl"))
        self.yama(sira, "SIRA_DOSYASI", new=str(self.kok / "sira.json"))
        self.yama(sira, "SIRA_KILIDI", new=str(self.kok / "sira.lock"))
        self.yama(sunucu, "kural_kapisi")
        self.yama(sunucu, "tmux_yolu", return_value=None)
        self.yama(sunucu, "arkaplanda_baslat", return_value="ekran")

    def yama(self, nesne, alan, **ayar):
        return self.yamali.enter_context(patch.object(nesne, alan, **ayar))

    def test_ceo_aciklama_gorur_rehber_yalniz_secilen_ajana_gider(self):
        self.yama(sunucu, "ceo_defteri_bolumu", return_value="")
        self.yama(sunucu, "sohbet_bolumu", return_value="")
        metin = sunucu.ceo_promptu("Ana görünümü tasarla", self.tablo)
        rehber = skill.sabitle(["frontend-design"])[0]
        self.assertIn("frontend-design", metin)
        self.assertNotIn(rehber["metin"], metin)
        self.assertNotIn("webapp-testing", metin)
        for hatali in (["yok"], None, ["frontend-design"] * 2, ["find-skills"], [{}]):
            with self.subTest(hatali=hatali):
                plan = {"cevap": "", "atamalar": [{"ajan": "frontend", "prompt": "iş", "skills": hatali}]}
                _, gecerli, ret = sunucu.ceo_dogrula(plan, self.tablo, "iş")
                self.assertFalse(gecerli)
                self.assertTrue(ret[0]["neden"])
        plan = {"cevap": "", "atamalar": [{"ajan": "frontend", "prompt": "iş",
                                           "rehberler": [{"metin": "model kendisi ekledi"}]}]}
        _, gecerli, _ = sunucu.ceo_dogrula(plan, self.tablo, "iş")
        self.assertNotIn("rehberler", gecerli[0])
        sonuc = sunucu.gorev_baslat("frontend", prompt="Düğme yazısını düzelt")
        arg = ortak.json_oku(ortak.kosu_yolu(sonuc["kosu_id"], ".arg.json"))
        self.assertNotIn("rehberler", arg)
        self.assertEqual(skill.bolum([]), "")

    def test_tarama_yalniz_kurulu_site_ve_izinli_rol(self):
        ajan = self.tablo["test-yazari"]
        with self.assertRaises(sunucu.IstekHatasi):
            sunucu.gorev_baslat("test-yazari", prompt="Formu dene", skills=["webapp-testing"], site="ornek")
        for yol in ("@playwright/test/package.json", ".bin/playwright"):
            hedef = self.site / "node_modules" / yol
            hedef.parent.mkdir(parents=True)
            hedef.touch()
        self.assertEqual(skill.secenekler(ajan, ["ornek", "yok"])[0]["siteler"], ["ornek"])
        self.assertEqual(skill.secenekler(ajan, ["ornek"], ["Bash"]), [])
        self.assertEqual(skill.secenekler(self.tablo["arastirmaci"], [], ["WebFetch"]), [])

    def test_bagimli_ve_kilitli_kosuda_sabit_rehber_devam_eder(self):
        self.yama(sunucu, "YARIM_SURDURULEN_DOSYASI", new=str(self.kok / "surdurulen.json"))
        ajan = "frontend"
        plan = [{"ajan": "arastirmaci", "prompt": "Örneği araştır"},
                {"ajan": ajan, "prompt": "Görünümü uygula", "skills": ["frontend-design"], "sonra": "arastirmaci"}]
        ret = []
        baslayan, kuyruk = sunucu.plan_baslat(plan, ret, "ceo-1")
        self.assertEqual(ret, [])
        sabit = kuyruk[0]["rehberler"]
        self.assertEqual(sabit, skill.sabitle(["frontend-design"]))
        ilk = baslayan[0]["kosu_id"]
        ortak.olay_yaz({"tur": "kosu_bitti", "kosu_id": ilk, "durum": "basarili", "ozet": "Renk seçildi."})
        with patch.object(skill, "sabitle", side_effect=AssertionError("sürüm yeniden seçildi")):
            sira.isle(lambda ajan, prompt, **ek: sunucu.gorev_baslat(ajan, prompt=prompt, **ek)["kosu_id"])
            kayit = sira._oku()[0]
            self.assertEqual(kayit["durum"], "basladi")
            arg = ortak.json_oku(ortak.kosu_yolu(kayit["kosu_id"], ".arg.json"))
            self.assertEqual(arg["rehberler"], sabit)
            self.assertIn("Renk seçildi.", arg["prompt"])
            self.yama(sunucu, "yarim_listesi", return_value={"yarim": [{
                "kosu_id": kayit["kosu_id"], "ajan": ajan, "oda": "atolye", "cikti": "ilk.md", "neden_metni": "süre"}]})
            self.yama(ortak, "ajan_mesgul", return_value=False)
            sonuc = sunucu.yarim_surdur(kayit["kosu_id"])
            self.assertEqual(ortak.json_oku(ortak.kosu_yolu(sonuc["kosu_id"], ".arg.json"))["rehberler"], sabit)
        with patch.object(sunucu, "site_kilidi_sahibi", return_value={"ad": "Diğer", "ajan": "diger", "kosu_id": ilk}):
            _, bekleyen = sunucu.plan_baslat([{"ajan": ajan, "prompt": "iş", "site": "ornek",
                                               "skills": ["frontend-design"]}], [], "ceo-2")
        self.assertEqual(bekleyen[0]["kosul"], "bitince")
        self.assertEqual(bekleyen[0]["rehberler"], sabit)

    def test_iki_motorun_gercek_stdin_girdisi(self):
        self.yama(kosucu, "token_kesinle")
        self.yama(kosucu, "hafiza_oku", return_value="")
        self.yama(codex_motoru, "on_kontrol")
        rehberler = skill.sabitle(["frontend-design"])
        for kimlik in ("tasarimci", "frontend"):
            with self.subTest(kimlik=kimlik):
                stdin = self.kok / (kimlik + ".txt")
                kod = ("import pathlib,sys; pathlib.Path(sys.argv[1]).write_bytes(sys.stdin.buffer.read()); "
                       "print('{\"type\":\"result\",\"subtype\":\"success\",\"result\":\"Tamam\"}')")
                komut = [sys.executable, "-c", kod, str(stdin)]
                arg = self.kok / (kimlik + ".json")
                arg.write_text(json.dumps({"ajan": kimlik, "site": "ornek", "kosu_id": kimlik,
                                           "prompt": "Kartı tasarla", "rehberler": rehberler}), encoding="utf-8")
                motor = codex_motoru if kimlik == "tasarimci" else kosucu
                with patch.object(motor, "komut_kur", return_value=komut), redirect_stdout(io.StringIO()):
                    kosucu.kos(str(arg))
                metin = stdin.read_text(encoding="utf-8")
                self.assertEqual(metin.count(rehberler[0]["metin"]), 1)
                self.assertNotIn("webapp-testing", metin)
                olaylar = [json.loads(s) for s in Path(ortak.OLAYLAR).read_text(encoding="utf-8").splitlines()]
                bitis = next(o for o in olaylar if o.get("kosu_id") == kimlik and o["tur"] == "kosu_bitti")
                self.assertEqual((bitis["durum"], bitis["skills"]), ("basarili", ["frontend-design"]))
