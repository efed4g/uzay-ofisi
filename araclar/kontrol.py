"""Commit öncesi tek komut: python araclar/kontrol.py

Sırayla: testler (unittest), ön yüz JS sözdizimi (node --check), korunan alan karması (araclar/gorsel_karma.py).
Sonunda "hepsi yeşil" ya da kırmızı adımların listesi yazılır; çıkış kodu 0 ya da 1.
"""
import glob
import os
import shutil
import subprocess
import sys

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KARMA_BETIGI = os.path.join(KOK, "araclar", "gorsel_karma.py")


def adimlar():
    """(ad, komut) listesi; bu makinede node yoksa JS denetimi atlanır ve bildirilir."""
    liste = [("testler", [sys.executable, "-m", "unittest", "discover", "-s", "testler", "-q"])]
    if shutil.which("node"):
        for yol in sorted(glob.glob(os.path.join(KOK, "on-yuz", "**", "*.js"), recursive=True)):
            liste.append((f"node --check {os.path.basename(yol)}", ["node", "--check", yol]))
    else:
        print("(node yok: JS sözdizimi denetimi atlandı)")
    liste.append(("korunan alan karması", [sys.executable, KARMA_BETIGI]))
    return liste


def main():
    ortam = {**os.environ, "PYTHONUTF8": "1"}
    kirmizi = []
    for ad, komut in adimlar():
        sonuc = subprocess.run(komut, cwd=KOK, env=ortam)
        if sonuc.returncode != 0:
            kirmizi.append(ad)
    if kirmizi:
        print(f"{len(kirmizi)} adım kırmızı: {', '.join(kirmizi)}")
        return 1
    print("hepsi yeşil")
    return 0


if __name__ == "__main__":
    sys.exit(main())
