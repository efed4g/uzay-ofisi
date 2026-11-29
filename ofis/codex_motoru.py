"""Codex (ChatGPT CLI) ajan motoru (Aşama 5b).

ajanlar.json'da `"motor": "codex"` olan ajan Claude yerine `codex exec` ile koşar. Codex gerçek proje dosyalarına yazar;
Claude'daki komut komut izin kuralları burada yoktur, bu yüzden korumaları koşucu koyar:
- Koşu yalnız görevdeki TEK site klasöründe (`<ajan cwd>/<site>`) olur: `-C` o klasör; `--add-dir` hiç kullanılmaz.
- Koşu öncesi: site klasöründe sır dosyası (.env*, *.pem, *.key, id_rsa* …) varsa ya da depoda hiç git kaydı yoksa koşulmaz.
- Korunan dosyalar (PLAN.md, DESIGN.md, CLAUDE.md, AGENTS.md; site ve kök) koşudan önce saklanır; değişirse özgünü
  geri konur ve koşu "kural ihlali" sayılır.
- Görev metni yalnız stdin'den gider. Komut satırına kullanıcı ya da ajan metni girmez; her argüman güvenli karakter
  denetiminden geçer (Windows'ta codex.cmd üzerinden cmd.exe'ye gittiği için).
- `danger-full-access`, `--dangerously-bypass-approvals-and-sandbox`, `--yolo`, `--add-dir` hiç kurulmaz (denetlenir).
- Codex'in kullanımı Claude sayacına ve %60/%90 kurallarına girmez (ayrı havuz); onun yerine günlük iş sayısı sınırı vardır.
Codex'in --json olay biçimi [DOĞRULANMADI]: ilk gerçek denemede kosular/<id>.log satırlarıyla teyit edilecek.
Yalnız stdlib.
"""
import fnmatch
import hashlib
import os
import re
import shutil
import subprocess

from . import ortak

MOTORLAR = ("claude", "codex")
VARSAYILAN_MOTOR = "claude"

# `codex debug models` listesinde görünen modeller (19 Kasım); gizli olanlar (gpt-reserve, codex-auto-review) yok
CODEX_MODELLERI = ("gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.1-terra", "gpt-6.1-sol", "gpt-6-astra", "gpt-6-sol",
                   "gpt-6-luna", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna")
CODEX_SEVIYELERI = ("low", "medium", "high", "xhigh", "max")
# "ultra": en yüksek düşünme + kendiliğinden alt görev dağıtımı; deneysel, payı hızlı yer, yalnız tek iş için onayla
CODEX_DENEYSEL_SEVIYE = "ultra"
ULTRA_DESTEKLEMEYEN = ("gpt-6-luna", "gpt-5.6-luna")
CODEX_VARSAYILAN_MODEL = "gpt-6.2-astra"
CODEX_VARSAYILAN_SEVIYE = "high"

# günlük iş sınırı: ajanlar.json → ayarlar.codex_gunluk_is_siniri (yoksa ya da geçersizse varsayılan)
VARSAYILAN_GUNLUK_SINIR = 20
GUNLUK_SINIR_ARALIGI = (0, 500)
GUNLUK_SAYAC_DOSYASI = os.path.join(ortak.DURUM_DIZINI, "codex-gunluk.json")

# site = ajan klasörünün (projeler/) doğrudan alt klasörü; ".." ya da ayraç içeremez
SITE_DESENI = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$")

# sır dosyası adları (büyük/küçük harf duyarsız); biri site klasöründe varsa Codex koşmaz
SIR_DESENLERI = (".env", ".env.*", "*.env", "*.pem", "*.key", "id_rsa*", "id_dsa*", "id_ecdsa*", "id_ed25519*",
                 "*.p12", "*.pfx", "*.jks", "*.keystore", ".npmrc", ".netrc", ".pypirc", ".git-credentials")
# taramada içine girilmeyen (büyük, araç üretimi) klasörler
TARAMA_ATLA = ("node_modules", ".git")
# bu kadar girdiden sonra tarama bitmemişse güvenli tarafta kalınır (koşulmaz)
TARAMA_SINIRI = 20000

# Codex'in değiştirmemesi gereken dosyalar (site klasöründe ve ajan kök klasöründe)
KORUNAN_DOSYALAR = ("PLAN.md", "DESIGN.md", "CLAUDE.md", "AGENTS.md")
KORUNAN_EN_BUYUK_BAYT = 2 * 1024 * 1024

# komut satırına giren her parça yalnız bu karakterlerden oluşur (cmd.exe'nin özel karakterleri: & | < > ^ " % ! boşluk yok)
GUVENLI_ARGUMAN = re.compile(r"^[A-Za-z0-9_:\\/.=\-]+$")
YASAK_ARGUMANLAR = ("danger-full-access", "--dangerously-bypass-approvals-and-sandbox", "--yolo", "--add-dir",
                    "--trust", "--dangerously-bypass-hook-trust", "--approve-for-me")

# OpenAI kullanım sınırı mesajları; yalnız başarısız koşuda aranır ("try again at 4:53 AM" biçimi görüldü)
# ("context window" gibi kota dışı sınırlar bilerek eşleşmez)
KOTA_DESENI = re.compile(r"usage limit|hit your limit|try again at|rate limit reached|exceeded your (?:current )?quota",
                         re.I)

# Codex sürecine geçmeyen ortam değişkenleri (adında bunlardan biri geçen): sırlar ajanın kabuğuna sızmasın
SIR_ORTAM_DESENI = re.compile(r"KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|COOKIE|SESSION", re.I)

GIT_ZAMAN_ASIMI_SN = 10

CODEX_BOLUMU = """## Codex çalışma kuralların
- Çalışma klasörün yalnız bu site: {site_yolu}. Başka sitelere, ofis klasörüne ve kullanıcının diğer klasörlerine bakma, yazma.
- PLAN.md, DESIGN.md, CLAUDE.md ve AGENTS.md dosyalarını oku ve uy ama DEĞİŞTİRME. Değişirse koşu "kural ihlali" sayılır ve geri alınır.
- .env, anahtar, token, parola içeren dosyaları açma; sır yazdırma.
- git commit / push yapma, paket kurma (npm/pip install), ağdan bir şey indirme. Gerekiyorsa öneri olarak yaz.
- Bitince değiştirdiğin dosyaları yollarıyla listele.

"""


class SiteHatasi(ValueError):
    """Site adı ya da klasörü geçersiz (koşu başlamaz)."""


class OnKontrolHatasi(ValueError):
    """Koşu öncesi güvenlik denetimi geçmedi (sır dosyası, git kaydı yok …); Codex çağrılmaz."""


# ---------- ajan ve seçim ----------

def motor(ajan):
    """Ajanın motoru: "claude" (varsayılan) | "codex"."""
    deger = ajan.get("motor") or VARSAYILAN_MOTOR
    return deger if deger in MOTORLAR else VARSAYILAN_MOTOR


def codex_mi(ajan):
    return motor(ajan) == "codex"


def varsayilan_model(ajan):
    """Codex ajanının varsayılan modeli: ajanlar.json'daki model izinliyse o, değilse CODEX_VARSAYILAN_MODEL."""
    return ajan.get("model") if ajan.get("model") in CODEX_MODELLERI else CODEX_VARSAYILAN_MODEL


def ultra_destekler(model):
    return model in CODEX_MODELLERI and model not in ULTRA_DESTEKLEMEYEN


# ---------- site ----------

def _baglanti_mi(yol):
    """Sembolik bağ ya da (Windows) bağlantı noktası mı?"""
    if os.path.islink(yol):
        return True
    junction = getattr(os.path, "isjunction", None)
    return bool(junction and junction(yol))


def _ayni_yol(a, b):
    return os.path.normcase(os.path.realpath(a)) == os.path.normcase(os.path.realpath(b))


def site_klasoru(ajan, site):
    """Site adını doğrular ve klasörün gerçek yolunu döndürür: ajan klasörünün doğrudan alt klasörü, var olan,
    bağ olmayan bir klasör. Değilse SiteHatasi."""
    if not isinstance(site, str) or not SITE_DESENI.fullmatch(site):
        raise SiteHatasi("site adı geçersiz (harf, rakam, - ve _; en çok 60 karakter)")
    kok = ajan.get("cwd") or ""
    if not kok or not os.path.isdir(kok):
        raise SiteHatasi("ajanın çalışma klasörü yok")
    aday = os.path.join(kok, site)
    if not os.path.isdir(aday):
        raise SiteHatasi(f"'{site}' adında bir site klasörü yok")
    if _baglanti_mi(aday):
        raise SiteHatasi("site klasörü bir kısayol/bağ; koşulmaz")
    gercek = os.path.realpath(aday)
    if not _ayni_yol(os.path.dirname(gercek), kok):
        raise SiteHatasi("site klasörü ajan klasörünün içinde değil")
    return gercek


def site_anahtari(yol):
    """Site kilidinde karşılaştırma için yolun tek biçimi."""
    return os.path.normcase(os.path.realpath(yol))


# ---------- koşu öncesi denetim ----------

def sir_dosyalari(klasor, sinir=TARAMA_SINIRI):
    """Klasörde (alt klasörler dahil; node_modules/.git hariç) sır dosyası adları. İçerik OKUNMAZ, yalnız ad bakılır.
    Tarama sınırı aşılırsa OnKontrolHatasi (bitmemiş tarama güvenli sayılmaz)."""
    bulunan = []
    sayi = 0
    for kok, dizinler, dosyalar in os.walk(klasor):
        dizinler[:] = [d for d in dizinler if d.lower() not in TARAMA_ATLA]
        for ad in [*dosyalar, *dizinler]:
            sayi += 1
            kucuk = ad.lower()
            if any(fnmatch.fnmatchcase(kucuk, desen) for desen in SIR_DESENLERI):
                bulunan.append(os.path.relpath(os.path.join(kok, ad), klasor))
        if sayi > sinir:
            raise OnKontrolHatasi(f"site klasörü çok büyük ({sinir}+ girdi); sır taraması bitmedi, Codex ile koşulmaz")
    return bulunan


def git_kaydi_var_mi(klasor):
    """Klasörün bağlı olduğu git deposunda en az bir kayıt (commit) var mı? git yoksa ya da hata verirse False."""
    git = shutil.which("git")
    if not git:
        return False
    try:
        sonuc = subprocess.run([git, "-C", klasor, "rev-parse", "--verify", "-q", "HEAD"], capture_output=True,
                               text=True, timeout=GIT_ZAMAN_ASIMI_SN,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.TimeoutExpired):
        return False
    return sonuc.returncode == 0 and bool(sonuc.stdout.strip())


def on_kontrol(site_yolu):
    """Codex koşusundan hemen önce: sır dosyası yok ve git taban kaydı var olmalı. Değilse OnKontrolHatasi."""
    sirlar = sir_dosyalari(site_yolu)
    if sirlar:
        ornek = ", ".join(sirlar[:3])
        raise OnKontrolHatasi(f"bu sitede sır dosyası var ({ornek}); Codex ile koşulmaz, Claude Frontend'i kullan")
    if not git_kaydi_var_mi(site_yolu):
        raise OnKontrolHatasi("sitenin git deposunda hiç kayıt (commit) yok; değişiklikler geri alınamaz, Codex ile koşulmaz")


# ---------- korunan dosyalar ----------

def korunan_yollar(ajan, site_yolu):
    """Korunan dosyaların tam yolları (site klasörü ve ajan kök klasörü; tekrarsız)."""
    yollar = []
    for klasor in (site_yolu, ajan.get("cwd") or ""):
        if not klasor:
            continue
        for ad in KORUNAN_DOSYALAR:
            yol = os.path.join(klasor, ad)
            if not any(_ayni_yol(yol, y) for y in yollar):
                yollar.append(yol)
    return yollar


def _oku_bayt(yol):
    """Dosyanın baytları; yoksa None. Bağ ise ya da çok büyükse OnKontrolHatasi (geri konamayacak dosya kabul edilmez)."""
    if not os.path.lexists(yol):
        return None
    if _baglanti_mi(yol) or not os.path.isfile(yol):
        raise OnKontrolHatasi(f"korunan dosya düz dosya değil: {os.path.basename(yol)}")
    if os.path.getsize(yol) > KORUNAN_EN_BUYUK_BAYT:
        raise OnKontrolHatasi(f"korunan dosya çok büyük: {os.path.basename(yol)}")
    with open(yol, "rb") as f:
        return f.read()


def korunanlari_sakla(ajan, site_yolu):
    """Koşu öncesi korunan dosyaların anlık kopyası: {yol: {"bayt", "ozet", "klasor"}} ("bayt" None = dosya yoktu)."""
    kopya = {}
    for yol in korunan_yollar(ajan, site_yolu):
        bayt = _oku_bayt(yol)
        kopya[yol] = {"bayt": bayt, "ozet": hashlib.sha256(bayt).hexdigest() if bayt is not None else None,
                      "klasor": os.path.realpath(os.path.dirname(yol))}
    return kopya


def _simdiki_ozet(yol):
    if not os.path.lexists(yol):
        return None
    if _baglanti_mi(yol) or not os.path.isfile(yol):
        return "duz-dosya-degil"
    try:
        with open(yol, "rb") as f:
            return hashlib.sha256(f.read()).hexdigest()
    except OSError:
        return "okunamadi"


def korunanlari_denetle(kopya):
    """Koşu sonrası: değişen korunan dosyaları özgününe döndürür. (degisen, geri_konamayan) ad listeleri döndürür."""
    degisen, geri_konamayan = [], []
    for yol, kayit in kopya.items():
        if _simdiki_ozet(yol) == kayit["ozet"]:
            continue
        ad = os.path.relpath(yol, os.path.dirname(kayit["klasor"]))
        degisen.append(ad)
        try:
            # klasörün kendisi bir bağla değiştirildiyse geri yazma başka yere gider: yazılmaz
            if not _ayni_yol(os.path.dirname(yol), kayit["klasor"]) or _baglanti_mi(os.path.dirname(yol)):
                raise OSError("klasör değişti")
            if os.path.lexists(yol):
                if os.path.isdir(yol) and not _baglanti_mi(yol):
                    raise OSError("dosyanın yerinde klasör var")
                os.remove(yol)  # bağ ise bağın kendisi silinir, hedefi değil
            if kayit["bayt"] is not None:
                with open(yol, "xb") as f:
                    f.write(kayit["bayt"])
        except OSError:
            geri_konamayan.append(ad)
    return degisen, geri_konamayan


# ---------- günlük sınır ----------

def gunluk_sinir(veri):
    """ajanlar.json ayarlar.codex_gunluk_is_siniri; yoksa ya da geçersizse VARSAYILAN_GUNLUK_SINIR."""
    ayarlar = (veri or {}).get("ayarlar") if isinstance(veri, dict) else None
    deger = ayarlar.get("codex_gunluk_is_siniri") if isinstance(ayarlar, dict) else None
    gecerli = isinstance(deger, int) and not isinstance(deger, bool)
    if gecerli and GUNLUK_SINIR_ARALIGI[0] <= deger <= GUNLUK_SINIR_ARALIGI[1]:
        return deger
    return VARSAYILAN_GUNLUK_SINIR


def bugunku_sayi():
    """Bugün başlatılan Codex işi sayısı (dosya bozuk ya da başka günse 0)."""
    veri = ortak.json_oku(GUNLUK_SAYAC_DOSYASI)
    if not isinstance(veri, dict) or veri.get("tarih") != ortak.bugun():
        return 0
    sayi = veri.get("sayi")
    return sayi if isinstance(sayi, int) and not isinstance(sayi, bool) and sayi >= 0 else 0


def sayaci_artir():
    """Başlatılan Codex işini sayar (sunucu bunu başlatma kilidi altında çağırır)."""
    os.makedirs(ortak.DURUM_DIZINI, exist_ok=True)
    ortak.json_yaz(GUNLUK_SAYAC_DOSYASI, {"tarih": ortak.bugun(), "sayi": bugunku_sayi() + 1})


# ---------- komut ----------

def codex_yolu():
    return shutil.which("codex")


def argumanlari_denetle(argumanlar):
    """Her argüman güvenli karakterlerden oluşmalı ve yasaklı bayrak içermemeli; değilse ValueError."""
    for parca in argumanlar:
        if not isinstance(parca, str) or not GUVENLI_ARGUMAN.fullmatch(parca):
            raise ValueError(f"güvensiz komut argümanı: {str(parca)[:60]!r}")
        if any(yasak in parca for yasak in YASAK_ARGUMANLAR):
            raise ValueError(f"yasaklı codex bayrağı: {parca[:60]!r}")


def komut_kur(model, seviye, site_yolu, son_mesaj_yolu):
    """codex exec komutu (liste). Görev metni burada YOK: stdin'den ("-") verilir."""
    if model not in CODEX_MODELLERI:
        raise ValueError("izinsiz codex modeli")
    if seviye not in (*CODEX_SEVIYELERI, CODEX_DENEYSEL_SEVIYE):
        raise ValueError("izinsiz codex seviyesi")
    codex = codex_yolu()
    if not codex:
        raise FileNotFoundError("codex bulunamadı (PATH)")
    # -c değerleri tırnaksız: TOML olarak okunamayan değer düz metin sayılır (codex.cmd tırnak kaçışı sorunu olmasın)
    argumanlar = ["exec", "-s", "workspace-write", "-m", model,
                  "-c", f"model_reasoning_effort={seviye}",
                  "-c", "approval_policy=never",
                  "-c", "sandbox_workspace_write.network_access=false",
                  "-C", site_yolu, "--skip-git-repo-check", "--ephemeral", "--color", "never", "--json",
                  "-o", son_mesaj_yolu, "-"]
    argumanlari_denetle(argumanlar)
    return [codex, *argumanlar]


def guvenli_ortam(ortam=None):
    """Codex sürecinin ortam değişkenleri: adı sır gibi görünenler (KEY, TOKEN, SECRET …) çıkarılır."""
    kaynak = os.environ if ortam is None else ortam
    return {ad: deger for ad, deger in kaynak.items() if not SIR_ORTAM_DESENI.search(ad)}


# ---------- --json olayları ----------

def _kisa(metin, n=120):
    return " ".join(str(metin or "").split())[:n]


def olay_isle(olay, iz):
    """Codex --json satırını yorumlar; iz'e metin/hata/kullanım ekler. Döndürür: ilerleme için (arac, detay) ya da None.
    Biçim [DOĞRULANMADI]: bilinmeyen tür sessizce geçilir (log'da durur)."""
    tur = olay.get("type")
    oge = olay.get("item") if isinstance(olay.get("item"), dict) else {}
    oge_turu = oge.get("type") or oge.get("item_type")
    if tur == "thread.started":
        iz["oturum"] = _kisa(olay.get("thread_id"), 80)
        return None
    if tur == "item.started" and oge_turu == "command_execution":
        return "komut", _kisa(oge.get("command"))
    if tur == "item.completed":
        if oge_turu in ("agent_message", "assistant_message"):
            metin = str(oge.get("text") or "").strip()
            if metin:
                iz["metinler"].append(metin)
            return None
        if oge_turu == "file_change":
            degisimler = oge.get("changes") if isinstance(oge.get("changes"), list) else []
            yollar = [str(d.get("path")) for d in degisimler if isinstance(d, dict) and d.get("path")]
            return "dosya", _kisa(", ".join(yollar[:3]))
        if oge_turu in ("mcp_tool_call", "web_search"):
            return oge_turu, _kisa(oge.get("tool") or oge.get("query") or "")
        if oge_turu == "error":
            # öğe düzeyindeki hata ölümcül sayılmaz (koşu sürebilir); kota aramasında kullanılır
            iz["hatalar"].append(_kisa(oge.get("message"), 300))
        return None
    if tur == "turn.completed":
        iz["tamamlandi"] = True
        kullanim = olay.get("usage")
        if isinstance(kullanim, dict):
            toplam = iz.setdefault("kullanim", {})
            for ad, sayi in kullanim.items():
                if isinstance(sayi, int) and not isinstance(sayi, bool):
                    toplam[ad] = toplam.get(ad, 0) + sayi
        return None
    if tur == "turn.failed":
        # tur başarısız: koşu başarılı sayılmaz (çıkış kodu 0 olsa da)
        iz["basarisiz_tur"] = True
        hata = olay.get("error")
        iz["hatalar"].append(_kisa(hata.get("message") if isinstance(hata, dict) else hata, 300))
        return None
    if tur == "error":
        # üst düzey hata (ör. yeniden bağlanma denemesi) tek başına başarısızlık sayılmaz; çıkış kodu ve turn.failed belirler
        iz["hatalar"].append(_kisa(olay.get("message") or olay.get("error"), 300))
    return None


def kota_mi(iz, son_metin=""):
    """Başarısız Codex koşusu OpenAI kullanım sınırına mı takıldı?"""
    parcalar = [*iz.get("hatalar", []), *iz.get("ham_satirlar", []), str(son_metin or "")]
    return bool(KOTA_DESENI.search(" ".join(parcalar)))
