"""Uzay Ofisi ortak yardımcıları: yollar, ajan tablosu, olay günlüğü, durum dosyaları."""
import json
import math
import os
import re
import shutil
import tempfile
import time
from contextlib import contextmanager
from datetime import datetime, timezone

try:
    import fcntl  # macOS / Linux
except ImportError:  # Windows: fcntl yok; kilit msvcrt ile alınır
    fcntl = None
    import msvcrt

WINDOWS = os.name == "nt"

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Yapılandırma: ajanlar.example.json'ı ajanlar.json olarak kopyala (ajanlar.json .gitignore'da).
AJANLAR_DOSYASI = os.environ.get("OFIS_AJANLAR", os.path.join(KOK, "ajanlar.json"))
OLAYLAR = os.path.join(KOK, "olaylar.jsonl")
DURUM_DIZINI = os.path.join(KOK, "durum")
KOSU_DIZINI = os.path.join(KOK, "kosular")
CIKTI_DIZINI = os.path.join(KOK, "cikti")
HAFIZA_DIZINI = os.path.join(KOK, "hafiza")
AJAN_DIZINI = os.path.join(KOK, "ajan-dosyalari")
ESKI_TALIMAT_DIZINI = os.path.join(KOK, "talimatlar")

MAKS_GIRDI = 4000
MAKS_HAFIZA_EKI = 1200
MAKS_HAFIZA_MADDE = 15      # koşu prompt'una girecek en çok madde (dosyadaki eskiler silinmez)
MAKS_HAFIZA_KARAKTER = 3000  # prompt'a girecek defterin toplam karakter sınırı
MADDE_TURLERI = ("tercih", "ret", "kural")  # (tür) etiketi; ret = kullanıcının reddedip yazdığı neden
MAKS_TALIMAT = 5000  # karakter; panelden kayıt ve koşu prompt'una ekleme bu sınırla
# \Z: "$" sondaki satır sonunu da kabul ederdi ("frontend\n"); desen bazı yerlerde .match ile kullanılıyor
AJAN_ID_DESENI = re.compile(r"^[a-z0-9-]{1,40}\Z")
# Oda id'si serbest (sahnede yoksa otomatik açılır) ama prompt'a ve olaylara girdiği için harf/rakam/_/- ve en çok 40 karakter.
ODA_ID_DESENI = re.compile(r"[\w-]{1,40}")


def simdi_iso():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def bugun():
    return datetime.now().strftime("%Y-%m-%d")


class YapilandirmaHatasi(Exception):
    pass


def ajanlari_yukle():
    try:
        with open(AJANLAR_DOSYASI, encoding="utf-8") as f:
            veri = json.load(f)
    except FileNotFoundError as e:
        raise YapilandirmaHatasi(
            f"{os.path.basename(AJANLAR_DOSYASI)} yok. Önce: cp ajanlar.example.json ajanlar.json") from e
    if not isinstance(veri, dict) or not isinstance(veri.get("ajanlar"), list):
        raise YapilandirmaHatasi("ajanlar.json içinde 'ajanlar' listesi olmalı")
    tablo = {}
    for ajan in veri["ajanlar"]:
        if not AJAN_ID_DESENI.match(ajan["id"]):
            raise ValueError(f"geçersiz ajan id: {ajan['id']!r}")
        oda = ajan.get("oda") or "genel"
        if not isinstance(oda, str) or not ODA_ID_DESENI.fullmatch(oda):
            raise ValueError(f"geçersiz oda id: {oda!r} (ajan {ajan['id']})")
        # Aşama 5b: motor "claude" (varsayılan) | "codex"; bilinmeyen değer ve Codex'li CEO kabul edilmez
        motor = ajan.get("motor") or "claude"
        if motor not in ("claude", "codex"):
            raise ValueError(f"geçersiz motor: {motor!r} (ajan {ajan['id']})")
        if motor == "codex" and ajan["id"] == "ceo":
            raise ValueError("CEO yalnız Claude ile çalışır (motor: codex olamaz)")
        kurulu = os.path.isdir(os.path.expanduser(ajan.get("cwd") or ""))
        tablo[ajan["id"]] = {**ajan, "oda": oda, "cwd": os.path.expanduser(ajan.get("cwd") or ""), "kurulu": kurulu,
                             "motor": motor}
    return veri, tablo


def ayarlar(veri):
    """Arayüz ayarları: kullanıcı adı (selamlama) ve marka. İkisi de isteğe bağlı."""
    a = veri.get("ayarlar") if isinstance(veri.get("ayarlar"), dict) else {}
    return {"kullanici": str(a.get("kullanici") or "")[:40], "marka": str(a.get("marka") or "Uzay Ofisi")[:40]}


@contextmanager
def dosya_kilidi(f):
    """Açık dosya üzerinde süreçler arası özel kilit: POSIX'te flock, Windows'ta dosyanın ilk baytında msvcrt kilidi."""
    if fcntl:
        fcntl.flock(f, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)
        return
    fd = f.fileno()
    while True:
        os.lseek(fd, 0, os.SEEK_SET)
        try:
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
            break
        except OSError:
            time.sleep(.02)
    try:
        yield
    finally:
        os.lseek(fd, 0, os.SEEK_SET)
        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)


def dosya_degistir(gecici, hedef):
    """Geçici dosyayı hedefin yerine koyar. Windows'ta hedef o an başka süreçte açıksa kısa süre yeniden dener."""
    for deneme in range(20):
        try:
            os.replace(gecici, hedef)
            return
        except PermissionError:
            if not WINDOWS or deneme == 19:
                raise
            time.sleep(.05)


# Sır gibi görünen parçalar olay günlüğüne, canlı akışa ve koşu günlüğüne açık yazılmasın.
# Desenler tırnak ve ters bölü yutmaz: JSON satırı maskeden sonra da geçerli kalır.
SIR_DESENLERI = [
    re.compile(r"\b(sk-(?:ant-|proj-)?[A-Za-z0-9_\-]{16,})"),  # Anthropic / OpenAI anahtarı
    re.compile(r"\b(gh[pousr]_[A-Za-z0-9]{20,})"),  # GitHub belirteci
    re.compile(r"\b(AKIA[0-9A-Z]{16})\b"),  # AWS erişim anahtarı
    re.compile(r"\b(xox[abprs]-[A-Za-z0-9\-]{10,})"),  # Slack belirteci
    re.compile(r"([Bb]earer\s+)([A-Za-z0-9._\-]{20,})"),  # Authorization: Bearer …
    re.compile(r"\b([A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)[A-Z0-9_]*=)([^\s\"'\\]{6,})"),  # AD=değer
]
SIR_YERINE = "«gizli»"


def sir_maskele(metin):
    """Anahtar gibi görünen parçanın yerine «gizli» yazar; `AD=` ya da `Bearer ` önekini korur."""
    for desen in SIR_DESENLERI:
        metin = desen.sub(lambda m: (m.group(1) if m.lastindex == 2 else "") + SIR_YERINE, metin)
    return metin


def olay_yaz(olay):
    """olaylar.jsonl'e tek satır ekler (süreçler arası kilitli). İlk düzeydeki metin alanları sır maskesinden geçer."""
    olay = {ad: sir_maskele(deger) if isinstance(deger, str) else deger for ad, deger in olay.items()}
    satir = json.dumps({"zaman": simdi_iso(), **olay}, ensure_ascii=False)
    with open(OLAYLAR, "a", encoding="utf-8") as f:
        with dosya_kilidi(f):
            f.write(satir + "\n")
            f.flush()


def hafiza_yolu(ajan_id):
    return os.path.join(HAFIZA_DIZINI, f"{ajan_id}.md")


def hafiza_maddesi_ekle(ajan_id, metin, tur=None):
    """hafiza/<ajan>.md'ye tek satırlık `- [tarih] (tur) metin` maddesi ekler (kilitli; dosyaya yalnız ekleme yapılır).
    Satır sonları boşlukla birleşir (çok satırlı madde olmaz, sahte madde satırı sokulamaz). Eklenen metni döndürür."""
    if not isinstance(ajan_id, str) or not AJAN_ID_DESENI.fullmatch(ajan_id):
        raise ValueError(f"geçersiz ajan id: {ajan_id!r}")
    if tur is not None and tur not in MADDE_TURLERI:
        raise ValueError(f"geçersiz madde türü: {tur!r}")
    temiz = " ".join(str(metin).split())[:MAKS_HAFIZA_EKI]
    etiket = f"({tur}) " if tur else ""
    os.makedirs(HAFIZA_DIZINI, exist_ok=True)
    with open(hafiza_yolu(ajan_id), "a", encoding="utf-8") as f:
        with dosya_kilidi(f):
            f.write(f"\n- [{bugun()}] {etiket}{temiz}")
            f.flush()
    return temiz


def hafiza_son_maddeler(ajan_id, en_cok_madde=MAKS_HAFIZA_MADDE, en_cok_karakter=MAKS_HAFIZA_KARAKTER):
    """Defterin prompt'a girecek kısmı (satır listesi, eskiden yeniye). Madde = `- ` ile başlayan satır; yalnız son
    `en_cok_madde` madde ve toplam `en_cok_karakter` karakter alınır, en eski maddeler önce düşer. Dosya değişmez.
    Hiç madde satırı yoksa serbest metin satırları madde sayılır. Defter yok ya da boşsa []."""
    try:
        with open(hafiza_yolu(ajan_id), encoding="utf-8", errors="replace") as f:
            satirlar = [s.strip() for s in f.read().splitlines() if s.strip()]
    except FileNotFoundError:
        return []
    maddeler = [s for s in satirlar if s.startswith("- ")] or satirlar
    alinan, toplam = [], 0
    for madde in reversed(maddeler[-en_cok_madde:] if en_cok_madde > 0 else []):
        toplam += len(madde) + (1 if alinan else 0)
        if toplam > en_cok_karakter:
            if not alinan:  # en yeni madde tek başına sığmıyorsa kesilir, hiç düşmez
                alinan.append(madde[:max(1, en_cok_karakter - 1)] + "…")
            break
        alinan.append(madde)
    return alinan[::-1]


def talimat_yolu(ajan_id):
    """ajan-dosyalari/<ajan>/talimat.md: kullanıcının o rol için yazdığı kalıcı talimat. Id desenle denetlenir (yol kaçışı yok)."""
    if not isinstance(ajan_id, str) or not AJAN_ID_DESENI.fullmatch(ajan_id):
        raise ValueError(f"geçersiz ajan id: {ajan_id!r}")
    yeni = os.path.join(AJAN_DIZINI, ajan_id, "talimat.md")
    eski = os.path.join(ESKI_TALIMAT_DIZINI, f"{ajan_id}.md")
    # Eski kurulumlarda kullanıcıya özel bir rol hâlâ düz klasörde bulunabilir.
    yol = eski if not os.path.lexists(yeni) and os.path.lexists(eski) else yeni
    beklenen = os.path.join(os.path.realpath(KOK), os.path.relpath(yol, KOK))
    if os.path.islink(yol) or os.path.normcase(os.path.realpath(yol)) != os.path.normcase(beklenen):
        raise ValueError("geçersiz talimat yolu")
    return yol


def kosu_yolu(kosu_id, uzanti):
    """kosular/<kosu_id><uzanti> (uzanti noktayla: '.log', '.arg.json', '.ekran.txt')."""
    return os.path.join(KOSU_DIZINI, f"{kosu_id}{uzanti}")


def kosu_id_uret(sonek):
    """<YYYY-MM-DD-HHMMSS>-<sonek> biçiminde koşu kimliği."""
    return f"{datetime.now():%Y-%m-%d-%H%M%S}-{sonek}"


def durum_yolu(ajan_id):
    return os.path.join(DURUM_DIZINI, f"{ajan_id}.json")


def json_oku(yol, varsayilan=None):
    """JSON dosyasını okur; dosya yoksa ya da JSON bozuksa `varsayilan` döner."""
    try:
        with open(yol, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return varsayilan


def json_oku_yedekli(yol, varsayilan=None):
    """json_oku gibi; ama dosya bozuksa önce `<yol>.bozuk-<zaman>` yedeği alır ve `dosya_bozuk` olayı yazar.
    Bozuk dosya sessizce varsayılana dönüp bir sonraki yazımda kaybolmasın (ör. bekleyen iş sırası)."""
    try:
        with open(yol, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return varsayilan
    except ValueError:
        yedek = f"{yol}.bozuk-{int(time.time())}"
        shutil.copyfile(yol, yedek)
        olay_yaz({"tur": "dosya_bozuk", "dosya": os.path.basename(yol), "yedek": os.path.basename(yedek)})
        return varsayilan


def json_yaz(yol, veri, indent=1, ensure_ascii=False):
    """JSON'u önce aynı klasörde benzersiz adlı bir geçici dosyaya yazar, sonra atomik olarak yerine koyar (UTF-8).
    Benzersiz ad: aynı dosyaya aynı anda yazan iki iş birbirinin geçici dosyasını taşıyamaz."""
    klasor = os.path.dirname(yol) or "."
    fd, gecici = tempfile.mkstemp(dir=klasor, prefix=os.path.basename(yol) + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(veri, f, ensure_ascii=ensure_ascii, indent=indent)
        dosya_degistir(gecici, yol)
    except BaseException:
        try:
            os.remove(gecici)  # yarım kalan geçici dosya klasörde birikmesin
        except OSError:
            pass
        raise


def durum_oku(ajan_id):
    return json_oku(durum_yolu(ajan_id))


def durum_yaz(ajan_id, durum):
    json_yaz(durum_yolu(ajan_id), durum)


# ---------- Claude kullanım yüzdesi (claude -p stream-json çıktısındaki rate_limit_event) ----------
KULLANIM_DOSYASI = os.path.join(DURUM_DIZINI, "kullanim.json")
KULLANIM_KILIDI = os.path.join(DURUM_DIZINI, "kullanim.lock")
# rate_limit_info.unifiedWindows içindeki pencere adı → bizim alan adımız
KULLANIM_PENCERELERI = {"five_hour": "bes_saat", "seven_day": "haftalik"}


def _sayi_mi(deger):
    """bool olmayan, sonlu int ya da float mı? (NaN/sonsuz JSON'u bozar, int() taşar)"""
    return isinstance(deger, (int, float)) and not isinstance(deger, bool) and math.isfinite(deger)


def kullanim_ozeti(bilgi):
    """rate_limit_info → {"bes_saat": {"oran", "yenilenme"}, "haftalik": {...}, "durum", "tasma"}.
    oran 0-1 arasıdır (kullanım sayfasındaki yüzde / 100); yenilenme epoch saniye. Hiç pencere yoksa None."""
    if not isinstance(bilgi, dict):
        return None
    pencereler = bilgi.get("unifiedWindows")
    if not isinstance(pencereler, dict):
        return None
    ozet = {}
    for kaynak_ad, hedef_ad in KULLANIM_PENCERELERI.items():
        pencere = pencereler.get(kaynak_ad)
        if not isinstance(pencere, dict) or not _sayi_mi(pencere.get("utilization")):
            continue
        yenilenme = pencere.get("resetsAt")
        ozet[hedef_ad] = {"oran": float(pencere["utilization"]),
                          "yenilenme": int(yenilenme) if _sayi_mi(yenilenme) else None}
    if not ozet:
        return None
    ozet["durum"] = str(bilgi.get("status") or "")[:40]
    ozet["tasma"] = str(bilgi.get("overageStatus") or "")[:40]
    return ozet


def kullanim_kaydet(bilgi, kaynak):
    """Son görülen kullanımı durum/kullanim.json'a yazar (süreçler arası kilitli, en son gelen geçerli).
    Oranlar bir öncekinden farklıysa "kullanim" olayı da yazar. Kaydedilen özeti (ya da None) döndürür."""
    ozet = kullanim_ozeti(bilgi)
    if ozet is None:
        return None
    ozet["goruldu"] = simdi_iso()
    ozet["goruldu_ts"] = time.time()
    ozet["kaynak"] = str(kaynak)[:80]
    os.makedirs(DURUM_DIZINI, exist_ok=True)
    with open(KULLANIM_KILIDI, "a") as kilit:
        with dosya_kilidi(kilit):
            onceki = json_oku(KULLANIM_DOSYASI)
            onceki = onceki if isinstance(onceki, dict) else {}
            json_yaz(KULLANIM_DOSYASI, ozet)
            oranlar = {ad: (ozet.get(ad) or {}).get("oran") for ad in KULLANIM_PENCERELERI.values()}
            onceki_oranlar = {ad: (onceki.get(ad) if isinstance(onceki.get(ad), dict) else {}).get("oran")
                              for ad in KULLANIM_PENCERELERI.values()}
            # olay kilidin içinde yazılır: olayların sırası dosyadaki son durumla tutarlı kalsın
            if oranlar != onceki_oranlar:
                olay_yaz({"tur": "kullanim", "kaynak": ozet["kaynak"],
                          **{ad: ozet[ad] for ad in KULLANIM_PENCERELERI.values() if ad in ozet}})
    return ozet


def _windows_surec_yasiyor(pid):
    """Windows: os.kill(pid, 0) CTRL_C_EVENT gönderir; bu yüzden süreç tanıtıcısıyla salt okunur denetim yapılır."""
    import ctypes
    from ctypes import wintypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.OpenProcess.restype = wintypes.HANDLE
    k32.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
    k32.GetExitCodeProcess.argtypes = (wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD))
    k32.CloseHandle.argtypes = (wintypes.HANDLE,)
    tutamac = k32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
    if not tutamac:
        return ctypes.get_last_error() == 5  # ERROR_ACCESS_DENIED: süreç var ama erişim yok
    try:
        kod = wintypes.DWORD()
        if not k32.GetExitCodeProcess(tutamac, ctypes.byref(kod)):
            return False
        return kod.value == 259  # STILL_ACTIVE
    finally:
        k32.CloseHandle(tutamac)


def surec_yasiyor(pid):
    if not pid:
        return False
    try:
        pid = int(pid)
    except (TypeError, ValueError):
        return False
    if WINDOWS:
        return _windows_surec_yasiyor(pid)
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def ajan_mesgul(ajan_id):
    """Ajan şu an koşuyor mu? Ölü süreçten kalan 'calisiyor' kaydını meşgul saymaz."""
    d = durum_oku(ajan_id)
    if not d or d.get("durum") not in ("basliyor", "calisiyor"):
        return False
    if surec_yasiyor(d.get("pid")):
        return True
    # tmux penceresi açılırken pid henüz yazılmamış olabilir
    return d.get("durum") == "basliyor" and time.time() - d.get("baslangic_ts", 0) < 30
