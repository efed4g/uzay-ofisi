"""Kullanım kuralları (Aşama 1c): ofis payı, toplam emniyet, haftalık uyarı, ölçüm haftası, "Devam et".

- Ofis payı: bu 5 saatlik pencerede ofisin KENDİ işlerinin eşdeğer maliyeti (kosu_bitti, ceo_bitti, yoklama_bitti),
  "yüzde 1 ≈ kaç eşdeğer dolar" oranıyla pencerenin yüzdesine çevrilir. Oran, koşuların başında ve sonunda görülen
  5 saatlik kullanım farkından öğrenilir (medyan); ayarla elle de verilebilir.
- Ölçüm haftasında (ilk OLCUM_HAFTASI_GUN gün) eşikler yalnız uyarı verir; iş durdurulmaz.
- Sonra: ofis payı sınıra gelince yeni iş başlamaz ("Devam et" o pencere için aşar);
  Claude'un bildirdiği toplam kullanım emniyet sınırına gelince "Devam et" de yetmez, "Yine de devam et" gerekir.
- Hiçbir şey kendiliğinden çalışmaz; bu modül yalnız karar verir ve dosya okur/yazar (durum/).
Yalnız stdlib.
"""
import json
import math
import os
import statistics
import time
from datetime import datetime

from . import ortak

KURAL_AYAR_DOSYASI = os.path.join(ortak.DURUM_DIZINI, "kurallar.json")
OLCUM_DOSYASI = os.path.join(ortak.DURUM_DIZINI, "olcum.json")
DEVAM_DOSYASI = os.path.join(ortak.DURUM_DIZINI, "devam.json")
DEVAM_KILIDI = os.path.join(ortak.DURUM_DIZINI, "devam.lock")
PENCERE_SN = 5 * 3600
# olaylar.jsonl büyüyebilir: her denetimde yalnız sondaki bu kadar bayt okunur (≈ son birkaç günün olayları)
OLAY_KUYRUGU_BAYT = 4 * 1024 * 1024

# Varsayılanlar (kullanıcı kararı, 18 Kasım); durum/kurallar.json ile değiştirilebilir, yalnız aralık içindeki değerler kabul edilir.
VARSAYILAN_AYARLAR = {
    "ofis_pay_siniri": 60.0,
    "toplam_emniyet": 90.0,
    "haftalik_uyari": 60.0,
    "uyari_orani": 0.8,
    "olcum_haftasi_gun": 7.0,
    "yuzde_basina_usd": None,
}
AYAR_ARALIKLARI = {
    "ofis_pay_siniri": (1.0, 100.0),
    "toplam_emniyet": (1.0, 100.0),
    "haftalik_uyari": (1.0, 100.0),
    "uyari_orani": (0.1, 1.0),
    "olcum_haftasi_gun": (0.0, 30.0),
    "yuzde_basina_usd": (0.0001, 1000.0),
}
# Oran öğrenmede kullanılacak koşu: en az bu kadar maliyet, son bu kadar gün
ORAN_EN_AZ_MALIYET_USD = 0.02
ORAN_GUN = 7
ORAN_EN_AZ_ORNEK = 3
# %1 çözünürlükte küçük artış gürültülü: örnek için en az bu kadar puan artış
ORAN_EN_AZ_ARTIS_YUZDE = 2.0
DEVAM_TURLERI = ("devam", "yine_de")


def _sayi(deger):
    """bool olmayan, sonlu sayı mı?"""
    return isinstance(deger, (int, float)) and not isinstance(deger, bool) and math.isfinite(deger)


def _json_oku(yol):
    """JSON dosyası; yok, bozuk, kilitli ya da okunamıyorsa None (denetim hiçbir dosya yüzünden düşmez)."""
    try:
        return ortak.json_oku(yol)
    except (OSError, ValueError):
        return None


def _pencere_kimligi(yenilenme):
    """Pencere yenilenme anı dakikaya yuvarlanır: resetsAt okumadan okumaya birkaç sn oynasa da aynı pencere sayılır."""
    return None if yenilenme is None else round(yenilenme / 60)


def ayarlar():
    """Varsayılanlar + durum/kurallar.json'daki geçerli değerler (geçersiz/aralık dışı değer yok sayılır)."""
    sonuc = dict(VARSAYILAN_AYARLAR)
    dosya = _json_oku(KURAL_AYAR_DOSYASI)
    if not isinstance(dosya, dict):
        return sonuc
    for ad, (alt, ust) in AYAR_ARALIKLARI.items():
        deger = dosya.get(ad)
        if _sayi(deger) and alt <= deger <= ust:
            sonuc[ad] = float(deger)
    return sonuc


def olcum_baslangici():
    """Ölçüm haftasının başladığı an (epoch sn). İlk çağrıda kaydedilir; sonra hep aynı."""
    veri = _json_oku(OLCUM_DOSYASI)
    if isinstance(veri, dict) and _sayi(veri.get("baslangic_ts")):
        return float(veri["baslangic_ts"])
    simdi = time.time()
    try:
        os.makedirs(ortak.DURUM_DIZINI, exist_ok=True)
        ortak.json_yaz(OLCUM_DOSYASI, {"baslangic": ortak.simdi_iso(), "baslangic_ts": simdi})
    except OSError:
        pass  # yazılamazsa ölçüm haftası şimdiden sayılır (güvenli yön: engel yok)
    return simdi


def _olaylar():
    """olaylar.jsonl'in son OLAY_KUYRUGU_BAYT'ındaki olaylar (bozuk/yarım satır atlanır; okunamazsa boş)."""
    try:
        with open(ortak.OLAYLAR, "rb") as f:
            f.seek(0, os.SEEK_END)
            boyut = f.tell()
            f.seek(max(0, boyut - OLAY_KUYRUGU_BAYT))
            ham = f.read()
    except OSError:
        return []
    satirlar = ham.split(b"\n")
    if boyut > OLAY_KUYRUGU_BAYT:
        satirlar = satirlar[1:]  # ilk satır ortadan kesilmiş olabilir
    olaylar = []
    for satir in satirlar:
        try:
            olay = json.loads(satir.decode("utf-8"))
        except ValueError:
            continue  # bozuk JSON ya da yarım UTF-8
        if isinstance(olay, dict):
            olaylar.append(olay)
    return olaylar


def _zaman_ts(olay):
    """Olayın "zaman" alanı (ISO) → epoch sn; okunamazsa None."""
    try:
        return datetime.fromisoformat(str(olay.get("zaman"))).timestamp()
    except (ValueError, OverflowError, OSError):
        return None


def _aralik(olay):
    """Olayın zaman aralığı (başlangıç, bitiş) epoch sn: bitiş = zaman, başlangıç = bitiş − sure_sn."""
    bitis = _zaman_ts(olay)
    if bitis is None:
        return None
    sure = olay.get("sure_sn") if _sayi(olay.get("sure_sn")) else 0
    return bitis - sure, bitis


def oran_ogren(olaylar, simdi):
    """"Yüzde 1 ≈ kaç eşdeğer dolar" tahmini: aynı pencerede başı ve sonu görülen, kullanımı en az
    ORAN_EN_AZ_ARTIS_YUZDE artmış ve başka bir ofis işiyle (koşu/CEO) zamanca çakışmayan koşuların
    maliyet / artış oranlarının medyanı. Kullanıcının kendi oturumları da artışa girdiği için tahmin gürültülüdür;
    ölçüm haftası bunu görmek içindir, ayardan elle de verilebilir. (oran ya da None, örnek sayısı)."""
    araliklar = []
    for diger in olaylar:
        if diger.get("motor") == "codex":
            continue  # Codex koşusu Claude kullanımını artırmaz (ayrı havuz): çakışma sayılmaz
        if diger.get("tur") in ("kosu_bitti", "ceo_bitti", "fikir_bitti") and _aralik(diger) is not None:
            araliklar.append((id(diger), _aralik(diger)))
    ornekler = []
    for olay in olaylar:
        if olay.get("tur") != "kosu_bitti" or not _sayi(olay.get("maliyet_usd")):
            continue
        if olay["maliyet_usd"] < ORAN_EN_AZ_MALIYET_USD:
            continue
        zaman = _zaman_ts(olay)
        if zaman is None or simdi - zaman > ORAN_GUN * 86400:
            continue
        bas = olay.get("kullanim_bas") if isinstance(olay.get("kullanim_bas"), dict) else {}
        son = olay.get("kullanim_son") if isinstance(olay.get("kullanim_son"), dict) else {}
        if not (_sayi(bas.get("oran")) and _sayi(son.get("oran"))):
            continue
        if not (_sayi(bas.get("yenilenme")) and _sayi(son.get("yenilenme"))):
            continue
        if _pencere_kimligi(bas["yenilenme"]) != _pencere_kimligi(son["yenilenme"]):
            continue  # koşu sırasında pencere değişti
        # yuvarlama: (0,12 − 0,10) × 100 kayan noktada 1,9999… çıkar, 2 puan sayılmalı
        artis_yuzde = round((son["oran"] - bas["oran"]) * 100, 6)
        if artis_yuzde < ORAN_EN_AZ_ARTIS_YUZDE:
            continue
        benim = _aralik(olay)
        cakisan = any(kimlik != id(olay) and a[0] < benim[1] and benim[0] < a[1] for kimlik, a in araliklar)
        if cakisan:
            continue  # paralel iş artışı şişirir
        ornekler.append(olay["maliyet_usd"] / artis_yuzde)
    if len(ornekler) < ORAN_EN_AZ_ORNEK:
        return None, len(ornekler)
    return statistics.median(ornekler), len(ornekler)


def ofis_harcamasi(olaylar, pencere_bas):
    """pencere_bas'tan bu yana ofisin kendi işlerinin eşdeğer maliyeti (kosu_bitti + ceo_bitti + yoklama_bitti + fikir_bitti)."""
    toplam = 0.0
    for olay in olaylar:
        if olay.get("tur") not in ("kosu_bitti", "ceo_bitti", "yoklama_bitti", "fikir_bitti"):
            continue
        if not _sayi(olay.get("maliyet_usd")):
            continue
        zaman = _zaman_ts(olay)
        if zaman is None or zaman < pencere_bas:
            continue
        toplam += olay["maliyet_usd"]
    return toplam


def _pencere(kullanim, ad, simdi):
    """kullanim.json'dan bir pencerenin (bes_saat/haftalik) güncel yüzdesi ve yenilenme anı; eski ya da yoksa (None, None)."""
    pencere = kullanim.get(ad) if isinstance(kullanim.get(ad), dict) else {}
    oran = pencere.get("oran")
    yenilenme = pencere.get("yenilenme")
    if not _sayi(oran) or not _sayi(yenilenme) or yenilenme <= simdi:
        return None, None  # bilinmiyor ya da pencere sıfırlandı (eski değer geçersiz)
    # oran 0–1 ölçeğindedir; biçim değişir de yüzde gelirse (> 1,5) olduğu gibi alınır
    return (oran if oran > 1.5 else oran * 100), yenilenme


def devam_durumu(yenilenme):
    """Bu pencere için verilmiş "Devam et" / "Yine de devam et" onayları."""
    veri = _json_oku(DEVAM_DOSYASI)
    if not isinstance(veri, dict) or yenilenme is None or not _sayi(veri.get("pencere")):
        return {"devam": False, "yine_de": False}
    if _pencere_kimligi(veri["pencere"]) != _pencere_kimligi(yenilenme):
        return {"devam": False, "yine_de": False}
    return {"devam": bool(veri.get("devam")), "yine_de": bool(veri.get("yine_de"))}


def devam_ver(tur):
    """POST /api/devam: bu 5 saatlik pencere için "devam" ya da "yine_de" onayı yazar. (tamam, mesaj)."""
    if tur not in DEVAM_TURLERI:
        return False, "tur 'devam' ya da 'yine_de' olmalı"
    kullanim = _json_oku(ortak.KULLANIM_DOSYASI)
    _, yenilenme = _pencere(kullanim if isinstance(kullanim, dict) else {}, "bes_saat", time.time())
    if yenilenme is None:
        return False, "5 saatlik pencere bilinmiyor; önce bir iş çalışmalı (kullanım satırı gelmedi)"
    os.makedirs(ortak.DURUM_DIZINI, exist_ok=True)
    # oku-değiştir-yaz kilitli: eşzamanlı "devam" ve "yine_de" birbirini silmesin
    with open(DEVAM_KILIDI, "a") as kilit:
        with ortak.dosya_kilidi(kilit):
            onceki = devam_durumu(yenilenme)
            yeni = {"pencere": yenilenme, "devam": True, "yine_de": onceki["yine_de"] or tur == "yine_de",
                    "zaman": ortak.simdi_iso()}
            ortak.json_yaz(DEVAM_DOSYASI, yeni)
    ortak.olay_yaz({"tur": "devam_verildi", "devam_turu": tur, "pencere": yenilenme})
    return True, "onay bu pencere için kaydedildi"


def denetle(simdi=None):
    """Yeni iş başlayabilir mi? Kararı, nedenini, uyarıları ve hesap ayrıntılarını döndürür. Dosya dışında yan etkisi yok
    (ilk çağrıda ölçüm başlangıcını kaydeder)."""
    simdi = time.time() if simdi is None else simdi
    ayar = ayarlar()
    kullanim = _json_oku(ortak.KULLANIM_DOSYASI)
    kullanim = kullanim if isinstance(kullanim, dict) else {}
    toplam, yenilenme = _pencere(kullanim, "bes_saat", simdi)
    haftalik, _ = _pencere(kullanim, "haftalik", simdi)
    olaylar = _olaylar()
    pencere_bas = yenilenme - PENCERE_SN if yenilenme is not None else simdi - PENCERE_SN
    harcama = ofis_harcamasi(olaylar, pencere_bas)
    oran, ornek = oran_ogren(olaylar, simdi)
    if ayar["yuzde_basina_usd"] is not None:
        oran = ayar["yuzde_basina_usd"]
    ofis_payi = harcama / oran if oran else None
    baslangic = olcum_baslangici()
    olcum_bitis = baslangic + ayar["olcum_haftasi_gun"] * 86400
    olcum_haftasi = simdi < olcum_bitis
    devam = devam_durumu(yenilenme)

    uyarilar = []
    esik = ayar["uyari_orani"]
    if toplam is not None and toplam >= ayar["toplam_emniyet"]:
        uyarilar.append(f"Claude toplam kullanımı %{toplam:.0f}: emniyet sınırında (%{ayar['toplam_emniyet']:.0f}).")
    elif toplam is not None and toplam >= ayar["toplam_emniyet"] * esik:
        uyarilar.append(f"Claude toplam kullanımı %{toplam:.0f}: emniyet sınırına yaklaşıyor (%{ayar['toplam_emniyet']:.0f}).")
    if ofis_payi is not None and ofis_payi >= ayar["ofis_pay_siniri"]:
        uyarilar.append(f"Ofisin payı %{ofis_payi:.0f}: sınırda (%{ayar['ofis_pay_siniri']:.0f}).")
    elif ofis_payi is not None and ofis_payi >= ayar["ofis_pay_siniri"] * esik:
        uyarilar.append(f"Ofisin payı %{ofis_payi:.0f}: sınıra yaklaşıyor (%{ayar['ofis_pay_siniri']:.0f}).")
    if haftalik is not None and haftalik >= ayar["haftalik_uyari"]:
        uyarilar.append(f"Haftalık kullanım %{haftalik:.0f} (uyarı eşiği %{ayar['haftalik_uyari']:.0f}).")
    if oran is None:
        uyarilar.append(f"Ofis payı henüz hesaplanamıyor: oran öğrenilmedi ({ornek}/{ORAN_EN_AZ_ORNEK} örnek).")
    if toplam is None:
        uyarilar.append("Güncel kullanım yüzdesi bilinmiyor (son değer yok ya da pencere yenilendi).")

    engel = None
    if not olcum_haftasi:
        if toplam is not None and toplam >= ayar["toplam_emniyet"] and not devam["yine_de"]:
            engel = "emniyet"
        elif (ofis_payi is not None and yenilenme is not None and ofis_payi >= ayar["ofis_pay_siniri"]
              and not (devam["devam"] or devam["yine_de"])):
            # pencere bilinmiyorsa engel yok: "Devam et" de yazılamayacağı için kullanıcı kilitlenmesin
            engel = "ofis_payi"
    mesajlar = {
        "emniyet": (f"Claude'un toplam kullanımı %{(toplam or 0):.0f}; emniyet sınırı %{ayar['toplam_emniyet']:.0f}. "
                    "Yeni iş başlatılmadı. \"Yine de devam et\" ile bu pencere için açabilirsin."),
        "ofis_payi": (f"Ofis bu 5 saatlik pencerenin yaklaşık %{(ofis_payi or 0):.0f}'ini kullandı; sınır "
                      f"%{ayar['ofis_pay_siniri']:.0f}. Yeni iş başlatılmadı. \"Devam et\" ile bu pencere için açabilirsin."),
    }
    return {
        "izin": engel is None,
        "engel": engel,
        "mesaj": mesajlar.get(engel, ""),
        "uyarilar": uyarilar,
        "olcum_haftasi": olcum_haftasi,
        "olcum_bitis": datetime.fromtimestamp(olcum_bitis).astimezone().isoformat(timespec="seconds"),
        "toplam_yuzde": None if toplam is None else round(toplam, 1),
        "haftalik_yuzde": None if haftalik is None else round(haftalik, 1),
        "ofis_harcama_usd": round(harcama, 6),
        "ofis_payi_yuzde": None if ofis_payi is None else round(ofis_payi, 1),
        "yuzde_basina_usd": None if oran is None else round(oran, 6),
        "oran_ornek": ornek,
        "pencere_yenilenme": yenilenme,
        "devam": devam,
        "ayarlar": ayar,
    }
