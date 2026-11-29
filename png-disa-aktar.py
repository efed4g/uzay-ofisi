#!/usr/bin/env python3
"""logo/ klasorundeki SVG dosyalarindan PNG ve favicon.ico uretir.

SVG'ler Microsoft Edge'in basliksiz (headless) moduyla cizilir; kucuk boylar
1024 px cizimden yuksek kaliteli kucultmeyle elde edilir.
Kullanim: py -3 png-disa-aktar.py
Gereken: Microsoft Edge ve Pillow.
"""
import os
import pathlib
import re
import subprocess
import tempfile

from PIL import Image

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
KOK = pathlib.Path(__file__).resolve().parent
LOGO = KOK / "logo"
CIKTI = LOGO / "png"


def ciz(svg: pathlib.Path, png: pathlib.Path) -> Image.Image:
    """SVG'yi kendi width/height olculerinde, saydam zeminle PNG'ye cizer."""
    metin = svg.read_text(encoding="utf-8")
    w = int(float(re.search(r'width="([\d.]+)"', metin).group(1)))
    h = int(float(re.search(r'height="([\d.]+)"', metin).group(1)))
    with tempfile.TemporaryDirectory() as profil:
        subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                        "--force-device-scale-factor=1", f"--user-data-dir={profil}",
                        f"--screenshot={png}", f"--window-size={w},{h}",
                        "--default-background-color=00000000", svg.as_uri()],
                       check=True, capture_output=True, timeout=120)
    return Image.open(png).convert("RGBA")


def main() -> None:
    CIKTI.mkdir(exist_ok=True)
    for ad in ["uzay-kedisi-renkli", "uzay-kedisi-acik-zemin", "uzay-kedisi-tek-renk-beyaz",
               "uzay-kedisi-tek-renk-lacivert"]:
        ciz(LOGO / f"{ad}.svg", CIKTI / f"{ad}-1024.png")
    ikon = ciz(LOGO / "uzay-kedisi-uygulama-ikonu.svg", CIKTI / "uzay-kedisi-uygulama-ikonu-1024.png")
    for b in (512, 192, 180):
        ikon.resize((b, b), Image.LANCZOS).save(CIKTI / f"uzay-kedisi-uygulama-ikonu-{b}.png")
    kucuk = ciz(LOGO / "uzay-kedisi-kucuk-boy-ikon.svg", CIKTI / "uzay-kedisi-kucuk-boy-ikon-1024.png")
    for b in (48, 32, 16):
        kucuk.resize((b, b), Image.LANCZOS).save(CIKTI / f"uzay-kedisi-kucuk-boy-ikon-{b}.png")
    kucuk.save(LOGO / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    ciz(LOGO / "yapim-cizimi.svg", LOGO / "yapim-cizimi.png")
    print("PNG dosyalari:", ", ".join(sorted(os.listdir(CIKTI))))


if __name__ == "__main__":
    main()
