"""JSONL günlüğünü tarayıcı bağlantıları arasında sürdürülebilen bir olay akışına çevirir."""
import hashlib
import json
import os


def _satir_basi(dosya, konum):
    """Konumdan önceki son tamamlanmış satırın bitişini döndürür."""
    while konum:
        bas = max(0, konum - 65536)
        dosya.seek(bas)
        ayirac = dosya.read(konum - bas).rfind(b"\n")
        if ayirac >= 0:
            return bas + ayirac + 1
        konum = bas
    return 0


def _olay(satir):
    try:
        veri = json.loads(satir)
    except (ValueError, UnicodeDecodeError):
        return None
    if isinstance(veri, dict):
        tur = veri.get("tur", "olay")
        if isinstance(tur, str) and "\n" not in tur and "\r" not in tur:
            return veri
    return None


def _gecmis(dosya, son, adet):
    bulunan = []
    while son and len(bulunan) < adet:
        bas = _satir_basi(dosya, max(0, son - 65536))
        dosya.seek(bas)
        satirlar = dosya.read(son - bas).split(b"\n")
        for satir in reversed(satirlar[:-1]):
            olay = _olay(satir)
            if olay is not None:
                tur = olay.get("tur", "olay")
                if tur != "token" and not tur.startswith("terminal_"):
                    bulunan.append((son, olay))
                    if len(bulunan) == adet:
                        break
            son -= len(satir) + 1
        son = bas
    return reversed(bulunan)


def _imlec(dosya, kimlik, konum):
    # Aynı adlı günlük kesilip yeniden büyürse yalnız bayt numarası eski kaydı tanıyamaz.
    bas = max(0, konum - 32)
    dosya.seek(bas)
    iz = hashlib.blake2s(dosya.read(konum - bas), digest_size=8).hexdigest()
    return f"{kimlik}:{konum}:{iz}"


class OlayAkisi:
    def __init__(self, yol, son=0, son_id=None):
        self.yol = yol
        self.son = max(0, min(son, 200))
        self.son_id = son_id
        self.basladi = False
        self.konum = 0
        self.imlec = None

    def oku(self):
        """Bir turda (id, olay) üretir. Olay None ise yalnız tarayıcı imleci ilerler."""
        try:
            dosya = open(self.yol, "rb")
        except FileNotFoundError:
            if not self.basladi:
                self.basladi = True
                yield "bos", None
            return
        with dosya:
            bilgi = os.fstat(dosya.fileno())
            kimlik = f"{bilgi.st_dev:x}.{bilgi.st_ino:x}"
            boyut = bilgi.st_size
            if not self.basladi:
                self.basladi = True
                devam = self.son_id == "bos"
                if self.son_id and len(self.son_id) < 120:
                    alan = self.son_id.split(":")
                    if len(alan) == 3 and alan[0] == kimlik and alan[1].isascii() and alan[1].isdigit():
                        konum = int(alan[1])
                        if konum <= boyut and _imlec(dosya, kimlik, konum) == self.son_id:
                            self.konum = konum
                            devam = True
                if not devam:
                    self.konum = _satir_basi(dosya, boyut)
                    for konum, olay in _gecmis(dosya, self.konum, self.son):
                        yield _imlec(dosya, kimlik, konum), olay
                    self.imlec = _imlec(dosya, kimlik, self.konum)
                    yield self.imlec, None
                    return
            elif self.imlec and (self.konum > boyut or
                                 _imlec(dosya, kimlik, self.konum) != self.imlec):
                self.konum = 0
                self.imlec = None

            dosya.seek(self.konum)
            while self.konum < boyut:
                satir = dosya.readline(boyut - self.konum)
                if not satir.endswith(b"\n"):
                    break
                self.konum += len(satir)
                self.imlec = _imlec(dosya, kimlik, self.konum)
                yield self.imlec, _olay(satir)
            if self.imlec is None:
                self.imlec = _imlec(dosya, kimlik, self.konum)
                yield self.imlec, None
