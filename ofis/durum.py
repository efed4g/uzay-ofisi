"""Çalışan ofisin ajanlarını, terminal oturumlarını ve bekleyen işleri listeler."""
import argparse
from collections import Counter
from http.client import HTTPConnection, HTTPException
import json
from pathlib import Path
import sys

from . import ortak


def listeyi_al(port, alan):
    baglanti = HTTPConnection("127.0.0.1", port, timeout=3)
    try:
        baglanti.request("GET", "/api/" + alan)
        yanit = baglanti.getresponse()
        if yanit.status != 200:
            raise ValueError(f"{alan} okunamadı (HTTP {yanit.status})")
        veri = json.load(yanit)
        if not isinstance(veri, dict) or not isinstance(veri.get(alan), list):
            raise ValueError(f"beklenen ofis yanıtı alınamadı ({alan})")
        return veri[alan]
    finally:
        baglanti.close()


def ozetle(ajanlar, terminaller, sira):
    calisan = Counter(t["ajan"] for t in terminaller if t.get("durum") == "calisiyor")
    bekleyen = Counter(k["ajan"] for k in sira if k.get("durum") == "bekliyor")
    sonuc = []
    for ajan in ajanlar:
        kimlik = ajan["id"]
        durum = ajan["durum"]
        if durum == "bitti" and (ajan.get("son_kosu") or {}).get("durum") == "hata":
            durum = "hata"
        sonuc.append({"id": kimlik, "ad": ajan.get("ad") or kimlik, "durum": durum,
                      "motor": ajan.get("motor") or "claude", "model": ajan.get("etkin_model") or ajan.get("model"),
                      "calisan_terminal": calisan[kimlik], "bekleyen_is": bekleyen[kimlik]})
    return sonuc


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="Özeti JSON olarak yaz.")
    args = parser.parse_args(argv)
    try:
        port = int((Path(ortak.KOK) / "port").read_text(encoding="ascii").strip())
        if not 1 <= port <= 65535:
            raise ValueError("geçersiz port numarası")
        ajanlar = ozetle(listeyi_al(port, "ajanlar"), listeyi_al(port, "terminaller"), listeyi_al(port, "sira"))
    except (OSError, HTTPException, ValueError, KeyError, TypeError) as hata:
        print(f"Ofis durumu okunamadı. Sunucuyu 'python sunucu.py' ile kontrol et. ({hata})", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps({"port": port, "ajanlar": ajanlar}, ensure_ascii=False, indent=2))
        return 0
    satirlar = [("Ajan", "Ofis koşusu", "Motor / model", "Aktif terminal", "Bekleyen iş")]
    durum_adlari = {"uyuyor": "Boşta", "calisiyor": "Çalışıyor", "bitti": "Bitti", "hata": "Hata"}
    for a in ajanlar:
        satirlar.append((a["ad"], durum_adlari.get(a["durum"], a["durum"]), f"{a['motor']} / {a['model'] or '—'}",
                         str(a["calisan_terminal"]), str(a["bekleyen_is"])))
    genislik = [max(map(len, sutun)) for sutun in zip(*satirlar)]
    for satir in satirlar:
        print("  ".join(v.ljust(w) for v, w in zip(satir, genislik)).rstrip())
    return 0


if __name__ == "__main__":
    sys.exit(main())
