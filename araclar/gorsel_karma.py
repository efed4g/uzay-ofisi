"""Korunan görsel kodun karması: python araclar/gorsel_karma.py (araclar/kontrol.py de çağırır).

Ön yüzdeki korunan sembollerin (dekor, mobilya, istasyon, yerleşim, çekirdek) kaynak karmasını
araclar/korunan-karmalar.json ile karşılaştırır; fark varsa değişen sembolleri yazar ve 1 döner.
Görseli bilerek değiştirdiysen temeli yenile: python araclar/gorsel_karma.py --temel
"""
import hashlib
import json
import re
import sys
from pathlib import Path

klasor = Path(__file__).resolve().parent
proje = klasor.parent / 'on-yuz'
hedef = klasor / 'korunan-karmalar.json'
kokler = {
    'dekor.js': 'KOMPOZISYON.arastirma baglamKur birlestir',
    'yerlesim.js': 'TEMALAR.arastirma odaOlcu odaBicimi',
    'mobilya.js': 'mobilyaGuncelle',
    'istasyon.js': 'cekirdekKur kureDokusuUret uzayKur dunyaDokusuUret',
    'index.html': 'CEKIRDEK cekirdek cekirdekParla cekirdekGuncelle PARAM HAREKET AZ_HAREKET',
}
metinler = {ad: (proje/ad).read_text(encoding='utf-8') for ad in kokler}
sozluk = re.compile(r'''//[^\r\n]*|/\*[\s\S]*?\*/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`''')
maskeler = {ad: sozluk.sub(lambda bulunan: re.sub(r'[^\r\n]', ' ', bulunan[0]), metin) for ad, metin in metinler.items()}
yerler = {}
baglar = {}
for dosya, maske in maskeler.items():
    for bulunan in re.finditer(r'^(?:export )?(function|class|let|const) (\w+)', maske, re.M):
        yerler[dosya, bulunan[2]] = (bulunan.start(), bulunan[1])
    for bulunan in re.finditer(r"^import\s*\{([^}]+)\}\s*from '\./([\w-]+\.js)'", metinler[dosya], re.M):
        for parca in bulunan[1].split(','):
            adlar = parca.strip().split(' as ')
            baglar[dosya, adlar[-1]] = (bulunan[2], adlar[0])


def uye(dosya, nesne, isim, tur):
    bas = yerler[dosya, nesne][0]
    metin = maskeler[dosya][bas:]
    son = re.search(r'^\};', metin, re.M).start()
    bulunan, = re.finditer(r'^  ' + isim + r'\s*(?=[:(])', metin[:son], re.M)
    yerler[dosya, nesne + '.' + isim] = (bas + bulunan.start(), tur)


uye('dekor.js', 'KOMPOZISYON', 'arastirma', 'yontem')
for ad in ('lomboz', 'tarama', 'teleskop', 'yildiz', 'konsol'):
    uye('dekor.js', 'S', ad, 'alan')
uye('yerlesim.js', 'TEMALAR', 'arastirma', 'alan')


def bitis(dosya, bas, tur):
    yigin = []
    maske = maskeler[dosya]
    for sira in range(bas, len(maske)):
        im = maske[sira]
        if im in '([{':
            yigin.append(im)
        elif im in ')]}':
            if not yigin or yigin.pop() != {')': '(', ']': '[', '}': '{'}[im]:
                raise ValueError((dosya, bas, sira))
            if not yigin and im == '}' and tur in ('function', 'class', 'yontem'):
                return sira + (2 if tur == 'yontem' and maske[sira+1:sira+2] == ',' else 1)
        elif not yigin and im == (',' if tur == 'alan' else ';'):
            return sira + 1
    raise ValueError((dosya, bas))


bekleyen = [(dosya, ad) for dosya, adlar in kokler.items() for ad in adlar.split()]
kayitlar = {}
while bekleyen:
    anahtar = bekleyen.pop()
    if anahtar in kayitlar:
        continue
    dosya, ad = anahtar
    bas, tur = yerler[anahtar]
    son = bitis(dosya, bas, tur)
    metin = metinler[dosya]
    kaynak = metin[bas:son]
    kayitlar[anahtar] = dict(dosya='on-yuz/' + dosya, sembol=ad,
                              satir_araligi=[metin.count('\n', 0, bas)+1, metin.count('\n', 0, son)+1],
                              sha256=hashlib.sha256(kaynak.encode('utf-8')).hexdigest())
    kod = maskeler[dosya][bas:son]
    for nesne, isim in re.findall(r'\b(S|KOMPOZISYON|TEMALAR)\.(\w+)', kod):
        bekleyen.append((dosya, nesne + '.' + isim))
    for isim in re.findall(r'(?<![.\w])\w+|(?<=\.\.\.)\w+', kod):
        if isim in ('S', 'KOMPOZISYON', 'TEMALAR'):
            continue
        bag = baglar.get((dosya, isim), (dosya, isim))
        if dosya == 'index.html' and bag[0] == dosya and isim not in kokler[dosya].split():
            continue
        if bag in yerler:
            bekleyen.append(bag)

sonuc = [kayitlar[anahtar] for anahtar in sorted(kayitlar)]
if '--temel' in sys.argv[1:]:
    with hedef.open('w', encoding='utf-8', newline='\n') as cikti:
        cikti.write(json.dumps(sonuc, ensure_ascii=False, indent=2) + '\n')
elif not hedef.exists():
    print('temel kayıt yok: python araclar/gorsel_karma.py --temel')
    raise SystemExit(1)
else:
    def ozet(liste):
        return {(oge['dosya'], oge['sembol']): oge['sha256'] for oge in liste}

    eski = ozet(json.loads(hedef.read_text(encoding='utf-8')))
    yeni = ozet(sonuc)
    fark = sorted(ad for ad in eski.keys() | yeni.keys() if eski.get(ad) != yeni.get(ad))
    if fark:
        print(fark)
        raise SystemExit(1)
print(len(sonuc), 'sembol')
