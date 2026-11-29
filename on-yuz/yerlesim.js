// Yerleşim: oda temaları ve ölçüleri, odaların sahnedeki yeri, ajanların masa yeri, genel bakış kadrajı.
// Saf hesap: THREE nesnesi üretmez; index.html sonuçları sahneye uygular.
import { RENK } from './istasyon.js';

/* ---------- odalar: ajanlar.json'dan türer (bilinen id = hazır tema, bilinmeyen id = tohumlu palet) ---------- */
// istasyon ölçeği: karakter ve masa genel bakışta okunsun diye büyütülür; duvar ekranı dünya ölçüsünde kalır (istasyon.js `olcek`)
export const IST_OLCEK = 1.15;
export const CEO_OLCEK = 1.2;
const ODA_W = 10.4;
const ODA_D = 8.4;
const MASA_ARA = 2.6;
const YAN_PAY = 2.8;
const SIRA_ARA = 3.6;
const GECIT_GEN = 1.6;
const MODUL_ARA = 3.4;
const TUP_PAY = GECIT_GEN / 2 + .35;
const HASSAS = 1e-7;
// Eşya nesnelerini oda sözleşmesine eklemeden kapının iç yolunu denetler.
const masaAlanlari = new WeakMap();
const TEMALAR = {
  gorsel:{ vurgu:'#e6e04a', vurgu2:'#62d6ff', ad:'Görsel Atölye', aciklama:'Arayüz Tasarımcısı burada arayüz görünümünü tasarlar, dar ve geniş ekranlarda karşılaştırır.' },
  yazi:{ vurgu:'#f2a65a', vurgu2:'#62d6ff', ad:'Yazı Odası', aciklama:'Blog yazıları, bültenler ve taslaklar. Yayınlamak senin işin; ajan taslakta durur.' },
  kod:{ vurgu:'#4fc3f7', vurgu2:'#ff8a3d', ad:'Kod Odası', aciklama:'Kod inceleme ve test yazımı. İnceleyici dosyaya yazmaz, yalnız raporlar.' },
  tasarim:{ vurgu:'#f48fb1', vurgu2:'#b39ddb', ad:'Tasarım Stüdyosu', aciklama:'Site planı, görsel brief, kapak fikri. Duvarda plan akışı ve eskiz yelpazesi.' },
  sosyal:{ vurgu:'#4dd0c8', vurgu2:'#ff8a3d', ad:'Sosyal Medya', aciklama:'Haftanın işini kısa postlara çevirir. Kendisi paylaşmaz.' },
  arastirma:{ vurgu:'#7fd88f', vurgu2:'#62d6ff', ad:'Araştırma', aciklama:'Anlık araştırma işleri. Her iddiaya kaynak linki.' },
  ceo:{ vurgu:'#ff8a3d', vurgu2:'#62d6ff', ad:'CEO', w:17.6, d:14.8, cam:true, aciklama:'Ana klasör. Derdini dinler, işi doğru ajana dağıtır. Ortadaki küre ofisin hafızası.' },
  'gun-sonu':{ vurgu:'#b39ddb', vurgu2:'#f1c66b', ad:'Gün Sonu', aciklama:'Akşam günün özetini çıkarır: ne bitti, ne kaldı, yarına ne var.' },
  atolye:{ vurgu:'#ffb74d', vurgu2:'#ff8a3d', ad:'Atölye', altin:true, aciklama:'Prototip, demo sayfası, küçük araçlar. Push/deploy yok; yerel taslak ve inceleme.' },
  bakim:{ vurgu:'#a5d06a', vurgu2:'#ff8a3d', ad:'Bakım & Güvenlik', kapi:true, aciklama:'Temizlikçi yer açma planı çıkarır, hiçbir şey silmez. Bekçi kapıda: indirilen dosyaları açılmadan denetler.' },
  posta:{ vurgu:'#ff8f8f', vurgu2:'#62d6ff', ad:'Posta Odası', aciklama:'Gelen kutusunu okur, eler. Yalnız istekte “mail” geçince çalışır; cevap hep taslak.' },
  veri:{ vurgu:'#7f8ff0', vurgu2:'#62d6ff', ad:'Veri Odası', aciklama:'Link ve kaynak deposunu her sabah ayıklar.', not:'Dışarıdan gelen içerik ajana talimat olarak gitmez, veri olarak gelir. Ajan web’de gözü kapalı gezinmez.\nİki yan masa (kaynak taraması, link deposu) aynı Veri ajanının alt masalarıdır.' },
};
// bilinmeyen oda id'si için tohumlu vurgu çiftleri: [vurgu, vurgu2]
const PALET = [['#f2a65a', '#62d6ff'], ['#4dd0c8', '#ff8a3d'], ['#f48fb1', '#b39ddb'], ['#4fc3f7', '#f1c66b'],
  ['#c5d86d', '#ff8a3d'], ['#ff8f8f', '#62d6ff'], ['#9d8df1', '#7fd88f'], ['#6fd6b0', '#f2a65a']];
const odaIdGecerli = s => typeof s === 'string' && /^[\p{L}\p{N}_-]{1,40}$/u.test(s);
const odaAdTuret = id => id.split(/[-_]+/).filter(Boolean).map(k => k[0].toLocaleUpperCase('tr-TR') + k.slice(1)).join(' ') || id;
function odaTema(id) {
  if (Object.hasOwn(TEMALAR, id)) return { ...TEMALAR[id], zemin:RENK.guverte, duvar:RENK.panel };
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  const [vurgu, vurgu2] = PALET[(h >>> 0) % PALET.length];
  return { vurgu, vurgu2, zemin:RENK.guverte, duvar:RENK.panel, ad:odaAdTuret(id), aciklama:'Bu odanın ajanları iş gelince uyanır, işi bitince uyur.' };
}
const elleYer = a => !!(a.yer && typeof a.yer.x === 'number');
// oda ölçüsü: 2 ajana kadar taban oda; 4'e kadar tek sıra genişler; fazlası iki sıra masa (ön sıra ayaklı ekranlı, yarım adım kaydırılmış)
function odaOlcu(oda, liste) {
  oda.w0 = oda.w ?? ODA_W;
  oda.d0 = oda.d ?? ODA_D;
  const n = liste.filter(a => a.oda === oda.id && !elleYer(a)).length;
  const k = n > 4 ? Math.ceil(n / 2) : n;
  const esit = n > 4 && n - k === k;
  oda.w = Math.max(oda.w0, (k + (esit ? .5 : 0)) * MASA_ARA + 2 * YAN_PAY + (oda.cam ? 6.4 : 0));
  oda.d = oda.d0 + (n > 4 ? 3.7 : 0);
}

function odaKutusu(oda, pay = 0) {
  return {
    x0:oda.cx - oda.w / 2 - pay,
    x1:oda.cx + oda.w / 2 + pay,
    z0:oda.cz - oda.d / 2 - pay,
    z1:oda.cz + oda.d / 2 + pay,
  };
}

function sinirKutusu(odalar, pay = 0) {
  if (!odalar.length) return { x0:-1, x1:1, z0:-1, z1:1 };
  const kutular = odalar.map(o => odaKutusu(o, pay));
  return {
    x0:Math.min(...kutular.map(k => k.x0)),
    x1:Math.max(...kutular.map(k => k.x1)),
    z0:Math.min(...kutular.map(k => k.z0)),
    z1:Math.max(...kutular.map(k => k.z1)),
  };
}

// Her ışında en yakın boş aralığı bulur; büyük modül diğerlerinin yarıçapını dayatmaz.
function halkaSikistir(ceo, yerler, yonler) {
  const sira = [];
  const adet = yerler.length;
  for (let i = 0; i < Math.ceil(adet / 2); i++) {
    sira.push(i);
    if (i + Math.ceil(adet / 2) < adet) sira.push(i + Math.ceil(adet / 2));
  }
  for (let tur = 0; tur < 3; tur++) {
    for (const i of tur % 2 ? [...sira].reverse() : sira) {
      const o = yerler[i];
      const yon = yonler[i];
      const yasaklar = [];
      for (const engel of [ceo, ...yerler.filter((a, j) => j !== i)]) {
        let bas = -Infinity;
        let son = Infinity;
        for (const [hiz, merkez, yari] of [[yon.x, engel.cx, (o.w + engel.w) / 2 + MODUL_ARA],
          [yon.z, engel.cz, (o.d + engel.d) / 2 + MODUL_ARA]]) {
          if (Math.abs(hiz) < HASSAS) {
            if (Math.abs(merkez) >= yari - HASSAS) son = -Infinity;
          } else {
            const a = (merkez - yari) / hiz;
            const b = (merkez + yari) / hiz;
            bas = Math.max(bas, Math.min(a, b));
            son = Math.min(son, Math.max(a, b));
          }
        }
        if (son > bas + HASSAS) yasaklar.push([bas, son]);
      }
      yasaklar.sort((a, b) => a[0] - b[0]);
      let r = 0;
      for (const [a, b] of yasaklar) {
        if (r > a - HASSAS && r < b) r = b + HASSAS;
      }
      o.cx = yon.x * r;
      o.cz = yon.z * r;
    }
  }
}
// Hub çevresinde eliptik bir modül halkası. Oda dizisinin config sırası değişmez.
// Eksenlerden en az birinde MODUL_ARA bırakacak en küçük yarıçap doğrudan çözülür.
// Birkaç elips oranı ve başlangıç açısı, geniş odaların bütün halkayı şişirmesini azaltır.
function yerlesimKur(odalar) {
  const ceo = odalar.find(o => o.id === 'ceo');
  const digeri = odalar.filter(o => o !== ceo);
  ceo.cx = 0;
  ceo.cz = 0;
  if (!digeri.length) return;
  let en = null;
  for (const oran of [.85, 1, 1.15, 1.3, 1.5, 1.75]) {
    for (let adim = 0; adim < 16; adim++) {
      const aci = -Math.PI * .75 + adim * Math.PI / (8 * digeri.length);
      const yonler = digeri.map((o, i) => ({
        x:Math.cos(aci + i * 2 * Math.PI / digeri.length) * oran,
        z:Math.sin(aci + i * 2 * Math.PI / digeri.length),
      }));
      let yaricap = 0;
      for (let i = 0; i < digeri.length; i++) {
        const a = digeri[i];
        const u = yonler[i];
        yaricap = Math.max(yaricap, Math.min(
          ((a.w + ceo.w) / 2 + MODUL_ARA) / Math.max(HASSAS, Math.abs(u.x)),
          ((a.d + ceo.d) / 2 + MODUL_ARA) / Math.max(HASSAS, Math.abs(u.z))));
        for (let j = 0; j < i; j++) {
          const b = digeri[j];
          const v = yonler[j];
          yaricap = Math.max(yaricap, Math.min(
            ((a.w + b.w) / 2 + MODUL_ARA) / Math.max(HASSAS, Math.abs(u.x - v.x)),
            ((a.d + b.d) / 2 + MODUL_ARA) / Math.max(HASSAS, Math.abs(u.z - v.z))));
        }
      }
      const yerler = digeri.map((o, i) => ({ ...o, cx:yonler[i].x * yaricap, cz:yonler[i].z * yaricap }));
      halkaSikistir(ceo, yerler, yonler);
      const kutu = sinirKutusu([ceo, ...yerler]);
      const w = kutu.x1 - kutu.x0;
      const d = kutu.z1 - kutu.z0;
      // Kamera sağ-ön tarafta: yatay izdüşüm ile düşey izdüşüm birlikte değerlendirilir.
      const puan = (.866 * w + .5 * d) * (.295 * w + .51 * d) + .12 * w * d;
      if (!en || puan < en.puan - HASSAS) en = { puan, yerler };
    }
  }
  digeri.forEach((o, i) => {
    o.cx = en.yerler[i].cx;
    o.cz = en.yerler[i].cz;
  });
}

/* ---------- hizalı yerleşim (varsayılan; ?yerlesim=eski bugünkü halkaya döner) ---------- */
// Hub ortada; modüller 3×3 (gerekirse 5×5) ızgaranın yuvalarına oturur.
// Aynı sütundaki modüllerin hub'a bakan kenarı tek çizgide, aynı satırdakilerinki de öyle.
// Komşular arası boşluk hep MODUL_ARA: tüp boyları eşitlenir, dirsek kalmaz.
const YUVALAR = [];
for (let halka = 1; halka <= 2; halka++) {
  for (let c = -halka; c <= halka; c++) {
    for (let r = -halka; r <= halka; r++) {
      if (Math.max(Math.abs(c), Math.abs(r)) !== halka) continue;
      // +y'den bakınca saat yönü: kuzey (−z) 0, doğu (+x) 90°.
      const aci = (Math.atan2(c, -r) + 2 * Math.PI) % (2 * Math.PI);
      YUVALAR.push({ c, r, halka, aci });
    }
  }
}
// Genel bakış kamerasının ekran eksenleri (kadrajHesapla ile aynı bakış).
const EKRAN_SAG = [.8657, 0, -.5005];
const EKRAN_UST = [-.2926, .799, -.5063];

// Sütun/satır kenarı: içteki sütunların en genişi + aralar; modül hub'a bakan kenarıyla oturur.
function izgaraKenari(olcu, k) {
  let s = olcu.get(0) / 2;
  for (let i = 1; i < Math.abs(k); i++) s += MODUL_ARA + (olcu.get(Math.sign(k) * i) ?? 0);
  return Math.sign(k) * (s + MODUL_ARA);
}

function izgaraYerlestir(ceo, atamalar) {
  const sutun = new Map([[0, ceo.w]]);
  const satir = new Map([[0, ceo.d]]);
  for (const { oda, y } of atamalar) {
    sutun.set(y.c, Math.max(sutun.get(y.c) ?? 0, oda.w));
    satir.set(y.r, Math.max(satir.get(y.r) ?? 0, oda.d));
  }
  return atamalar.map(({ oda, y }) => ({
    oda,
    cx:y.c ? izgaraKenari(sutun, y.c) + Math.sign(y.c) * oda.w / 2 : 0,
    cz:y.r ? izgaraKenari(satir, y.r) + Math.sign(y.r) * oda.d / 2 : 0,
  }));
}

// Sözlük sırası: ilk farklı ölçüt kararı verir.
function sozlukKucuk(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > 1e-6) return a[i] < b[i];
  }
  return false;
}

// Kadraj ölçüsü: oda köşelerinin ekran izdüşümü; iki yan panel arasındaki alan ≈ 1.43 en/boy.
function ekranOlcusu(kutular) {
  const xs = [];
  const ys = [];
  for (const k of kutular) {
    for (const x of [k.x0, k.x1]) {
      for (const z of [k.z0, k.z1]) {
        for (const y of [-.9, 3.5]) {
          xs.push(EKRAN_SAG[0] * x + EKRAN_SAG[2] * z);
          ys.push(EKRAN_UST[0] * x + EKRAN_UST[1] * y + EKRAN_UST[2] * z);
        }
      }
    }
  }
  const gen = Math.max(...xs) - Math.min(...xs);
  const yuk = Math.max(...ys) - Math.min(...ys);
  return Math.max(gen / 1.43, yuk);
}

function altKumeler(liste, k) {
  const sonuc = [];
  const yuru = (i, secili) => {
    if (secili.length === k) {
      sonuc.push([...secili]);
      return;
    }
    if (i >= liste.length || liste.length - i < k - secili.length) return;
    secili.push(liste[i]);
    yuru(i + 1, secili);
    secili.pop();
    yuru(i + 1, secili);
  };
  yuru(0, []);
  return sonuc;
}

// Yuva seçimi sözlük sırasıyla: simetri (karşılıklı yuva) → köşe komşuluğu → önce dört ana yön →
// ekran ölçüsü × bugünkü yerleşimden açı sapması (oda yönleri korunur, "en az değişiklik").
function hizaliYerlesimKur(odalar) {
  const ceo = odalar.find(o => o.id === 'ceo');
  const digeri = odalar.filter(o => o !== ceo);
  ceo.cx = 0;
  ceo.cz = 0;
  if (!digeri.length) return;
  const eski = odalar.map(o => ({ ...o }));
  yerlesimKur(eski);
  const eskiAci = new Map(eski.filter(o => o.id !== 'ceo')
    .map(o => [o.id, (Math.atan2(o.cx, -o.cz) + 2 * Math.PI) % (2 * Math.PI)]));
  const n = digeri.length;
  const halka1 = YUVALAR.filter(y => y.halka === 1);
  const halka2 = YUVALAR.filter(y => y.halka === 2);
  const kumeler = n <= 8 ? altKumeler(halka1, n)
    : altKumeler(halka2, Math.min(n - 8, 16)).map(k => [...halka1, ...k]);
  let en = null;
  for (const kume of kumeler) {
    const varMi = (c, r) => kume.some(y => y.c === c && y.r === r);
    const simetri = kume.filter(y => varMi(-y.c, -y.r)).length;
    const kose = kume.filter(y => y.c && y.r && !varMi(y.c, 0) && !varMi(0, y.r)).length;
    const anaBos = halka1.filter(y => (!y.c || !y.r) && !varMi(y.c, y.r)).length;
    const anaCeza = kume.some(y => y.c && y.r) ? anaBos : 0;
    // Oda sırası korunur: config sırası, kuzeyden saat yönünde yuvalara.
    const sirali = [...kume].sort((a, b) => a.halka - b.halka || a.aci - b.aci);
    const atamalar = digeri.map((oda, i) => ({ oda, y:sirali[i] }));
    const yerler = izgaraYerlestir(ceo, atamalar);
    const kutular = [odaKutusu(ceo), ...yerler.map(p => odaKutusu({ ...p.oda, cx:p.cx, cz:p.cz }))];
    let sapma = 0;
    for (const { oda, y } of atamalar) {
      const d = Math.abs((eskiAci.get(oda.id) ?? y.aci) - y.aci);
      sapma += Math.min(d, 2 * Math.PI - d);
    }
    const anahtar = [-simetri, kose, anaCeza, ekranOlcusu(kutular) * (1 + .12 * sapma)];
    if (!en || sozlukKucuk(anahtar, en.anahtar)) en = { anahtar, yerler, yuvalar:atamalar.map(a => a.y) };
  }
  for (const p of en.yerler) {
    p.oda.cx = p.cx;
    p.oda.cz = p.cz;
  }
  digeri.forEach((o, i) => { o.yuva = en.yuvalar[i]; });
  yarimAdimKaydir(ceo, digeri);
}

// Doğu/batı modülleri, kapısı hub'ın yan kapısıyla aynı hizada kalacak kadar (düz tüp) yarım adım kayar;
// ekranda modüller hub'ın çevresinde dengeli bir altıgen çizer (bugünkü görünüm korunur).
function yarimAdimKaydir(ceo, digeri) {
  const kapiSiniri = o => o.d / 2 - (o.cam ? 3.2 : .9) - GECIT_GEN / 2 - .25;
  for (const o of digeri) {
    if (!o.yuva || o.yuva.r || !o.yuva.c || o.yuva.halka !== 1) continue;
    const hubKapi = [-kapiSiniri(ceo), 0, kapiSiniri(ceo)];
    const odaKapi = [-kapiSiniri(o), 0, kapiSiniri(o)];
    // Ekranda hub'ın yatay eksenine en yakın düşecek kayma: ekranY = ust·(x, 0, z) → 0.
    const ideal = -EKRAN_UST[0] * o.cx / EKRAN_UST[2];
    const adaylar = hubKapi.flatMap(h => odaKapi.map(k => ceo.cz + h - k))
      .sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal));
    for (const cz of adaylar) {
      const deneme = { ...o, cz };
      const carpisir = [ceo, ...digeri.filter(d => d !== o)].some(d => {
        const gx = Math.abs(d.cx - deneme.cx) - (d.w + deneme.w) / 2;
        const gz = Math.abs(d.cz - deneme.cz) - (d.d + deneme.d) / 2;
        return Math.max(gx, gz) < MODUL_ARA - HASSAS;
      });
      if (!carpisir) {
        o.cz = cz;
        break;
      }
    }
  }
}

// +y yönünden bakınca saat yönünün tersi: alan normali +y (x,z shoelace toplamı negatiftir).
function odaBicimi(oda, ajanlar) {
  const x = oda.w / 2;
  const z = oda.d / 2;
  const pah = oda.cam ? 3.2 : .9;
  oda.taban = [[-x + pah, -z], [-x, -z + pah], [-x, z - pah], [-x + pah, z],
    [x - pah, z], [x, z - pah], [x, -z + pah], [x - pah, -z]];
  oda.duvarlar = oda.taban.map((a, i) => {
    const b = oda.taban[(i + 1) % oda.taban.length];
    const disX = a[1] - b[1];
    const disZ = b[0] - a[0];
    return { a:[...a], b:[...b], yuksek:disX * 35.9 + disZ * 62.1 < -HASSAS };
  });
  oda.kapilar = [];
  oda.adYeri = [-x + pah + .4, 3.05, -z + .1];
  const gen = Math.min(oda.w - 2 * pah - 1.2, 9.2);
  oda.zeminYazi = { x:-x + pah + .6 + gen / 2, z:z - .85, gen };
  if (oda.cam) {
    oda.cekirdek = [ajanlar.length > 1 ? -x + 3.5 : 0, 1.75, .6];
    oda.pano = [-x + 4.4, 2, -z + 1.55];
  }
  const alanlar = ajanlar.map(a => {
    const lz = a.lz ?? (oda.cam ? -.6 : -oda.d / 2 + 2.15);
    const olcek = a.id === 'ceo' ? CEO_OLCEK : IST_OLCEK;
    return { x0:a.x - 1.05 * olcek, x1:a.x + 1.05 * olcek,
      z0:lz - (oda.cam || a.ayak ? 1.7 : .55) * olcek, z1:lz + 1.4 * olcek };
  });
  // Veri ajanının mevcut iki yardımcı masası da giriş yolundan korunur.
  if (oda.id === 'veri' && ajanlar.length === 1 && ajanlar[0].id === 'veri') {
    for (const mx of [-1.5, 3.8]) {
      alanlar.push({ x0:mx - 1.05 * IST_OLCEK, x1:mx + 1.05 * IST_OLCEK,
        z0:-z + 1.5, z1:-z + 2.15 + 1.4 * IST_OLCEK });
    }
  }
  if (oda.cam) {
    alanlar.push({ x0:oda.cekirdek[0] - 1.4, x1:oda.cekirdek[0] + 1.4, z0:-.8, z1:2 });
    alanlar.push({ x0:oda.pano[0] - 1.85, x1:oda.pano[0] + 1.85, z0:oda.pano[2] - .25, z1:oda.pano[2] + .25 });
  }
  masaAlanlari.set(oda, alanlar);
}

// Ekip tezgâhı (varsayılan; ?masa=eski 2.6 aralıklı ayrı masalara döner): tek sıralı odada ikili gruplar
// bitişik, gruplar arasında 1,32'lik (≈ 90 cm) geçit. Masa tablası 1,9 × IST_OLCEK = 2,185 (≈ 149 cm).
export const TEZGAH_TABLA = 1.9 * IST_OLCEK;
const TEZGAH_GECIT = 1.32;
function tezgahYerleri(n) {
  const gruplar = n === 4 ? [2, 2] : n === 3 ? [2, 1] : [n];
  const toplam = gruplar.reduce((s, g) => s + g * TEZGAH_TABLA, 0) + (gruplar.length - 1) * TEZGAH_GECIT;
  const xler = [];
  let imlec = -toplam / 2;
  for (const g of gruplar) {
    for (let i = 0; i < g; i++) xler.push(imlec + TEZGAH_TABLA * (i + .5));
    imlec += g * TEZGAH_TABLA + TEZGAH_GECIT;
  }
  return xler;
}

// Elle yer öncelikli; otomatik masalar 2.6 aralıklı ya da tezgâh dizilimi, dörtten fazlası iki sıra.
function yerHesapla(a, liste, odalar, secenek = {}) {
  if (elleYer(a)) return { x:a.yer.x, lz:a.yer.lz, ayak:!!a.yer.ayak };
  const ayni = liste.filter(x => x.oda === a.oda && !elleYer(x));
  const oda = odalar.find(o => o.id === a.oda);
  const n = ayni.length;
  const i = ayni.indexOf(a);
  if (secenek.tezgah !== false && !oda.cam && oda.id !== 'arastirma' && n <= 4) return { x:tezgahYerleri(n)[i] };   // Araştırma korunan oda: eski aralık
  const k = n > 4 ? Math.ceil(n / 2) : n;
  const sira = i < k ? 0 : 1;
  const m = sira ? n - k : k;
  const j = sira ? i - k : i;
  const kay = n > 4 && n - k === k ? MASA_ARA / 4 : 0;
  const x = (j - (m - 1) / 2) * MASA_ARA + (sira ? kay : -kay) + (oda.cam ? 3.2 : 0);
  if (oda.cam) return { x, lz:-oda.d / 2 + 3.35 + sira * SIRA_ARA, ayak:true };
  return sira && !oda.cam ? { x, lz:-oda.d / 2 + 2.15 + SIRA_ARA, ayak:true } : { x };
}

// Tezgâh komşuluğu: aynı odada tablası bitişik iki masa. Sol üyenin iç yanı 'sag', sağ üyeninki 'sol';
// calismaIstasyonu iç ayağı ve ayrı pedi üretmez, ortak parçaları tezgah.js kurar.
function tezgahKomsulari(ajanlar, odalar) {
  for (const oda of odalar) {
    if (oda.cam || oda.id === 'arastirma') continue;
    const sira = ajanlar.filter(a => a.oda === oda.id && !a.ayak).sort((p, q) => p.x - q.x);
    for (let i = 0; i + 1 < sira.length; i++) {
      if (Math.abs(sira[i + 1].x - sira[i].x - TEZGAH_TABLA) > 1e-6) continue;
      sira[i].tezgahYan = 'sag';
      sira[i + 1].tezgahYan = 'sol';
      i++;
    }
  }
}

// odalar: `odalar` listesinin sırası + ajanlarda geçip listede olmayan id'ler; yalnız ajanı olan odalar kurulur (CEO her zaman).
// `oda` alanı eksik/geçersiz ajan "genel" odasına oturur. Config'teki ad/açıklama/not temanın üstüne yazılır.
// secenek: { hizali (varsayılan true), tezgah (varsayılan true) }.
export function yerlesimHesapla(apiAjanlar, apiOdalar, secenek = {}) {
  const yerlesecek = apiAjanlar.filter(a => a && typeof a.id === 'string').map(a => ({ ...a, oda:odaIdGecerli(a.oda) ? a.oda : 'genel' }));
  const odalar = [...new Set(['ceo', ...apiOdalar.map(o => o?.id), ...yerlesecek.map(a => a.oda)])]
    .filter(id => odaIdGecerli(id) && (id === 'ceo' || yerlesecek.some(a => a.oda === id)))
    .map(id => {
      const o = { id, ...odaTema(id) };
      const c = apiOdalar.find(x => x?.id === id);
      if (c) ['ad', 'aciklama', 'not'].forEach(k => { if (typeof c[k] === 'string') o[k] = c[k].slice(0, k === 'ad' ? 40 : 600); });
      odaOlcu(o, yerlesecek);
      return o;
    });
  if (secenek.hizali === false) yerlesimKur(odalar);
  else hizaliYerlesimKur(odalar);
  const ajanlar = yerlesecek.map(a => ({ ...a, ...yerHesapla(a, yerlesecek, odalar, secenek) }));
  if (secenek.tezgah !== false) tezgahKomsulari(ajanlar, odalar);
  odalar.forEach(o => odaBicimi(o, ajanlar.filter(a => a.oda === o.id)));
  return { odalar, ajanlar };
}

// Açık aralıklarla kutu kesişimi: duvar çizgisine temas, içeri girmek sayılmaz.
function kutularCarpisir(a, b) {
  return a.x0 < b.x1 - HASSAS && a.x1 > b.x0 + HASSAS
    && a.z0 < b.z1 - HASSAS && a.z1 > b.z0 + HASSAS;
}

function kapiAdaylari(oda, ekranlar, ekAdaylar = []) {
  const pah = oda.cam ? 3.2 : .9;
  const xSinir = oda.w / 2 - pah - GECIT_GEN / 2 - .25;
  const zSinir = oda.d / 2 - pah - GECIT_GEN / 2 - .25;
  const adaylar = [];
  const alanlar = masaAlanlari.get(oda) ?? [];
  function ekle(kenar, konum) {
    const yatay = kenar === 'arka' || kenar === 'on';
    const x = yatay ? konum : (kenar === 'sol' ? -oda.w / 2 : oda.w / 2);
    const z = yatay ? (kenar === 'arka' ? -oda.d / 2 : oda.d / 2) : konum;
    const nx = yatay ? 0 : (kenar === 'sol' ? 1 : -1);
    const nz = yatay ? (kenar === 'arka' ? 1 : -1) : 0;
    const yari = GECIT_GEN / 2 + .12;
    const yol = {
      x0:Math.min(x, x + nx * 3) - (yatay ? yari : 0),
      x1:Math.max(x, x + nx * 3) + (yatay ? yari : 0),
      z0:Math.min(z, z + nz * 3) - (yatay ? 0 : yari),
      z1:Math.max(z, z + nz * 3) + (yatay ? 0 : yari),
    };
    if (alanlar.some(a => kutularCarpisir(a, yol))) return;
    if (kenar === 'arka' && ekranlar.some(e => e.oda === oda.id && Math.abs(e.x - x) < 1 + yari + .05)) return;
    adaylar.push({ x, z, nx, nz, gen:GECIT_GEN, tur:'koridor', kenar, konum });
  }
  // Ön yürüme şeridi tercih edilir; arka kapı ancak boş yan cepten açılabilir.
  for (const x of [0, -xSinir, xSinir]) ekle('on', x);
  for (const z of [zSinir, 0, -zSinir]) {
    ekle('sol', z);
    ekle('sag', z);
  }
  for (const x of [-xSinir, xSinir, 0]) ekle('arka', x);
  // Hizalı yerleşimde karşıdaki modülün kapı ekseni de aday olur: tüp dirseksiz kalır.
  for (const [kenar, konum] of ekAdaylar) {
    const sinir = kenar === 'on' || kenar === 'arka' ? xSinir : zSinir;
    if (Math.abs(konum) > sinir + HASSAS) continue;
    if (adaylar.some(a => a.kenar === kenar && Math.abs(a.konum - konum) < HASSAS)) continue;
    ekle(kenar, konum);
  }
  if (!adaylar.length) throw new Error('Açık kapı yolu bulunamadı: ' + oda.id);
  return adaylar;
}

// Genişletilmiş oda kutularının dışından geçen ortogonal görünürlük ağı.
// Tüpün dış kesiti ve nervürleri için pah boşluğu kestirme yol olarak kullanılmaz.
function gecitAgi(odalar, kapilar) {
  const kutular = odalar.map(o => odaKutusu(o, TUP_PAY));
  const sinir = sinirKutusu(odalar, TUP_PAY + .6);
  const cikislar = kapilar.map((liste, i) => liste.map(k => ({
    kapi:k,
    x:odalar[i].cx + k.x - k.nx * TUP_PAY,
    z:odalar[i].cz + k.z - k.nz * TUP_PAY,
  })));
  const xs = [sinir.x0, sinir.x1];
  const zs = [sinir.z0, sinir.z1];
  kutular.forEach(k => {
    xs.push(k.x0, k.x1);
    zs.push(k.z0, k.z1);
  });
  cikislar.flat().forEach(p => {
    xs.push(p.x);
    zs.push(p.z);
  });
  const xler = [...new Set(xs)].sort((a, b) => a - b);
  const zler = [...new Set(zs)].sort((a, b) => a - b);
  const nx = xler.length;
  const nz = zler.length;
  const icinde = (x, z) => kutular.some(k => x > k.x0 + HASSAS && x < k.x1 - HASSAS
    && z > k.z0 + HASSAS && z < k.z1 - HASSAS);
  const acik = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) acik[j * nx + i] = icinde(xler[i], zler[j]) ? 0 : 1;
  }
  const komsular = Array.from({ length:nx * nz }, () => []);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const dugum = j * nx + i;
      if (!acik[dugum]) continue;
      if (i + 1 < nx && acik[dugum + 1] && !icinde((xler[i] + xler[i + 1]) / 2, zler[j])) {
        const boy = xler[i + 1] - xler[i];
        komsular[dugum].push({ dugum:dugum + 1, boy, yon:0 });
        komsular[dugum + 1].push({ dugum, boy, yon:0 });
      }
      if (j + 1 < nz && acik[dugum + nx] && !icinde(xler[i], (zler[j] + zler[j + 1]) / 2)) {
        const boy = zler[j + 1] - zler[j];
        komsular[dugum].push({ dugum:dugum + nx, boy, yon:1 });
        komsular[dugum + nx].push({ dugum, boy, yon:1 });
      }
    }
  }
  cikislar.flat().forEach(p => {
    p.dugum = zler.indexOf(p.z) * nx + xler.indexOf(p.x);
    p.yon = p.kapi.nx ? 0 : 1;
  });
  return { komsular, cikislar, nokta:d => [xler[d % nx], zler[Math.floor(d / nx)]] };
}

// Aynı maliyette düğüm numarası seçilir; sıralama ve rota tamamen belirleyicidir.
function yiginaEkle(yigin, oge) {
  let i = yigin.length;
  yigin.push(oge);
  while (i > 0) {
    const ust = (i - 1) >> 1;
    const p = yigin[ust];
    if (p.maliyet < oge.maliyet || (p.maliyet === oge.maliyet && p.durum <= oge.durum)) break;
    yigin[i] = p;
    i = ust;
  }
  yigin[i] = oge;
}

function yigindanAl(yigin) {
  const sonuc = yigin[0];
  const son = yigin.pop();
  if (!yigin.length) return sonuc;
  let i = 0;
  while (i * 2 + 1 < yigin.length) {
    let k = i * 2 + 1;
    const sag = k + 1;
    if (sag < yigin.length && (yigin[sag].maliyet < yigin[k].maliyet
      || (yigin[sag].maliyet === yigin[k].maliyet && yigin[sag].durum < yigin[k].durum))) k = sag;
    if (son.maliyet < yigin[k].maliyet || (son.maliyet === yigin[k].maliyet && son.durum <= yigin[k].durum)) break;
    yigin[i] = yigin[k];
    i = k;
  }
  yigin[i] = son;
  return sonuc;
}

function yollarHesapla(ag, kaynak) {
  const adet = ag.komsular.length * 2;
  const uzaklik = new Float64Array(adet).fill(Infinity);
  const onceki = new Int32Array(adet).fill(-1);
  const baslangic = new Int32Array(adet).fill(-1);
  const yigin = [];
  ag.cikislar[kaynak].forEach((p, i) => {
    const durum = p.dugum * 2 + p.yon;
    uzaklik[durum] = TUP_PAY;
    baslangic[durum] = i;
    yiginaEkle(yigin, { durum, maliyet:TUP_PAY });
  });
  while (yigin.length) {
    const { durum, maliyet } = yigindanAl(yigin);
    if (maliyet > uzaklik[durum] + HASSAS) continue;
    const dugum = Math.floor(durum / 2);
    for (const komsu of ag.komsular[dugum]) {
      const yeni = komsu.dugum * 2 + komsu.yon;
      const bedel = maliyet + komsu.boy + (komsu.yon === durum % 2 ? 0 : .45);
      if (bedel >= uzaklik[yeni] - HASSAS) continue;
      uzaklik[yeni] = bedel;
      onceki[yeni] = durum;
      baslangic[yeni] = baslangic[durum];
      yiginaEkle(yigin, { durum:yeni, maliyet:bedel });
    }
  }
  return { uzaklik, onceki, baslangic };
}

function yolSadelestir(noktalar) {
  const sonuc = [];
  for (const p of noktalar) {
    const son = sonuc.at(-1);
    if (son && Math.hypot(p[0] - son[0], p[1] - son[1]) < HASSAS) continue;
    while (sonuc.length > 1) {
      const a = sonuc.at(-2);
      const b = sonuc.at(-1);
      const capraz = (b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0]);
      if (Math.abs(capraz) > HASSAS) break;
      sonuc.pop();
    }
    sonuc.push(p);
  }
  return sonuc;
}

// Oda id'leri a/b; dünya koordinatlı tüp uçları tam olarak iki kapının ortasıdır.
// Eski koridorlar yalnız eksene hizalı parçaları içerir; tüm yeni rotalar bu sürümde ortogonaldir.
export function baglantilariHesapla(odalar, ekranlar = [], secenek = {}) {
  odalar.forEach(o => { o.kapilar = []; });
  if (!odalar.length) return { koridorlar:[], tupler:[] };
  const kapilar = odalar.map(o => kapiAdaylari(o, ekranlar));
  if (secenek.hizali !== false) {
    // Hub'ın kapı adaylarına, karşısındaki modül kapılarının ekseni eklenir.
    odalar.forEach((hub, h) => {
      if (!hub.cam) return;
      const ek = [];
      odalar.forEach((o, i) => {
        if (o === hub) return;
        for (const k of kapilar[i]) {
          const gx = o.cx + k.x - hub.cx;
          const gz = o.cz + k.z - hub.cz;
          if (k.kenar === 'arka' && o.cz > hub.cz) ek.push(['on', gx]);
          if (k.kenar === 'on' && o.cz < hub.cz) ek.push(['arka', gx]);
          if (k.kenar === 'sol' && o.cx > hub.cx) ek.push(['sag', gz]);
          if (k.kenar === 'sag' && o.cx < hub.cx) ek.push(['sol', gz]);
        }
      });
      kapilar[h] = kapiAdaylari(hub, ekranlar, ek);
    });
  }
  const adaylar = [];
  if (odalar.length > 1) {
    const ag = gecitAgi(odalar, kapilar);
    for (let i = 0; i < odalar.length - 1; i++) {
      const yollar = yollarHesapla(ag, i);
      for (let j = i + 1; j < odalar.length; j++) {
        let en = null;
        for (const p of ag.cikislar[j]) {
          for (let yon = 0; yon < 2; yon++) {
            const durum = p.dugum * 2 + yon;
            const maliyet = yollar.uzaklik[durum] + TUP_PAY + (p.yon === yon ? 0 : .45);
            if (!en || maliyet < en.maliyet - HASSAS) en = { p, durum, maliyet };
          }
        }
        if (!en || !Number.isFinite(en.maliyet)) continue;
        const ilk = ag.cikislar[i][yollar.baslangic[en.durum]];
        const noktalar = [];
        let durum = en.durum;
        while (durum >= 0) {
          noktalar.push(ag.nokta(Math.floor(durum / 2)));
          durum = yollar.onceki[durum];
        }
        noktalar.reverse();
        noktalar.unshift([odalar[i].cx + ilk.kapi.x, odalar[i].cz + ilk.kapi.z]);
        noktalar.push([odalar[j].cx + en.p.kapi.x, odalar[j].cz + en.p.kapi.z]);
        const hub = odalar[i].cam || odalar[j].cam;
        adaylar.push({ i, j, maliyet:en.maliyet * (hub ? .86 : 1),
          kapilar:[ilk.kapi, en.p.kapi], noktalar:yolSadelestir(noktalar) });
      }
    }
  }
  const kokler = odalar.map((o, i) => i);
  function kok(i) {
    while (kokler[i] !== i) i = kokler[i];
    return i;
  }
  function kapiEkle(oda, kapi) {
    const varOlan = oda.kapilar.find(k => k.kenar === kapi.kenar && Math.abs(k.konum - kapi.konum) < HASSAS);
    if (varOlan) return varOlan;
    const yeni = { ...kapi };
    oda.kapilar.push(yeni);
    return yeni;
  }
  const tupler = [];
  adaylar.sort((a, b) => a.maliyet - b.maliyet || a.i - b.i || a.j - b.j);
  for (const aday of adaylar) {
    const a = kok(aday.i);
    const b = kok(aday.j);
    if (a === b) continue;
    kokler[a] = b;
    kapiEkle(odalar[aday.i], aday.kapilar[0]);
    kapiEkle(odalar[aday.j], aday.kapilar[1]);
    tupler.push({ a:odalar[aday.i].id, b:odalar[aday.j].id, noktalar:aday.noktalar, gen:GECIT_GEN });
  }
  if (tupler.length !== odalar.length - 1) throw new Error('İstasyonun bütün odaları bağlanamadı.');
  for (const oda of odalar.filter(o => o.kapi)) {
    // Mevcut geçit bir basınç kilidine dönüşür; boşluğa açılan sahte tüp üretilmez.
    const kapi = oda.kapilar.find(k => k.kenar === 'on') ?? oda.kapilar[0];
    if (kapi) kapi.tur = 'hava-kilidi';
  }
  const koridorlar = [];
  for (const tup of tupler) {
    for (let i = 1; i < tup.noktalar.length; i++) {
      const a = tup.noktalar[i - 1];
      const b = tup.noktalar[i];
      const yatay = Math.abs(a[1] - b[1]) < HASSAS;
      koridorlar.push({
        x0:Math.min(a[0], b[0]) - (yatay ? 0 : tup.gen / 2),
        x1:Math.max(a[0], b[0]) + (yatay ? 0 : tup.gen / 2),
        z0:Math.min(a[1], b[1]) - (yatay ? tup.gen / 2 : 0),
        z1:Math.max(a[1], b[1]) + (yatay ? tup.gen / 2 : 0),
      });
    }
  }
  return { koridorlar, tupler };
}

function bakisEkseni(x, y, z) {
  const boy = Math.hypot(x, y, z);
  const yatay = Math.hypot(x, z);
  return {
    sag:[z / yatay, 0, -x / yatay],
    ust:[-x * y / (yatay * boy), yatay / boy, -z * y / (yatay * boy)],
    yakin:[x / boy, y / boy, z / boy],
    boy,
  };
}

const carpim = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// 26° perspektif + index.html görüş kaydırması; 1920×1080 arayüzün boş alanına sığdırılır.
// Yalnız toplam kutu yerine oda köşeleri değerlendirilir: halkadaki boşluk kadrajı küçültmez.
export function kadrajHesapla(odalar) {
  const halka = odalar.length > 4;
  const kutu = sinirKutusu(odalar, 2.6);
  const merkez = { x:(kutu.x0 + kutu.x1) / 2, z:(kutu.z0 + kutu.z1) / 2 };
  const eksen = bakisEkseni(35.9, 52.5, 62.1);
  const tan = Math.tan(13 * Math.PI / 180);
  const koseler = odalar.map(o => {
    // Halka genel bakışta yakınlaşır; küçük kadroların mevcut ölçeği korunur.
    const k = odaKutusu(o, halka ? .15 : 1.9);
    return [k.x0, k.x1].flatMap(x => [k.z0, k.z1].flatMap(z => [-.9, 3.5].map(y => [x, y, z])));
  });
  function hedefBul(uzaklik, kayma, dikey) {
    const olcek = uzaklik / eksen.boy;
    // Hedefi kamera-yukarı yönünün yatay izdüşümüne kaydır: istasyon ekranda aşağı iner.
    // Yükseklik sıfır kalır; OrbitControls'un 0–2 hedef sınırı ilk karede kadrajı bozmaz.
    return { x:merkez.x + (.6 + eksen.sag[0] * kayma + eksen.ust[0] * dikey) * olcek, y:0,
      z:merkez.z + (3.4 + eksen.sag[2] * kayma + eksen.ust[2] * dikey) * olcek };
  }
  function sigiyor(uzaklik, kayma, dikey) {
    const hedef = hedefBul(uzaklik, kayma, dikey);
    return koseler.every(liste => {
      const ekran = liste.map(p => {
        const fark = [p[0] - hedef.x, p[1], p[2] - hedef.z];
        const derinlik = uzaklik - carpim(fark, eksen.yakin);
        return [960 * (1 - .17 + carpim(fark, eksen.sag) / (derinlik * tan * 16 / 9)),
          540 * (1 + .03 - carpim(fark, eksen.ust) / (derinlik * tan))];
      });
      const x0 = Math.min(...ekran.map(p => p[0]));
      const x1 = Math.max(...ekran.map(p => p[0]));
      const y0 = Math.min(...ekran.map(p => p[1]));
      const y1 = Math.max(...ekran.map(p => p[1]));
      // Halka iki yan panelin arasına alınır; üstte etiket, altta komut kutusu payı kalır.
      if (halka) return x0 >= 370 && x1 <= 1498 && y0 >= 170 && y1 <= 960;
      return x0 >= 44 && x1 <= 1498 && y0 >= 200 && y1 <= 960 && (x0 >= 370 || y0 >= 284);
    });
  }
  // Yarım adımlı yatay arama, halkayı büyütürken iki yan panel arasındaki boşluğu kullanır.
  let en = null;
  // Kalabalık halkada etiketler birkaç basamak yukarı taşınır; üstte ek yer ayır.
  const dikeyBas = odalar.length >= 12 ? 4 : halka ? 0 : 2;
  const kaymalar = halka ? Array.from({ length:19 }, (_, i) => -i * .5) : [0, -1.5, -3, -4.5, -6];
  const dikeyler = halka ? [dikeyBas, dikeyBas + 1, dikeyBas + 2, dikeyBas + 3, dikeyBas + 4]
    : [dikeyBas, dikeyBas + 2, dikeyBas + 4];
  for (const kayma of kaymalar) {
    for (const dikey of dikeyler) {
      let alt = Math.max(25, Math.hypot(kutu.x1 - kutu.x0, kutu.z1 - kutu.z0) * .65);
      let ust = Math.max(90, alt);
      while (!sigiyor(ust, kayma, dikey)) ust *= 1.25;
      for (let i = 0; i < 32; i++) {
        const orta = (alt + ust) / 2;
        if (sigiyor(orta, kayma, dikey)) ust = orta;
        else alt = orta;
      }
      if (!en || ust < en.uzaklik) en = { uzaklik:ust, kayma, dikey };
    }
  }
  const uzaklik = en.uzaklik * 1.01;
  const hedef = hedefBul(uzaklik, en.kayma, en.dikey);
  const poz = {
    x:hedef.x + eksen.yakin[0] * uzaklik,
    y:hedef.y + eksen.yakin[1] * uzaklik,
    z:hedef.z + eksen.yakin[2] * uzaklik,
  };
  const cap = Math.hypot(kutu.x1 - kutu.x0, kutu.z1 - kutu.z0);
  const buyuk = Math.max(.65, cap / 55);
  const isik = bakisEkseni(-22, 40, 24);
  const golgeNoktalari = [kutu.x0, kutu.x1].flatMap(x => [kutu.z0, kutu.z1]
    .flatMap(z => [-1.5, 5].map(y => [x - merkez.x, y, z - merkez.z])));
  const gx = golgeNoktalari.map(p => carpim(p, isik.sag));
  const gy = golgeNoktalari.map(p => carpim(p, isik.ust));
  return {
    merkez, hedef, poz,
    sinir:kutu,
    uzak:Math.max(400, uzaklik + cap * 2),
    enUzak:Math.max(100, uzaklik * 1.65),
    gunes:{ x:merkez.x - 22 * buyuk, y:40 * buyuk, z:merkez.z + 24 * buyuk },
    golge:{ left:Math.min(...gx) - 2, right:Math.max(...gx) + 2,
      top:Math.max(...gy) + 2, bottom:Math.min(...gy) - 2, far:isik.boy * buyuk + cap + 20 },
  };
}
