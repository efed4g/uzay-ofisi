import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from ofis import durum
from ofis.olay_akisi import OlayAkisi


class AkisTesti(unittest.TestCase):
    def setUp(self):
        gecici = tempfile.TemporaryDirectory()
        self.addCleanup(gecici.cleanup)
        self.yol = Path(gecici.name) / "olaylar.jsonl"

    def ekle(self, *olaylar):
        with self.yol.open("ab") as f:
            for olay in olaylar:
                f.write(json.dumps(olay, ensure_ascii=False).encode() + b"\r\n")

    def test_gecmis_blok_sinirinda_filtrelenir(self):
        eski = {"tur": "kosu_basladi", "ajan": "yazar"}
        yeni = {"tur": "kosu_bitti", "ozet": "çalıştı"}
        self.ekle(eski, {"tur": "terminal_arac", "hedef": "a" * 68000}, {"tur": "token"}, yeni)
        kayitlar = list(OlayAkisi(self.yol, 2).oku())
        self.assertEqual([v for _, v in kayitlar if v], [eski, yeni])

    def test_yeniden_baglaninca_30dan_fazla_olay_da_gelir(self):
        self.ekle({"tur": "ilerledi", "sira": 0})
        imlec = list(OlayAkisi(self.yol, 30).oku())[-1][0]
        yeni = [{"tur": "token" if i % 2 else "terminal_arac", "sira": i} for i in range(1, 61)]
        self.ekle(*yeni)
        akis = OlayAkisi(self.yol, 30, imlec)
        self.assertEqual([v for _, v in akis.oku() if v], yeni)
        self.assertEqual(list(akis.oku()), [])

    def test_yarim_kayit_tamamlaninca_gelir(self):
        self.yol.write_bytes(b'[]\ninvalid\n{"tur":"kosu_')
        akis = OlayAkisi(self.yol, 5)
        self.assertFalse(any(v for _, v in akis.oku()))
        with self.yol.open("ab") as f:
            f.write(b'bitti"}\n')
        self.assertEqual([v for _, v in akis.oku()], [{"tur": "kosu_bitti"}])

    def test_gecmis_okunurken_eklenen_olay_kaybolmaz(self):
        self.ekle({"tur": "ilk"})
        akis = OlayAkisi(self.yol, 30)
        ilk_tur = akis.oku()
        self.assertEqual(next(ilk_tur)[1], {"tur": "ilk"})
        self.ekle({"tur": "ikinci"})
        list(ilk_tur)
        self.assertEqual([v for _, v in akis.oku()], [{"tur": "ikinci"}])

    def test_gunluk_sifirlaninca_eski_konum_kullanilmaz(self):
        self.ekle({"tur": "eski"})
        akis = OlayAkisi(self.yol, 1)
        imlec = list(akis.oku())[-1][0]
        self.yol.write_bytes(b'{"tur":"yeni"}\r\n')
        self.ekle({"tur": "diger"})
        self.assertEqual([v["tur"] for _, v in akis.oku() if v], ["yeni", "diger"])
        for bozuk in (imlec, "yanlis", "x" * 200):
            self.assertEqual([v["tur"] for _, v in OlayAkisi(self.yol, 1, bozuk).oku() if v], ["diger"])

    def test_gunluk_ilk_kez_olustugunda(self):
        akis = OlayAkisi(self.yol)
        self.assertEqual(list(akis.oku()), [("bos", None)])
        self.ekle({"tur": "ilk"})
        for okuyucu in (akis, OlayAkisi(self.yol, son_id="bos")):
            self.assertEqual([v for _, v in okuyucu.oku() if v], [{"tur": "ilk"}])


class DurumTesti(unittest.TestCase):
    def test_terminal_ve_bekleyen_is_ofis_kosusundan_ayri_sayilir(self):
        ajanlar = [{"id": "a", "durum": "uyuyor", "motor": "codex", "etkin_model": "secilen"},
                   {"id": "b", "durum": "bitti", "son_kosu": {"durum": "hata"}}]
        terminal = [{"ajan": "a", "durum": "calisiyor"}, {"ajan": "a", "durum": "bosta"}]
        sira = [{"ajan": "a", "durum": "bekliyor"}, {"ajan": "a", "durum": "iptal"}]
        a, b = durum.ozetle(ajanlar, terminal, sira)
        self.assertEqual((a["durum"], a["model"], a["calisan_terminal"], a["bekleyen_is"]), ("uyuyor", "secilen", 1, 1))
        self.assertEqual((b["durum"], b["calisan_terminal"]), ("hata", 0))

    def test_komut_sunucunun_portunu_kullanir(self):
        with tempfile.TemporaryDirectory() as kok, patch.object(durum.ortak, "KOK", kok):
            with redirect_stderr(io.StringIO()):
                self.assertEqual(durum.main([]), 1)
            Path(kok, "port").write_text("8799", encoding="ascii")
            with patch.object(durum, "listeyi_al", return_value=[]) as istek, redirect_stdout(io.StringIO()) as cikti:
                self.assertEqual(durum.main(["--json"]), 0)
            self.assertEqual(json.loads(cikti.getvalue()), {"port": 8799, "ajanlar": []})
            self.assertEqual([k.args for k in istek.call_args_list],
                             [(8799, "ajanlar"), (8799, "terminaller"), (8799, "sira")])
