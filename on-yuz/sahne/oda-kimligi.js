// Oda kimliği: her modülün zemini kendi vurgu rengine %10 yaklaşır; hub nötr kalır (aktarma istasyonu gibi).
// Görev armaları: her odanın duvar tepesinde oda rengi ve işini anlatan tek simgeli disk (tek mesh, tek doku).
// Araştırma odası dokunulmaz alandır: zemin tonu ve arma ona uygulanmaz.
import * as THREE from 'three';

const KORUNAN_ODA = 'arastirma';

export function zeminTonuKur(ODALAR, guverte = '#b3bcc8') {
  for (const oda of ODALAR) {
    if (oda.cam || oda.id === KORUNAN_ODA || !oda.zemin3d) continue;
    oda.zemin3d.material.color.set(guverte).lerp(new THREE.Color(oda.vurgu ?? guverte), .1);
  }
}

/* ---------- görev armaları ---------- */

// Simgeler 120×120 kutuda; işlem listesi: daire, elips, yol (SVG yol verisi), dolu: true ise içi oda renginde dolar.
const SIMGE = {
  ceo: [
    { t: 'daire', x: 60, y: 64, r: 14 },
    { t: 'elips', x: 60, y: 64, rx: 27, ry: 8, donus: -18 },
    { t: 'daire', x: 84, y: 56, r: 3, dolu: true },
    { t: 'yol', d: 'M47 60h26M47 68h26', saydam: .55 },
  ],
  tasarim: [
    { t: 'daire', x: 60, y: 45, r: 3.5 },
    { t: 'yol', d: 'M60 48.5 47 82M60 48.5 73 82' },
    { t: 'yol', d: 'M44 72a22 22 0 0 0 32 0', kesik: [3, 3] },
  ],
  gorsel: [
    { t: 'yol', d: 'M36 64q24-24 48 0q-24 24-48 0z' },
    { t: 'daire', x: 60, y: 64, r: 8, dolu: true },
    { t: 'daire', x: 57, y: 61, r: 2.4, dolu: true, renk: '#0d1426' },
  ],
  atolye: [
    { t: 'daire', x: 60, y: 64, r: 11 },
    { t: 'daire', x: 60, y: 64, r: 4 },
    { t: 'yol', d: 'M60 47v6M60 75v6M43 64h6M71 64h6M48 52l4 4M68 72l4 4M48 76l4-4M68 56l4-4' },
  ],
  kod: [
    { t: 'yol', d: 'M49 52 38 64l11 12M71 52l11 12-11 12M64 49l-8 30' },
  ],
  'gun-sonu': [
    { t: 'yol', d: 'M66 46a18 18 0 1 0 12 30a14 14 0 1 1-12-30z' },
    { t: 'daire', x: 42, y: 50, r: 1.8, dolu: true },
    { t: 'daire', x: 80, y: 48, r: 1.4, dolu: true },
  ],
};

const ARMA_ZEMIN = '#0d1426';
const ARMA_ALT = '#8793ab';

// Yay üstüne harf harf yazı: ust true ise üst yayda (harf tepesi dışarı), değilse alt yayda (harf tepesi içeri).
function yayaYaz(x, yazi, yaricap, ust, aralik) {
  const harfler = [...yazi];
  const en = harfler.map((c) => x.measureText(c).width);
  const toplam = en.reduce((p, q) => p + q, 0) + aralik * (harfler.length - 1);
  let konum = -toplam / 2;   // yay boyunca uzunluk; yarıçapa bölününce açı
  harfler.forEach((c, i) => {
    const orta = (konum + en[i] / 2) / yaricap;
    x.save();
    x.translate(60 + yaricap * Math.sin(orta), 60 + (ust ? -1 : 1) * yaricap * Math.cos(orta));
    x.rotate(ust ? orta : -orta);
    x.fillText(c, 0, 0);
    x.restore();
    konum += en[i] + aralik;
  });
}

// Tek arma dokusu: dış halka, iç halka, yay üstü oda adı, alt yazı ve simge.
function armaDokusu(oda, boy) {
  const tuval = document.createElement('canvas');
  tuval.width = boy;
  tuval.height = boy;
  const x = tuval.getContext('2d');
  const vurgu = oda.vurgu ?? '#62d6ff';
  x.scale(boy / 120, boy / 120);
  x.fillStyle = ARMA_ZEMIN;
  x.beginPath();
  x.arc(60, 60, 57, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = vurgu;
  x.lineWidth = 2.6;
  x.stroke();
  x.fillStyle = '#0a1020';
  x.beginPath();
  x.arc(60, 60, 44, 0, Math.PI * 2);
  x.fill();
  x.globalAlpha = .35;
  x.lineWidth = 1;
  x.stroke();
  x.globalAlpha = 1;
  // Üst yay: oda adı; uzun ad yayın içine sığacak kadar küçülür.
  const ad = String(oda.ad ?? oda.id).toLocaleUpperCase('tr-TR').slice(0, 22);
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.fillStyle = vurgu;
  let punto = 8.6;
  x.font = `600 ${punto}px ui-monospace, Menlo, Consolas, monospace`;
  const uzun = [...ad].reduce((a, c) => a + x.measureText(c).width + 1.6, 0);
  if (uzun > Math.PI * 47 * .86) {
    punto *= Math.PI * 47 * .86 / uzun;
    x.font = `600 ${punto}px ui-monospace, Menlo, Consolas, monospace`;
  }
  yayaYaz(x, ad, 47, true, 1.6);
  // Alt yay: sabit imza.
  x.fillStyle = ARMA_ALT;
  x.font = '600 6.4px ui-monospace, Menlo, Consolas, monospace';
  yayaYaz(x, 'UZAY OFİSİ · 2026', 52, false, 2.2);
  // Simge: bilinmeyen odada oda adının baş harfi.
  x.strokeStyle = vurgu;
  x.fillStyle = vurgu;
  x.lineWidth = 2.6;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const simge = SIMGE[oda.cam ? 'ceo' : oda.id];
  if (simge) {
    for (const o of simge) {
      x.save();
      x.globalAlpha = o.saydam ?? 1;
      x.setLineDash(o.kesik ?? []);
      if (o.renk) x.fillStyle = o.renk;
      x.beginPath();
      if (o.t === 'daire') x.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      else if (o.t === 'elips') x.ellipse(o.x, o.y, o.rx, o.ry, (o.donus ?? 0) * Math.PI / 180, 0, Math.PI * 2);
      if (o.t === 'yol') x.stroke(new Path2D(o.d));
      else if (o.dolu) x.fill();
      else x.stroke();
      x.restore();
    }
  } else {
    x.font = '700 34px ui-monospace, Menlo, Consolas, monospace';
    x.textBaseline = 'middle';
    x.fillText(String(oda.ad ?? oda.id).trim().charAt(0).toLocaleUpperCase('tr-TR') || '?', 60, 64);
  }
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 4;
  return doku;
}

// Arka duvarın (içeri bakan +z normalli, yüksek) sağ ucu: x aralığı ve z (iç yüz). Yoksa null.
function arkaDuvar(oda) {
  let en = null;
  for (const d of oda.duvarlar ?? []) {
    const dx = d.b[0] - d.a[0];
    const dz = d.b[1] - d.a[1];
    const boy = Math.hypot(dx, dz);
    if (!d.yuksek || boy < 2 || Math.abs(dz) > 1e-6 || Math.abs(dx) < 1e-6) continue;
    if (en && en.z > d.a[1]) continue;   // birden çok yatay duvar varsa en arkadakini al
    en = { x0: Math.min(d.a[0], d.b[0]), x1: Math.max(d.a[0], d.b[0]), z: d.a[1] };
  }
  return en;
}

// Her odanın arka duvar tepesinde, sağ uca yakın tek simgeli arma (yüzü +z). Araştırma odasına konmaz.
// Düz bir disk: tek mesh, tek doku, gölge yok. Kök grup orijinde durur: geniş odada eşya kaydırma kuralına takılmaz.
export function gorevArmalariKur(ODALAR, { hafif = false } = {}) {
  const sonuc = { mesh: 0 };
  const geo = new THREE.CircleGeometry(.3, hafif ? 28 : 40);
  for (const oda of ODALAR) {
    if (oda.id === KORUNAN_ODA || !oda.grup) continue;
    const duvar = arkaDuvar(oda);
    if (!duvar) continue;
    const kapaliAralik = (oda.kapilar ?? []).filter((k) => Math.abs(k.z - duvar.z) < .2).map((k) => [k.x - (k.gen ?? 1.6) / 2 - .35, k.x + (k.gen ?? 1.6) / 2 + .35]);
    let x = duvar.x1 - .6;
    while (kapaliAralik.some(([a, b]) => x > a && x < b) && x > duvar.x0 + .6) x -= .1;
    const kok = new THREE.Group();
    kok.name = 'Görev arması';
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: armaDokusu(oda, hafif ? 256 : 384) }));
    mesh.name = 'Görev arması: ' + oda.id;
    mesh.position.set(x, 2.71, duvar.z + .26);
    kok.add(mesh);
    oda.grup.add(kok);
    sonuc.mesh++;
  }
  return sonuc;
}
