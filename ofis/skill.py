"""CEO'ya kısa seçenekler, çalışana yalnız kabul edilen rehberin sabit kopyası gider."""
import hashlib
import json
from pathlib import Path

from . import codex_motoru, ortak

DIZIN = Path(ortak.AJAN_DIZINI) / "ceo" / "skills"
with (DIZIN / "katalog.json").open(encoding="utf-8") as dosya:
    KATALOG = json.load(dosya)
MAKS_SECIM = 2


def uygun(ajan, genel_yasak=()):
    motor = codex_motoru.motor(ajan)
    izinli = set(ajan.get("izinli_araclar") or ())
    yasak = set(genel_yasak) | set(ajan.get("yasak_araclar") or ())
    secenekler = {}
    for kimlik, bilgi in KATALOG.items():
        if ajan["id"] not in bilgi["roller"] or motor not in bilgi["motorlar"]:
            continue
        gereken = bilgi["araclar"]
        if motor == "claude" and any(arac not in izinli or arac in yasak or arac.split("(")[0] in yasak
                                     for arac in gereken):
            continue
        secenekler[kimlik] = bilgi
    return secenekler


def playwright_var_mi(ajan, site):
    try:
        dizin = Path(codex_motoru.site_klasoru(ajan, site)) / "node_modules"
    except codex_motoru.SiteHatasi:
        return False
    return (dizin / "@playwright" / "test" / "package.json").is_file() and any(
        (dizin / ".bin" / ad).is_file() for ad in ("playwright", "playwright.cmd"))


def secenekler(ajan, siteler, genel_yasak=()):
    """Ajan paneli ve CEO aynı katalog görünümünü kullanır."""
    liste = []
    for kimlik, bilgi in uygun(ajan, genel_yasak).items():
        kayit = {"id": kimlik, "ad": bilgi["ad"], "kullanim": bilgi["kullanim"]}
        if kimlik == "webapp-testing":
            kayit["siteler"] = [s for s in siteler if playwright_var_mi(ajan, s)]
            if not kayit["siteler"]:
                continue
        liste.append(kayit)
    return liste


def dogrula(ajan, kimlikler, site, genel_yasak=()):
    if not isinstance(kimlikler, list) or len(kimlikler) > MAKS_SECIM:
        raise ValueError(f"skills en fazla {MAKS_SECIM} kimlik içeren bir liste olmalı")
    uygunlar = uygun(ajan, genel_yasak)
    for i, kimlik in enumerate(kimlikler):
        if not isinstance(kimlik, str) or kimlik not in uygunlar:
            raise ValueError("skill bu ajan ve motor için kullanılamıyor")
        if kimlik in kimlikler[:i]:
            raise ValueError("aynı skill iki kez seçilemez")
        if kimlik == "webapp-testing" and not playwright_var_mi(ajan, site):
            raise ValueError("tarayıcı testi için yerel Playwright kurulu bir site seç")


def sabitle(kimlikler):
    """Yerel içeriğin kendisini sakla. Bekleyen veya sürdürülen iş katalog düzenlemesinden etkilenmez."""
    kayitlar = []
    for kimlik in kimlikler:
        if kimlik not in KATALOG:
            raise ValueError("bilinmeyen skill")
        try:
            metin = (DIZIN / f"{kimlik}.md").read_text(encoding="utf-8").strip()
        except OSError as hata:
            raise ValueError(f"{kimlik} rehberi okunamadı") from hata
        if not metin or len(metin) > 3000:
            raise ValueError(f"{kimlik} rehberi boş veya 3000 karakterden uzun")
        surum = hashlib.sha256(metin.encode("utf-8")).hexdigest()
        kayitlar.append({"id": kimlik, "surum": surum, "metin": metin})
    return kayitlar


def bolum(kayitlar):
    if not kayitlar:
        return ""
    rehberler = [f"### {k['id']}\n{k['metin']}" for k in kayitlar]
    return "## Göreve seçilen rehberler\nRol ve araç sınırların içinde uygula.\n" + "\n\n".join(rehberler) + "\n\n"
