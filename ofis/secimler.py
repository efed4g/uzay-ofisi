"""Ajan başına model ve düşünme seviyesi seçimi (Aşama 1e).

- Seçimler durum/secimler.json'da; ajanlar.json'a dokunulmaz (sunucu onu yeniden yazmaz).
- Yalnız izinli değerler kabul edilir. Seçim bir sonraki işten geçerlidir: koşu başlarken sunucu etkin modeli ve
  seviyeyi koşunun argüman dosyasına yazar, koşucu bunları --model / --effort olarak geçirir.
- "ultracode" deneyseldir: kalıcı seçim olamaz, yalnız tek bir iş için ve ayrıca onayla istenir; CEO'da kullanılamaz.
- Aşama 5b: seçim motora göredir. Codex ajanında modeller codex_motoru.CODEX_MODELLERI, deneysel seviye "ultra";
  bir motorun modeli öbür motorun ajanında geçersiz sayılır (varsayılana düşer).
Yalnız stdlib.
"""
import math
import os
import time

from . import codex_motoru
from . import ortak

SECIM_DOSYASI = os.path.join(ortak.DURUM_DIZINI, "secimler.json")
SECIM_KILIDI = os.path.join(ortak.DURUM_DIZINI, "secimler.lock")
IZINLI_MODELLER = ("opus", "sonnet", "haiku")
IZINLI_SEVIYELER = ("low", "medium", "high", "xhigh", "max")
DENEYSEL_SEVIYE = "ultracode"
VARSAYILAN_SEVIYE = "medium"
# "payı daha hızlı tüketir" uyarısı bu model ya da seviyelerde gösterilir
PAHALI_MODELLER = ("opus",)
PAHALI_SEVIYELER = ("high", "xhigh", "max")
MALIYET_ORNEGI = 10


def _ham_oku(siki=False):
    """secimler.json'un ham içeriği. Windows'ta dosya o an değiştiriliyorsa kısa yeniden dener.
    siki=True iken okunamayan dosya hata verir (kayıt sırasında diğer ajanların seçimleri silinmesin)."""
    for deneme in range(5):
        try:
            return ortak.json_oku(SECIM_DOSYASI)
        except PermissionError:
            time.sleep(.05)
        except (OSError, ValueError):
            if siki:
                raise
            return None
    if siki:
        raise OSError("secimler.json okunamadı")
    return None


def _oku(siki=False):
    """durum/secimler.json → {ajan_id: {"model"?, "seviye"?}}; yalnız geçerli kayıtlar (bozuk dosya = boş)."""
    veri = _ham_oku(siki)
    temiz = {}
    if not isinstance(veri, dict):
        return temiz
    for ajan_id, secim in veri.items():
        if not isinstance(ajan_id, str) or not ortak.AJAN_ID_DESENI.fullmatch(ajan_id) or not isinstance(secim, dict):
            continue
        kayit = {}
        # iki motorun modelleri de saklanabilir; ajana uygun olup olmadığına etkin() bakar
        if secim.get("model") in (*IZINLI_MODELLER, *codex_motoru.CODEX_MODELLERI):
            kayit["model"] = secim["model"]
        if secim.get("seviye") in IZINLI_SEVIYELER:
            kayit["seviye"] = secim["seviye"]
        if kayit:
            temiz[ajan_id] = kayit
    return temiz


def modeller(ajan):
    """Ajanın motoruna göre izinli modeller."""
    return codex_motoru.CODEX_MODELLERI if codex_motoru.codex_mi(ajan) else IZINLI_MODELLER


def seviyeler(ajan):
    return codex_motoru.CODEX_SEVIYELERI if codex_motoru.codex_mi(ajan) else IZINLI_SEVIYELER


def deneysel_seviye(ajan):
    """Tek iş için onayla istenen deneysel seviye: Claude'da "ultracode", Codex'te "ultra"."""
    return codex_motoru.CODEX_DENEYSEL_SEVIYE if codex_motoru.codex_mi(ajan) else DENEYSEL_SEVIYE


def varsayilan(ajan):
    """Seçim yokken (model, seviye)."""
    if codex_motoru.codex_mi(ajan):
        return codex_motoru.varsayilan_model(ajan), codex_motoru.CODEX_VARSAYILAN_SEVIYE
    return ajan["model"], VARSAYILAN_SEVIYE


def etkin(ajan):
    """Ajanın bir sonraki işte kullanılacak (model, seviye) çifti: seçim varsa (ve ajanın motoruna uygunsa) o,
    yoksa varsayılan (Claude: ajanlar.json modeli + orta seviye; Codex: varsayılan Codex modeli + high)."""
    secim = _oku().get(ajan["id"], {})
    model, seviye = varsayilan(ajan)
    if secim.get("model") in modeller(ajan):
        model = secim["model"]
    if secim.get("seviye") in seviyeler(ajan):
        seviye = secim["seviye"]
    return model, seviye


def kaydet(ajan_id, govde, tablo):
    """POST /api/secimler: {"ajan", "model"?, "seviye"?}; null o alanı varsayılana döndürür. (tamam, mesaj ya da yeni seçim)."""
    if not isinstance(ajan_id, str) or ajan_id not in tablo:
        return False, "bilinmeyen ajan"
    if "model" not in govde and "seviye" not in govde:
        return False, "model ya da seviye gerekli"
    ajan = tablo[ajan_id]
    model = govde.get("model")
    seviye = govde.get("seviye")
    if "model" in govde and model is not None and model not in modeller(ajan):
        return False, f"model şunlardan biri olmalı: {', '.join(modeller(ajan))}"
    if seviye in (DENEYSEL_SEVIYE, codex_motoru.CODEX_DENEYSEL_SEVIYE):
        return False, f"{seviye} kalıcı seçilemez; yalnız tek bir iş için, ayrıca onayla istenir"
    if "seviye" in govde and seviye is not None and seviye not in seviyeler(ajan):
        return False, f"seviye şunlardan biri olmalı: {', '.join(seviyeler(ajan))}"
    os.makedirs(ortak.DURUM_DIZINI, exist_ok=True)
    with open(SECIM_KILIDI, "a") as kilit:
        with ortak.dosya_kilidi(kilit):
            try:
                hepsi = _oku(siki=True)
            except (OSError, ValueError):
                return False, "seçim dosyası okunamadı; tekrar dene"
            kayit = dict(hepsi.get(ajan_id, {}))
            for alan, deger in (("model", model), ("seviye", seviye)):
                if alan not in govde:
                    continue
                if deger is None:
                    kayit.pop(alan, None)
                else:
                    kayit[alan] = deger
            if kayit:
                hepsi[ajan_id] = kayit
            else:
                hepsi.pop(ajan_id, None)
            ortak.json_yaz(SECIM_DOSYASI, hepsi)
    return True, kayit


def _sayi(deger):
    return isinstance(deger, (int, float)) and not isinstance(deger, bool) and math.isfinite(deger)


def ortalama_maliyetler(olaylar):
    """Ajan başına son MALIYET_ORNEGI işin ortalama eşdeğer maliyeti (CEO için ceo_bitti)."""
    toplar = {}
    for olay in olaylar:
        if not isinstance(olay, dict):
            continue
        tur = olay.get("tur")
        if tur not in ("kosu_bitti", "ceo_bitti") or not _sayi(olay.get("maliyet_usd")):
            continue
        ajan_id = "ceo" if tur == "ceo_bitti" else olay.get("ajan")
        if not isinstance(ajan_id, str):
            continue
        toplar.setdefault(ajan_id, []).append(olay["maliyet_usd"])
    return {ajan_id: {"ortalama_usd": round(sum(degerler[-MALIYET_ORNEGI:]) / len(degerler[-MALIYET_ORNEGI:]), 6),
                      "ornek": len(degerler[-MALIYET_ORNEGI:])}
            for ajan_id, degerler in toplar.items()}


def uyari(model, seviye, motor="claude"):
    """Seçim payı hızlı tüketiyorsa kısa Türkçe uyarı, değilse boş metin."""
    if motor == "codex":
        # Codex kullanımı ofiste ölçülemez; ChatGPT payından yer
        if seviye in PAHALI_SEVIYELER:
            return "Codex: kullanım ölçülemiyor; yüksek seviye ChatGPT payını daha hızlı tüketir."
        return "Codex: kullanım ölçülemiyor (ChatGPT payından yer)."
    pahali = any(ad in str(model).lower() for ad in PAHALI_MODELLER)  # "claude-opus-…" gibi tam adlar da
    if pahali and seviye in PAHALI_SEVIYELER:
        return "Opus + yüksek seviye: kullanım payını en hızlı tüketen seçim."
    if pahali:
        return "Opus kullanım payını daha hızlı tüketir."
    if seviye in PAHALI_SEVIYELER:
        return "Yüksek düşünme seviyesi kullanım payını daha hızlı tüketir."
    return ""


def yanit(tablo, olaylar):
    """GET /api/secimler: ajan başına etkin model/seviye, varsayılan, seçim, ortalama maliyet ve uyarı; izinli değerler."""
    secimler = _oku()
    maliyetler = ortalama_maliyetler(olaylar)
    ajanlar = {}
    for ajan_id, ajan in tablo.items():
        model, seviye = etkin(ajan)
        motor = codex_motoru.motor(ajan)
        v_model, v_seviye = varsayilan(ajan)
        ajanlar[ajan_id] = {"model": model, "seviye": seviye,
                            "varsayilan": {"model": v_model, "seviye": v_seviye},
                            "secim": secimler.get(ajan_id, {}),
                            "maliyet": maliyetler.get(ajan_id),
                            "uyari": uyari(model, seviye, motor),
                            "ultracode_izinli": ajan_id != "ceo",
                            # Aşama 5b: motor ve o motorun seçenekleri (ön yüz seçiciyi buna göre doldurur)
                            "motor": motor,
                            "modeller": list(modeller(ajan)),
                            "seviyeler": list(seviyeler(ajan)),
                            "deneysel_seviye": deneysel_seviye(ajan)}
    return {"ajanlar": ajanlar, "modeller": list(IZINLI_MODELLER), "seviyeler": list(IZINLI_SEVIYELER),
            "deneysel_seviye": DENEYSEL_SEVIYE,
            "deneysel_uyari": ("ultracode deneyseldir: Claude'un paralel alt ajanlarla çalışmasını açar ve kullanım payını "
                               "çok hızlı yiyebilir; -p kipinde etkisi henüz denenmedi. Yalnız tek bir iş için, ayrıca onayla."),
            "codex": {"modeller": list(codex_motoru.CODEX_MODELLERI), "seviyeler": list(codex_motoru.CODEX_SEVIYELERI),
                      "deneysel_seviye": codex_motoru.CODEX_DENEYSEL_SEVIYE,
                      "deneysel_uyari": ("ultra deneyseldir: en yüksek düşünme ve kendiliğinden alt görev dağıtımı; ChatGPT "
                                         "payını çok hızlı yer. Yalnız tek bir iş için, ayrıca onayla.")}}
