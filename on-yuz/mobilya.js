// Parametrik mobilya kiti: odaları doldurmak için duvar boruları, konsollar, raflar, tanklar vb.
// Her eşya bir THREE.Group döner. Ölçüler metre, orijin = zemin üstü (y = 0).
// Duvar eşyalarında ARKA YÜZ z = 0 düzlemindedir, ön yüz +z'ye bakar (duvara yaslanınca z = duvar iç yüzü).
// Serbest eşyalarda (tank, masa, ızgara, bant) taban merkezi orijindir.
// Performans: geometri, malzeme ve doku önbellekte paylaşılır; aynı parametreli parçalar tek mesh'e birleşir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RENK, istasyonMat } from './istasyon.js';

const P = RENK;
const SIFIR = [0, 0, 0];
const BIR = [1, 1, 1];

/* ---------- önbellekler ---------- */

const geometriOnbellek = new Map();
const planOnbellek = new Map();
const dokuOnbellek = new Map();
const ekranMalzemeOnbellek = new Map();

const onbellekten = (harita, anahtar, uret) => {
  if (!harita.has(anahtar)) harita.set(anahtar, uret());
  return harita.get(anahtar);
};

// Köşe renkli (vertexColors) paylaşılan malzemeler: bir eşyanın bütün renkleri tek mesh'te toplanır.
const KATMAN_MALZEMESI = {
  govde: istasyonMat('#ffffff', { vertexColors: true }),
  detay: istasyonMat('#ffffff', { vertexColors: true, roughness: .5, metalness: .2 }),
  pervane: istasyonMat('#ffffff', { vertexColors: true, roughness: .5, metalness: .2 }),
  // Işıklı parçalar: ışıktan etkilenmeyen, her zaman parlak köşe renkli malzeme (ışık nesnesi yok).
  isik: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const KATMAN_GOLGE = { govde: true, detay: false, pervane: false, isik: false };

/* ---------- geometri yardımcıları ---------- */

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _renk = new THREE.Color();
const YUKARI = new THREE.Vector3(0, 1, 0);

// Konum + dönüş (+ isteğe bağlı sıra) + ölçek → paylaşılan geçici matris.
function matris(konum, donus = SIFIR, olcek = BIR) {
  _e.set(donus[0], donus[1], donus[2], donus[3] || 'XYZ');
  _q.setFromEuler(_e);
  return _m4.compose(_p.set(konum[0], konum[1], konum[2]), _q, _s.set(olcek[0], olcek[1], olcek[2]));
}

// İki nokta arasına uzanan silindirin matrisi.
function matrisBoru(bas, son, yaricap) {
  _a.set(bas[0], bas[1], bas[2]);
  _b.set(son[0], son[1], son[2]).sub(_a);
  const uzun = Math.max(.0001, _b.length());
  _q.setFromUnitVectors(YUKARI, _b.normalize());
  return _m4.compose(_p.copy(_a).addScaledVector(_b, uzun / 2), _q, _s.set(yaricap, uzun, yaricap));
}

const kutuGeo = (w, h, d, r) => onbellekten(geometriOnbellek, `k|${w}|${h}|${d}|${r}`, () => {
  // Çok küçük yuvarlatma görünmez: düz kutu üçgen sayısını düşürür.
  if (!(r > .012)) return new THREE.BoxGeometry(w, h, d);
  const yaricap = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
  return new RoundedBoxGeometry(w, h, d, r > .03 ? 2 : 1, yaricap);
});
const silindirGeo = (seg) => onbellekten(geometriOnbellek, `s|${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg, 1));
const kureGeo = () => onbellekten(geometriOnbellek, 'u', () => new THREE.SphereGeometry(1, 14, 10));
const halkaGeo = (oran) => onbellekten(geometriOnbellek, `h|${oran}`, () => new THREE.TorusGeometry(1, oran, 6, 28));

// Renkleri karıştırır (Color döner).
const karistir = (a, b, f) => new THREE.Color(a).lerp(new THREE.Color(b), f);

// Taslak: bir eşyanın parçalarını katmanlara (govde, detay, isik, pervane, ekranlar) toplar, bitirince birleştirir.
class Taslak {
  constructor() {
    this.parcalar = { govde: [], detay: [], isik: [], pervane: [] };
    this.ekranlar = new Map();
    this.pervaneMerkez = null;
  }

  // Kaynak geometriyi kopyalar, matrisi uygular, köşe rengi yazar.
  _ekle(katman, kaynak, renk, m) {
    const g = kaynak.index ? kaynak.toNonIndexed() : kaynak.clone();
    g.applyMatrix4(m);
    g.deleteAttribute('uv');
    _renk.set(renk);
    const n = g.attributes.position.count;
    const dizi = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      dizi[i * 3] = _renk.r;
      dizi[i * 3 + 1] = _renk.g;
      dizi[i * 3 + 2] = _renk.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(dizi, 3));
    this.parcalar[katman].push(g);
  }

  kutu(katman, [w, h, d], renk, konum, donus = SIFIR, yuvarlak = 0) {
    this._ekle(katman, kutuGeo(w, h, d, yuvarlak), renk, matris(konum, donus));
  }

  // Dikey ekseni y olan silindir; donus ile yatırılır.
  silindir(katman, yaricap, yukseklik, renk, konum, donus = SIFIR, seg = 16) {
    this._ekle(katman, silindirGeo(seg), renk, matris(konum, donus, [yaricap, yukseklik, yaricap]));
  }

  // İki nokta arasında ince silindir (boru, kablo, kol).
  boru(katman, yaricap, renk, bas, son, seg = 10) {
    this._ekle(katman, silindirGeo(seg), renk, matrisBoru(bas, son, yaricap));
  }

  kure(katman, yaricap, renk, konum, olcek = BIR) {
    this._ekle(katman, kureGeo(), renk, matris(konum, SIFIR, [yaricap * olcek[0], yaricap * olcek[1], yaricap * olcek[2]]));
  }

  // Simit halka: R büyük yarıçap, tup tüp yarıçapı; ekseni z (donus ile döner).
  halka(katman, buyuk, tup, renk, konum, donus = SIFIR) {
    this._ekle(katman, halkaGeo(+(tup / buyuk).toFixed(4)), renk, matris(konum, donus, [buyuk, buyuk, buyuk]));
  }

  // Yan kesiti [[z, y], ...] noktalarından olan prizma; x boyunca gen kadar uzar, x ortalı.
  prizma(katman, gen, noktalar, renk, konum = SIFIR) {
    const sekil = new THREE.Shape(noktalar.map(([z, y]) => new THREE.Vector2(-z, y)));
    const geo = new THREE.ExtrudeGeometry(sekil, { depth: gen, bevelEnabled: false });
    geo.translate(0, 0, -gen / 2);
    geo.rotateY(Math.PI / 2);
    this._ekle(katman, geo, renk, matris(konum));
    geo.dispose();
  }

  // Dokulu ekran düzlemi (w × h; daire = true ise çap w); uv = [u0, v0, u1, v1] atlas bölgesi.
  ekran(anahtar, doku, [w, h], konum, donus = SIFIR, uv = null, daire = false) {
    const geo = daire ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h);
    if (uv) {
      const a = geo.attributes.uv;
      for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
    }
    geo.applyMatrix4(matris(konum, donus));
    if (!this.ekranlar.has(anahtar)) this.ekranlar.set(anahtar, { doku, liste: [] });
    this.ekranlar.get(anahtar).liste.push(geo);
  }

  // Katman başına tek geometri; paylaşılacak "plan" döner.
  bitir() {
    const plan = [];
    for (const [katman, liste] of Object.entries(this.parcalar)) {
      if (!liste.length) continue;
      const geo = mergeGeometries(liste, false);
      for (const g of liste) g.dispose();
      let konum = null;
      if (katman === 'pervane') {
        konum = this.pervaneMerkez;
        geo.translate(-konum[0], -konum[1], -konum[2]);
      }
      plan.push({ ad: katman, geo, mat: KATMAN_MALZEMESI[katman], golge: KATMAN_GOLGE[katman], konum });
    }
    for (const [anahtar, { doku, liste }] of this.ekranlar) {
      const geo = mergeGeometries(liste, false);
      for (const g of liste) g.dispose();
      plan.push({ ad: 'ekran', geo, mat: ekranMalzemesi(anahtar, doku), golge: false, konum: null });
    }
    return plan;
  }
}

function ekranMalzemesi(anahtar, doku) {
  return onbellekten(ekranMalzemeOnbellek, anahtar, () => new THREE.MeshBasicMaterial({ map: doku, toneMapped: false }));
}

// Plan önbellekte yoksa üretir; her çağrıda yalnız yeni Group + Mesh (paylaşılan geometri/malzeme) kurar.
function kit(ad, param, uretici) {
  const anahtar = ad + '|' + JSON.stringify(param);
  const plan = onbellekten(planOnbellek, anahtar, () => {
    const t = new Taslak();
    uretici(t);
    return t.bitir();
  });
  const g = new THREE.Group();
  g.name = ad;
  for (const p of plan) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    mesh.name = p.ad;
    if (p.konum) mesh.position.set(p.konum[0], p.konum[1], p.konum[2]);
    mesh.castShadow = p.golge;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

/* ---------- doku yardımcıları (paylaşılır, yalnız bir kez çizilir) ---------- */

function dokuAl(anahtar, genislik, yukseklik, ciz, ayar = null) {
  return onbellekten(dokuOnbellek, anahtar, () => {
    const tuval = document.createElement('canvas');
    tuval.width = genislik;
    tuval.height = yukseklik;
    const x = tuval.getContext('2d');
    ciz(x, genislik, yukseklik);
    const doku = new THREE.CanvasTexture(tuval);
    doku.colorSpace = THREE.SRGBColorSpace;
    doku.anisotropy = 4;
    if (ayar) ayar(doku);
    return doku;
  });
}

// Deterministik küçük rastgele: her açılışta aynı görünüm.
function tohum(baslangic) {
  let n = baslangic >>> 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));
const EKRAN_ZEMIN = '#0d1624';

function ekranZemini(x, bx, by, bw, bh) {
  x.fillStyle = EKRAN_ZEMIN;
  x.fillRect(bx, by, bw, bh);
  x.strokeStyle = 'rgba(255,255,255,.07)';
  x.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    x.beginPath();
    x.moveTo(bx, by + bh * i / 4);
    x.lineTo(bx + bw, by + bh * i / 4);
    x.stroke();
  }
}

function cizCizgi(x, bx, by, bw, bh, renk, r) {
  ekranZemini(x, bx, by, bw, bh);
  x.strokeStyle = renk;
  x.lineWidth = 2;
  x.beginPath();
  let y = .5;
  for (let n = 0; n <= 24; n++) {
    y = sinirla(y + (r() - .5) * .38, .12, .88);
    const px = bx + bw * n / 24;
    const py = by + bh * (1 - y);
    if (n) x.lineTo(px, py);
    else x.moveTo(px, py);
  }
  x.stroke();
}

function cizCubuk(x, bx, by, bw, bh, renk, r) {
  ekranZemini(x, bx, by, bw, bh);
  const sayi = 9;
  const kalinlik = bw / sayi;
  for (let n = 0; n < sayi; n++) {
    const yuk = (.2 + r() * .7) * (bh - 8);
    x.fillStyle = n === sayi - 3 ? P.turuncu : renk;
    x.fillRect(bx + 3 + n * kalinlik, by + bh - 4 - yuk, kalinlik - 4, yuk);
  }
}

function cizYazi(x, bx, by, bw, bh, renk, r) {
  ekranZemini(x, bx, by, bw, bh);
  const satirlar = Math.floor((bh - 8) / 9);
  for (let s = 0; s < satirlar; s++) {
    const girinti = Math.floor(r() * 4) * 8;
    const uzun = (.2 + r() * .55) * (bw - girinti - 10);
    const sans = r();
    x.fillStyle = sans > .94 ? P.turuncu : sans > .8 ? P.yesil : renk;
    x.globalAlpha = .85;
    x.fillRect(bx + 6 + girinti, by + 6 + s * 9, uzun, 3);
    if (r() > .55) x.fillRect(bx + 10 + girinti + uzun, by + 6 + s * 9, Math.min(24, bw - girinti - uzun - 16), 3);
    x.globalAlpha = 1;
  }
}

function cizIsiHaritasi(x, bx, by, bw, bh, renk, r) {
  ekranZemini(x, bx, by, bw, bh);
  const sutun = 10;
  const satir = 6;
  const hw = (bw - 8) / sutun;
  const hh = (bh - 8) / satir;
  for (let c = 0; c < sutun; c++) {
    for (let s = 0; s < satir; s++) {
      x.globalAlpha = .15 + r() * .75;
      x.fillStyle = r() > .93 ? P.turuncu : renk;
      x.fillRect(bx + 4 + c * hw, by + 4 + s * hh, hw - 2, hh - 2);
    }
  }
  x.globalAlpha = 1;
}

function cizKadran(x, bx, by, boy, renk, r) {
  const cx = bx + boy / 2;
  const cy = by + boy / 2;
  const yr = boy / 2 - 3;
  x.fillStyle = '#10192a';
  x.beginPath();
  x.arc(cx, cy, yr, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = renk;
  x.lineWidth = Math.max(2, boy / 28);
  x.beginPath();
  x.arc(cx, cy, yr - 3, Math.PI * .75, Math.PI * 2.25);
  x.stroke();
  x.lineWidth = 1.5;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * .75 + (Math.PI * 1.5 * i) / 8;
    x.beginPath();
    x.moveTo(cx + Math.cos(a) * (yr - 6), cy + Math.sin(a) * (yr - 6));
    x.lineTo(cx + Math.cos(a) * (yr - 12), cy + Math.sin(a) * (yr - 12));
    x.stroke();
  }
  const ibre = Math.PI * (.75 + 1.5 * (.3 + r() * .5));
  x.strokeStyle = P.turuncu;
  x.lineWidth = Math.max(2, boy / 26);
  x.beginPath();
  x.moveTo(cx, cy);
  x.lineTo(cx + Math.cos(ibre) * (yr - 9), cy + Math.sin(ibre) * (yr - 9));
  x.stroke();
  x.fillStyle = '#e8ecf1';
  x.beginPath();
  x.arc(cx, cy, boy / 16, 0, Math.PI * 2);
  x.fill();
}

const bolge = (genel, yukGenel, x, y, w, h) => [x / genel, 1 - (y + h) / yukGenel, (x + w) / genel, 1 - y / yukGenel];

/* ---------- 1. boru hattı ---------- */

// Duvar boyunca 2–3 paralel boru: dirsekli uçlar (sol uç zemine iner, sağ uç yukarı çıkar), kelepçeler, renkli halkalar.
export function boruHatti({ uzunluk = 3, yukseklik = 1.1, renkler = [P.cyan, P.turuncu, P.cyan] } = {}) {
  const liste = renkler.slice(0, 3);
  while (liste.length < 2) liste.push(P.cyan);
  return kit('boruHatti', { uzunluk, yukseklik, renkler: liste }, (t) => {
    const sayi = liste.length;
    const yar = uzunluk / 2;
    const yaricap = .045;
    const z = .08;
    const aralik = .15;
    const adim = .14;
    const govdeRenkleri = [P.panelGolge, P.metal, P.panelGolge];
    const icYar = yar - (sayi - 1) * adim;
    for (let i = 0; i < sayi; i++) {
      const y = yukseklik + i * aralik;
      const xa = -yar + (sayi - 1 - i) * adim;
      const xb = yar - i * adim;
      const gov = govdeRenkleri[i];
      t.boru('detay', yaricap, gov, [xa, y, z], [xb, y, z]);
      t.kure('detay', yaricap * 1.18, gov, [xa, y, z]);
      t.kure('detay', yaricap * 1.18, gov, [xb, y, z]);
      t.boru('detay', yaricap, gov, [xa, y, z], [xa, .02, z]);
      t.silindir('detay', yaricap * 1.8, .03, P.grafit, [xa, .015, z]);
      t.boru('detay', yaricap, gov, [xb, y, z], [xb, 2.35, z]);
      t.silindir('detay', yaricap * 1.8, .03, P.grafit, [xb, 2.35, z]);
      // Renk halkaları (yatay hatta ve sol inişte).
      for (const x of [-.45, .45, -1.35, 1.35]) {
        if (Math.abs(x) < icYar - .15) t.silindir('detay', yaricap * 1.22, .07, liste[i], [x, y, z], [0, 0, Math.PI / 2]);
      }
      t.silindir('detay', yaricap * 1.22, .07, liste[i], [xa, .45, z]);
    }
    // Kelepçeler: arka plaka + her boruya bir bilezik.
    const orta = yukseklik + (sayi - 1) * aralik / 2;
    for (const x of [0, -.9, .9, -1.8, 1.8]) {
      if (Math.abs(x) > icYar - .22) continue;
      t.kutu('detay', [.07, (sayi - 1) * aralik + .2, .03], P.grafit, [x, orta, .015]);
      for (let i = 0; i < sayi; i++) {
        t.silindir('detay', yaricap * 1.4, .05, P.grafitAcik, [x, yukseklik + i * aralik, z], [0, 0, Math.PI / 2]);
      }
    }
  });
}

/* ---------- 2. kablo tavası ---------- */

// Duvar üstünde yatay kablo tavası; içinde demet kablolar, uçta aşağı sarkan kablo.
export function kabloTavasi({ uzunluk = 3, yukseklik = 2.2 } = {}) {
  return kit('kabloTavasi', { uzunluk, yukseklik }, (t) => {
    const y = yukseklik;
    const yar = uzunluk / 2;
    t.kutu('detay', [uzunluk, .02, .24], P.metal, [0, y, .16]);
    t.kutu('detay', [uzunluk, .07, .02], P.panelGolge, [0, y + .035, .05]);
    t.kutu('detay', [uzunluk, .07, .02], P.panelGolge, [0, y + .035, .27]);
    for (let x = -yar + .15; x < yar; x += .3) t.kutu('detay', [.02, .012, .24], P.grafit, [x, y + .014, .16]);
    // Duvar taşıyıcıları.
    for (const x of [-yar + .25, 0, yar - .25]) {
      t.kutu('detay', [.05, .16, .02], P.grafit, [x, y - .04, .01]);
      t.kutu('detay', [.05, .03, .24], P.grafit, [x, y - .02, .13]);
    }
    // Kablo demeti.
    const kablolar = [
      [.1, P.grafit, .03, .06], [.2, P.grafitAcik, .028, .045], [.3, P.cyan, .024, .075], [.14, P.panelGolge, .026, .045], [.26, P.turuncu, .02, .07],
    ];
    kablolar.forEach(([zOran, renk, r, dy], i) => {
      const zz = .09 + zOran * .45;
      const yy = y + dy / 2 + .02;
      // Birinci ve üçüncü kablo tavanın ucundan çıkıp aşağı sarkar.
      const sarkar = i === 0 || i === 2;
      t.boru('detay', r, renk, [-yar + .05, yy, zz], [yar + (sarkar ? .08 : -.02), yy, zz]);
      if (!sarkar) return;
      t.kure('detay', r, renk, [yar + .08, yy, zz]);
      t.boru('detay', r, renk, [yar + .08, yy, zz], [yar + .08, y - (i === 0 ? .55 : .35), zz]);
    });
  });
}

/* ---------- 3. havalandırma ızgarası ---------- */

// Çerçeveli panjur ızgara; duvar için dikey, zemin için yatay (zemin = true: ortalı, +y'ye bakar).
export function havalandirmaIzgarasi({ gen = .9, yuk = .6, zemin = false } = {}) {
  const ic = kit('havalandirmaIzgarasi', { gen, yuk }, (t) => {
    const c = .05;
    t.kutu('detay', [gen, c, .045], P.panelGolge, [0, c / 2, .0225]);
    t.kutu('detay', [gen, c, .045], P.panelGolge, [0, yuk - c / 2, .0225]);
    t.kutu('detay', [c, yuk - 2 * c, .045], P.panelGolge, [-gen / 2 + c / 2, yuk / 2, .0225]);
    t.kutu('detay', [c, yuk - 2 * c, .045], P.panelGolge, [gen / 2 - c / 2, yuk / 2, .0225]);
    t.kutu('detay', [gen - .02, yuk - .02, .02], P.grafit, [0, yuk / 2, .012]);
    const sayi = Math.max(2, Math.floor((yuk - 2 * c) / .065));
    const adim = (yuk - 2 * c) / sayi;
    for (let i = 0; i < sayi; i++) {
      t.kutu('detay', [gen - 2 * c - .02, .018, .05], P.panelGolge, [0, c + adim * (i + .5), .036], [.55, 0, 0]);
    }
    if (gen > .8) t.kutu('detay', [.03, yuk - 2 * c, .05], P.grafitAcik, [0, yuk / 2, .03]);
    for (const sx of [-1, 1]) {
      for (const sy of [0, 1]) t.silindir('detay', .011, .01, P.metal, [sx * (gen / 2 - c / 2), sy ? yuk - c / 2 : c / 2, .047], [Math.PI / 2, 0, 0], 8);
    }
  });
  if (!zemin) return ic;
  const g = new THREE.Group();
  g.name = 'havalandirmaIzgarasiZemin';
  ic.rotation.x = -Math.PI / 2;
  ic.position.z = yuk / 2;
  g.add(ic);
  return g;
}

/* ---------- 4. ışıklı panel ---------- */

// Duvara gömülü ışıklı panel/şerit (emissive benzeri parlak, ışık nesnesi yok); y = alt kenar.
export function isikliPanel({ gen = 1.6, yuk = .5, vurgu = P.cyan } = {}) {
  return kit('isikliPanel', { gen, yuk, vurgu }, (t) => {
    const k = .035;
    t.kutu('detay', [gen, k, .03], P.grafit, [0, k / 2, .015]);
    t.kutu('detay', [gen, k, .03], P.grafit, [0, yuk - k / 2, .015]);
    t.kutu('detay', [k, yuk - 2 * k, .03], P.grafit, [-gen / 2 + k / 2, yuk / 2, .015]);
    t.kutu('detay', [k, yuk - 2 * k, .03], P.grafit, [gen / 2 - k / 2, yuk / 2, .015]);
    t.kutu('detay', [gen - 2 * k, yuk - 2 * k, .014], P.grafitAcik, [0, yuk / 2, .008]);
    if (yuk <= .22) {
      t.kutu('isik', [gen - .12, yuk - .1, .012], vurgu, [0, yuk / 2, .02], SIFIR, .004);
      return;
    }
    const sutun = Math.max(2, Math.round(gen / .4));
    const satir = Math.max(1, Math.round(yuk / .2));
    const bosluk = .04;
    const w = (gen - .12 - (sutun - 1) * bosluk) / sutun;
    const h = (yuk - .12 - (satir - 1) * bosluk) / satir;
    const sonuk = karistir(vurgu, P.grafit, .62);
    for (let c = 0; c < sutun; c++) {
      for (let s = 0; s < satir; s++) {
        const renk = (c * 7 + s * 3) % 4 === 0 ? sonuk : vurgu;
        t.kutu('isik', [w, h, .012], renk, [-gen / 2 + .06 + w / 2 + c * (w + bosluk), .06 + h / 2 + s * (h + bosluk), .02], SIFIR, .004);
      }
    }
  });
}

/* ---------- 5. duvar konsolu ---------- */

// Atlas bölgeleri (512 × 256 piksel): büyük ekran, iki küçük ekran, iki kadran.
const KONSOL_ATLAS = { g: 512, y: 256 };
const KONSOL_BOLGE = {
  buyuk: [0, 0, 208, 160],
  solEkran: [216, 0, 136, 120],
  sagEkran: [360, 0, 136, 120],
  solKadran: [216, 128, 80, 80],
  sagKadran: [304, 128, 80, 80],
};

function konsolDokusu(vurgu) {
  return dokuAl(`konsol|${vurgu}`, KONSOL_ATLAS.g, KONSOL_ATLAS.y, (x) => {
    const r = tohum(11);
    x.fillStyle = '#05080f';
    x.fillRect(0, 0, KONSOL_ATLAS.g, KONSOL_ATLAS.y);
    const b = KONSOL_BOLGE;
    cizCizgi(x, ...b.buyuk, vurgu, r);
    cizCubuk(x, ...b.solEkran, vurgu, r);
    cizYazi(x, ...b.sagEkran, vurgu, r);
    cizKadran(x, b.solKadran[0], b.solKadran[1], 80, vurgu, r);
    cizKadran(x, b.sagKadran[0], b.sagKadran[1], 80, P.yesil, r);
  });
}

// Duvara yaslı kontrol konsolu: dolap, eğik tuş yüzü, üstte ekranlar ve kadranlar. Gen 1.7, derinlik .56, yükseklik 1.67.
export function duvarKonsolu({ vurgu = P.cyan } = {}) {
  return kit('duvarKonsolu', { vurgu }, (t) => {
    const doku = konsolDokusu(vurgu);
    const A = KONSOL_ATLAS;
    // Alt dolap, kaide, kapı çizgileri, havalandırma yarıkları.
    t.kutu('govde', [1.7, .8, .56], P.panel, [0, .4, .28], SIFIR, .03);
    t.kutu('detay', [1.72, .1, .58], P.grafit, [0, .05, .29]);
    for (const x of [-.56, 0, .56]) t.kutu('detay', [.012, .55, .01], P.grafitAcik, [x, .42, .565]);
    for (let i = 0; i < 5; i++) t.kutu('detay', [.3, .018, .01], P.grafit, [.28, .2 + i * .045, .565]);
    t.kutu('isik', [.5, .02, .01], vurgu, [-.28, .68, .565]);
    // Eğik tuş yüzü: ön kenar z = .56, y = .8; arka kenar z = .12, y = 1.0.
    const aci = Math.atan2(.2, .44);
    t.kutu('detay', [1.62, .05, .48], P.grafitAcik, [0, .9, .34], [aci, 0, 0], .01);
    for (const x of [-.83, .83]) t.prizma('govde', .05, [[.12, .8], [.56, .8], [.12, 1.0]], P.panel, [x, 0, 0]);
    t.kutu('govde', [1.7, 1.0, .12], P.panel, [0, .5, .06], SIFIR, .02);
    // Tuşlar eğik yüzün üstünde.
    const kz = Math.cos(aci);
    const ky = Math.sin(aci);
    const yuzeyde = (u, n) => [.34 + u * kz + n * ky, .9 - u * ky + n * kz];
    for (let sat = 0; sat < 3; sat++) {
      for (let c = 0; c < 10; c++) {
        const [pz, py] = yuzeyde(-.14 + sat * .11, .036);
        const renk = (c === 9 && sat === 0) ? P.turuncu : (c + sat * 3) % 7 === 0 ? vurgu : P.panelGolge;
        t.kutu('detay', [.065, .02, .07], renk, [-.72 + c * .085, py, pz], [aci, 0, 0], .006);
      }
    }
    // İz topu ve kol.
    const [tz, ty] = yuzeyde(.02, .06);
    t.silindir('detay', .065, .03, P.grafit, [.52, ty - .03, tz], [aci, 0, 0], 14);
    t.kure('detay', .045, P.metal, [.52, ty, tz]);
    const [kolz, koly] = yuzeyde(.02, .09);
    t.silindir('detay', .022, .07, P.grafit, [.7, koly - .02, kolz], [aci, 0, 0], 10);
    t.kure('detay', .03, P.turuncu, [.7, koly + .03, kolz + .02]);
    // Ekran çerçevesi, şapka ve ışıklar.
    t.kutu('govde', [1.7, .62, .1], P.grafit, [0, 1.31, .05], SIFIR, .015);
    t.kutu('detay', [1.74, .05, .16], P.panelGolge, [0, 1.645, .07], SIFIR, .015);
    const ekranZ = .103;
    const parcala = (ad, merkezX, merkezY, w, h) => t.ekran('konsol|' + vurgu, doku, [w, h], [merkezX, merkezY, ekranZ], SIFIR, bolge(A.g, A.y, ...KONSOL_BOLGE[ad]));
    parcala('buyuk', 0, 1.33, .52, .4);
    parcala('solEkran', -.43, 1.31, .34, .3);
    parcala('sagEkran', .43, 1.31, .34, .3);
    parcala('solKadran', -.73, 1.31, .2, .2);
    parcala('sagKadran', .73, 1.31, .2, .2);
    [vurgu, P.yesil, P.turuncu, vurgu].forEach((renk, i) => t.kutu('isik', [.035, .018, .01], renk, [-.7 + i * .06, 1.59, .105]));
    t.kutu('isik', [1.5, .012, .008], vurgu, [0, 1.02, .104]);
  });
}

/* ---------- 6. izleme duvarı ---------- */

// Kod odası için çok ekranlı izleme duvarı: alt kabin + sütun × satır ekran; içerikler tek atlas dokudan.
export function izlemeDuvari({ sutun = 3, satir = 2, vurgu = P.cyan } = {}) {
  sutun = sinirla(Math.round(sutun), 1, 6);
  satir = sinirla(Math.round(satir), 1, 4);
  return kit('izlemeDuvari', { sutun, satir, vurgu }, (t) => {
    const hucreW = Math.min(256, Math.floor(1024 / sutun));
    const hucreH = Math.round(hucreW * .62);
    const A = { g: hucreW * sutun, y: hucreH * satir };
    const anahtar = `izleme|${sutun}|${satir}|${vurgu}`;
    const doku = dokuAl(anahtar, A.g, A.y, (x) => {
      const r = tohum(7 + sutun * 13 + satir);
      const cizerler = [cizYazi, cizCizgi, cizCubuk, cizIsiHaritasi];
      for (let c = 0; c < sutun; c++) {
        for (let s = 0; s < satir; s++) cizerler[(c + s * 2) % 4](x, c * hucreW + 2, s * hucreH + 2, hucreW - 4, hucreH - 4, (c + s) % 5 === 3 ? P.yesil : vurgu, r);
      }
    });
    const W = sutun * .9 + .16;
    const H = satir * .58 + .16;
    const y0 = .66;
    // Alt kabin ve sehpa dudağı.
    t.kutu('govde', [W + .1, .62, .42], P.panelGolge, [0, .31, .21], SIFIR, .04);
    t.kutu('detay', [W + .14, .04, .46], P.grafit, [0, .64, .23], SIFIR, .012);
    for (let i = 0; i < Math.floor(W / .9); i++) {
      const x = -W / 2 + .45 + i * .9;
      for (let k = 0; k < 4; k++) t.kutu('detay', [.4, .018, .01], P.grafit, [x, .14 + k * .05, .425]);
    }
    t.kutu('isik', [W * .5, .03, .01], vurgu, [0, .42, .425]);
    // Klavyeler.
    for (const x of [-W / 4, W / 4]) {
      t.kutu('detay', [.5, .015, .18], P.panelGolge, [x, .6675, .3], SIFIR, .004);
      for (let k = 0; k < 3; k++) t.kutu('detay', [.44, .008, .035], P.grafitAcik, [x, .677, .25 + k * .05]);
    }
    // Arka plaka, şapka ve ekranlar.
    t.kutu('govde', [W, H, .07], P.grafit, [0, y0 + H / 2, .035], SIFIR, .015);
    t.kutu('detay', [W + .06, .07, .1], P.panelGolge, [0, y0 + H + .035, .05], SIFIR, .015);
    t.kutu('isik', [W * .8, .02, .01], vurgu, [0, y0 + H + .035, .102]);
    for (let c = 0; c < sutun; c++) {
      for (let s = 0; s < satir; s++) {
        const uv = bolge(A.g, A.y, c * hucreW, (satir - 1 - s) * hucreH, hucreW, hucreH);
        t.ekran(anahtar, doku, [.84, .52], [-W / 2 + .08 + .45 + c * .9, y0 + .08 + .29 + s * .58, .073], SIFIR, uv);
      }
    }
  });
}

/* ---------- 7. basınç tankı ---------- */

// Dikey silindir tank: kubbe, bantlar, seviye şeridi, vana, kadran; üstten duvara (−z) borulu. Merkez orijinde.
// Tankı duvar iç yüzünden .6 içeri yerleştir: boru flanşı duvara değer.
export function basincTanki() {
  return kit('basincTanki', {}, (t) => {
    const dokuKadran = dokuAl('kadran|basinc', 128, 128, (x, w) => {
      x.fillStyle = '#05080f';
      x.fillRect(0, 0, w, w);
      cizKadran(x, 0, 0, w, P.cyan, tohum(5));
    });
    t.silindir('govde', .4, .14, P.grafit, [0, .07, 0], SIFIR, 24);
    t.silindir('govde', .38, 1.3, P.panel, [0, .79, 0], SIFIR, 24);
    t.kure('govde', .38, P.panel, [0, 1.44, 0], [1, .6, 1]);
    // Bantlar.
    t.silindir('detay', .392, .05, P.grafit, [0, .38, 0], SIFIR, 24);
    t.silindir('detay', .392, .05, P.grafit, [0, .78, 0], SIFIR, 24);
    t.silindir('detay', .392, .09, P.turuncu, [0, 1.15, 0], SIFIR, 24);
    // Seviye penceresi ve ışıklı dolgu.
    t.kutu('detay', [.07, .72, .02], P.grafit, [.14, .82, .365]);
    t.kutu('isik', [.03, .46, .01], P.cyan, [.14, .69, .378]);
    // Üst boru: kubbeden yukarı, dirsek, duvara.
    t.boru('detay', .05, P.metal, [0, 1.6, 0], [0, 1.95, 0]);
    t.kure('detay', .06, P.metal, [0, 1.95, 0]);
    t.boru('detay', .05, P.metal, [0, 1.95, 0], [0, 1.95, -.6]);
    t.silindir('detay', .1, .03, P.grafit, [0, 1.95, -.6], [Math.PI / 2, 0, 0]);
    t.silindir('detay', .056, .07, P.cyan, [0, 1.8, 0]);
    // Vana: kısa gövde, tekerlek, parmaklıklar.
    t.boru('detay', .035, P.metal, [0, .5, .36], [0, .5, .56]);
    t.kutu('detay', [.1, .09, .1], P.grafit, [0, .5, .52], SIFIR, .02);
    t.halka('detay', .09, .014, P.turuncu, [0, .5, .63]);
    t.boru('detay', .008, P.turuncu, [-.09, .5, .63], [.09, .5, .63], 6);
    t.boru('detay', .008, P.turuncu, [0, .41, .63], [0, .59, .63], 6);
    t.kure('detay', .022, P.grafit, [0, .5, .63]);
    // Gösterge: tutucu, çerçeve, dokulu kadran.
    t.silindir('detay', .05, .06, P.grafit, [-.18, 1.0, .365], [Math.PI / 2, 0, 0]);
    t.halka('detay', .088, .01, P.grafit, [-.18, 1.0, .397]);
    t.ekran('kadran|basinc', dokuKadran, [.17, .17], [-.18, 1.0, .4]);
    t.kure('isik', .014, P.yesil, [.22, 1.15 + .13, .32]);
  });
}

/* ---------- 8. raf ünitesi ---------- */

// Açık raf: dört dikme, tahtalar, üstünde düzenli kutu ve kaplar. Arka yüz z = 0, genişlik gen, derinlik .42.
export function rafUnitesi({ raf = 3, gen = 1.2, vurgu = P.cyan } = {}) {
  raf = sinirla(Math.round(raf), 1, 5);
  return kit('rafUnitesi', { raf, gen, vurgu }, (t) => {
    const aralik = .44;
    const yuk = .14 + raf * aralik;
    for (const x of [-gen / 2 + .03, gen / 2 - .03]) {
      for (const z of [.04, .38]) t.kutu('govde', [.045, yuk, .045], P.grafit, [x, yuk / 2, z]);
    }
    const r = tohum(raf * 131 + Math.round(gen * 10));
    const kutuRenkleri = [P.panel, P.panelGolge, P.grafitAcik, P.metal];
    for (let i = 0; i <= raf; i++) {
      const y = .14 + i * aralik;
      t.kutu('govde', [gen, .03, .42], P.panelGolge, [0, y, .21], SIFIR, .008);
      if (i === raf) break;
      t.kutu('isik', [gen - .1, .012, .006], vurgu, [0, y - .005, .424]);
      let x = -gen / 2 + .12;
      const ust = y + .015;
      while (x < gen / 2 - .2) {
        if (r() > .3) {
          const w = .17 + r() * .1;
          const h = .12 + r() * .1;
          const renk = r() > .85 ? P.turuncu : kutuRenkleri[Math.floor(r() * kutuRenkleri.length)];
          t.kutu('detay', [w, h, .27], renk, [x + w / 2, ust + h / 2, .21], SIFIR, .012);
          t.kutu('detay', [w + .012, .022, .282], P.grafit, [x + w / 2, ust + h - .011, .21], SIFIR, .006);
          t.kutu('detay', [w * .5, .03, .006], vurgu, [x + w / 2, ust + h * .45, .348]);
          x += w + .045;
        } else {
          const yr = .06 + r() * .02;
          const h = .14 + r() * .08;
          t.silindir('detay', yr, h, r() > .5 ? P.panel : P.metal, [x + yr, ust + h / 2, .2], SIFIR, 14);
          t.silindir('detay', yr * 1.04, .03, P.grafit, [x + yr, ust + h - .015, .2], SIFIR, 14);
          x += yr * 2 + .05;
        }
      }
    }
  });
}

/* ---------- 9. zemin ızgarası ---------- */

// Zeminde metal ızgara/kapak paneli; toplam yükseklik .028 (çok alçak). Merkez orijinde, gen (x) × der (z).
export function zeminIzgarasi({ gen = 1.4, der = 1.0 } = {}) {
  return kit('zeminIzgarasi', { gen, der }, (t) => {
    const k = .05;
    t.kutu('detay', [gen, .026, k], P.metal, [0, .013, -der / 2 + k / 2]);
    t.kutu('detay', [gen, .026, k], P.metal, [0, .013, der / 2 - k / 2]);
    t.kutu('detay', [k, .026, der - 2 * k], P.metal, [-gen / 2 + k / 2, .013, 0]);
    t.kutu('detay', [k, .026, der - 2 * k], P.metal, [gen / 2 - k / 2, .013, 0]);
    t.kutu('detay', [gen - 2 * k, .01, der - 2 * k], P.panelGolge, [0, .005, 0]);
    const yarigi = (der - 2 * k) / 2;
    const sayi = Math.floor((der - 2 * k) / .06);
    for (let i = 0; i < sayi; i++) {
      const z = -yarigi + .03 + i * ((der - 2 * k - .06) / Math.max(1, sayi - 1));
      t.kutu('detay', [gen - 2 * k, .02, .012], P.metal, [0, .018, z]);
    }
    for (let x = -gen / 2 + k + .3; x < gen / 2 - k - .1; x += .35) t.kutu('detay', [.02, .012, der - 2 * k], P.metal, [x, .016, 0]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) t.silindir('detay', .014, .003, P.metal, [sx * (gen / 2 - k / 2), .0265, sz * (der / 2 - k / 2)], SIFIR, 8);
    }
    // Kapak kulpu.
    t.kutu('detay', [.14, .004, .035], P.metal, [0, .0265, der / 2 - k / 2], SIFIR, .002);
  });
}

/* ---------- 10. duvar dikmesi ---------- */

// Duvar ritmi için dikey nervür: kaide, gövde, başlık, halkalar ve ince ışıklı şerit (tavan yok, üstten açık).
export function duvarDikmesi({ yuk = 2.5, vurgu = P.cyan } = {}) {
  return kit('duvarDikmesi', { yuk, vurgu }, (t) => {
    t.kutu('govde', [.3, .1, .2], P.grafit, [0, .05, .1], SIFIR, .02);
    t.kutu('govde', [.2, yuk - .18, .14], P.panelGolge, [0, (.1 + yuk - .08) / 2, .07], SIFIR, .015);
    t.kutu('govde', [.28, .08, .18], P.grafit, [0, yuk - .04, .09], SIFIR, .02);
    t.kutu('detay', [.045, yuk * .74, .012], P.grafit, [0, yuk / 2, .146]);
    t.kutu('isik', [.016, yuk * .7, .006], vurgu, [0, yuk / 2, .152]);
    for (let y = .6; y < yuk - .3; y += .65) t.kutu('detay', [.225, .025, .16], P.grafitAcik, [0, y, .08], SIFIR, .008);
  });
}

/* ---------- ek eşyalar ---------- */

// Araştırma odası: yıldız haritası masası — haritalı yuvarlak masa üstü, üstünde halkalı holografik küre.
export function yildizHaritasiMasasi({ vurgu = P.cyan } = {}) {
  return kit('yildizHaritasiMasasi', { vurgu }, (t) => {
    const doku = dokuAl(`yildizHaritasi|${vurgu}`, 512, 512, (x) => {
      const r = tohum(23);
      x.fillStyle = '#0a1226';
      x.fillRect(0, 0, 512, 512);
      x.strokeStyle = vurgu;
      x.globalAlpha = .3;
      x.lineWidth = 1.5;
      for (const yr of [60, 120, 180, 240]) {
        x.beginPath();
        x.arc(256, 256, yr, 0, Math.PI * 2);
        x.stroke();
      }
      for (let i = 0; i < 12; i++) {
        x.beginPath();
        x.moveTo(256, 256);
        x.lineTo(256 + Math.cos(i * Math.PI / 6) * 250, 256 + Math.sin(i * Math.PI / 6) * 250);
        x.stroke();
      }
      x.globalAlpha = 1;
      for (let i = 0; i < 160; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * 240;
        x.fillStyle = r() > .9 ? P.altin : '#dfe9ff';
        x.fillRect(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, r() > .85 ? 3 : 2, r() > .85 ? 3 : 2);
      }
      x.strokeStyle = vurgu;
      x.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const a0 = r() * Math.PI * 2;
        const d0 = 70 + r() * 150;
        x.beginPath();
        let a = a0;
        let d = d0;
        x.moveTo(256 + Math.cos(a) * d, 256 + Math.sin(a) * d);
        for (let n = 0; n < 4; n++) {
          a += (r() - .4) * .35;
          d = sinirla(d + (r() - .5) * 60, 40, 235);
          x.lineTo(256 + Math.cos(a) * d, 256 + Math.sin(a) * d);
        }
        x.stroke();
      }
    });
    t.silindir('govde', .5, .06, P.grafit, [0, .03, 0], SIFIR, 28);
    t.silindir('govde', .14, .64, P.panelGolge, [0, .38, 0], SIFIR, 20);
    t.silindir('govde', .78, .08, P.panel, [0, .82, 0], SIFIR, 36);
    t.halka('detay', .78, .03, P.grafit, [0, .82, 0], [Math.PI / 2, 0, 0]);
    t.ekran(`yildizHaritasi|${vurgu}`, doku, [1.42, 1.42], [0, .862, 0], [-Math.PI / 2, 0, 0], null, true);
    // Yayıcı ve halkalı holografik küre (üç dik halka).
    t.silindir('detay', .18, .03, P.grafit, [0, .88, 0], SIFIR, 20);
    t.halka('isik', .2, .008, vurgu, [0, .897, 0], [Math.PI / 2, 0, 0]);
    t.halka('isik', .27, .008, vurgu, [0, 1.25, 0], [Math.PI / 2, 0, 0]);
    t.halka('isik', .27, .008, vurgu, [0, 1.25, 0], [0, 0, 0]);
    t.halka('isik', .27, .008, vurgu, [0, 1.25, 0], [0, Math.PI / 2, 0]);
    t.kure('isik', .05, P.altin, [0, 1.25, 0]);
    t.kure('isik', .032, vurgu, [.27, 1.25, 0]);
    t.kure('isik', .026, P.turuncu, [0, 1.25 + .27, 0]);
  });
}

// Veri odası: soğutma ünitesi — dönen pervaneli ızgara, tepede soğutucu borular. Arka yüz z = 0. userData.guncelle(t, hareket) pervaneyi döndürür.
export function sogutmaUnitesi({ vurgu = P.cyan } = {}) {
  const g = kit('sogutmaUnitesi', { vurgu }, (t) => {
    const cx = 0;
    const cy = 1.0;
    const fz = .725;
    t.pervaneMerkez = [cx, cy, fz];
    t.kutu('govde', [1.2, 1.6, .7], P.panel, [0, .8, .35], SIFIR, .05);
    t.kutu('govde', [1.24, .1, .74], P.grafit, [0, .05, .37], SIFIR, .02);
    t.kutu('govde', [1.24, .06, .74], P.grafitAcik, [0, 1.63, .37], SIFIR, .02);
    // Üst ızgara yarıkları.
    for (let i = 0; i < 8; i++) t.kutu('detay', [1.0, .012, .03], P.grafit, [0, 1.668, .2 + i * .06]);
    // Kapı çizgisi, alt yarıklar.
    t.kutu('detay', [1.1, .012, .01], P.grafitAcik, [0, .5, .705]);
    for (let i = 0; i < 6; i++) t.kutu('detay', [.5, .016, .01], P.grafit, [-.3, .12 + i * .05, .705]);
    // Fan yuvası ve ızgara.
    t.silindir('detay', .44, .02, P.grafit, [cx, cy, .71], [Math.PI / 2, 0, 0], 28);
    t.halka('detay', .44, .02, P.metal, [cx, cy, .722]);
    t.halka('detay', .36, .008, P.metal, [cx, cy, .748]);
    t.halka('detay', .24, .008, P.metal, [cx, cy, .748]);
    t.halka('detay', .12, .008, P.metal, [cx, cy, .748]);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      t.boru('detay', .006, P.metal, [cx, cy, .748], [cx + Math.cos(a) * .44, cy + Math.sin(a) * .44, .748], 6);
    }
    // Durum ışıkları.
    [P.yesil, vurgu, P.turuncu].forEach((renk, i) => t.kutu('isik', [.04, .02, .01], renk, [.4, 1.43 - i * .05, .705]));
    t.kutu('isik', [.6, .018, .01], vurgu, [-.2, 1.43, .705]);
    // Tepede iki soğutucu boru: yukarı, dirsek, arkaya (duvara).
    for (const [x, renk] of [[-.4, vurgu], [-.22, P.turuncu]]) {
      t.boru('detay', .04, P.panelGolge, [x, 1.66, .12], [x, 2.3, .12]);
      t.kure('detay', .048, P.panelGolge, [x, 2.3, .12]);
      t.boru('detay', .04, P.panelGolge, [x, 2.3, .12], [x, 2.3, 0]);
      t.silindir('detay', .05, .07, renk, [x, 1.95, .12]);
      t.silindir('detay', .05, .07, renk, [x, 2.15, .12]);
    }
    // Pervane (ayrı mesh, merkezinde döner): 7 kanat ve göbek.
    const kanat = 7;
    for (let i = 0; i < kanat; i++) {
      const a = (i / kanat) * Math.PI * 2;
      t.kutu('pervane', [.2, .075, .01], P.panelGolge, [cx + Math.cos(a) * .17, cy + Math.sin(a) * .17, fz], [.45, 0, a, 'ZXY']);
    }
    t.silindir('pervane', .06, .04, P.turuncu, [cx, cy, fz], [Math.PI / 2, 0, 0], 14);
  });
  const pervane = g.getObjectByName('pervane');
  g.userData.guncelle = (zaman, hareket = 1) => {
    pervane.rotation.z = -zaman * 4 * hareket;
  };
  return g;
}

// Posta odası: ayırıcı bant — kayan şeritli bant, kolilar, ayırıcı portal ve çıkış oluğu. Merkez orijinde, uzunluk x yönünde.
export function ayirmaBandi({ uzunluk = 2.6, vurgu = P.cyan } = {}) {
  const anahtar = `bant|${uzunluk}`;
  const g = kit('ayirmaBandi', { uzunluk, vurgu }, (t) => {
    const yar = uzunluk / 2;
    const doku = dokuAl(anahtar, 128, 64, (x, w, h) => {
      x.fillStyle = '#20262f';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#2f3744';
      for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 2, 0, 3, h);
    }, (d) => {
      d.wrapS = THREE.RepeatWrapping;
      d.repeat.set(Math.max(1, (uzunluk - .12) / .25), 1);
    });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) t.kutu('detay', [.06, .68, .06], P.grafit, [sx * (yar - .2), .34, sz * .26]);
    }
    t.kutu('detay', [uzunluk - .5, .04, .04], P.grafit, [0, .3, .26]);
    t.kutu('detay', [uzunluk - .5, .04, .04], P.grafit, [0, .3, -.26]);
    for (const sz of [-1, 1]) t.kutu('govde', [uzunluk, .1, .05], P.panelGolge, [0, .72, sz * .31], SIFIR, .012);
    t.kutu('govde', [uzunluk - .1, .03, .52], P.grafit, [0, .75, 0]);
    for (const sx of [-1, 1]) t.silindir('detay', .065, .56, P.metal, [sx * (yar - .03), .7, 0], [Math.PI / 2, 0, 0], 14);
    t.ekran(anahtar, doku, [uzunluk - .12, .5], [0, .767, 0], [-Math.PI / 2, 0, 0]);
    t.kutu('isik', [uzunluk - .3, .012, .006], vurgu, [0, .72, .337]);
    // Koliler: farklı boyda, bantlı.
    const koliler = [[-.85, .3, .16, .26, P.panelGolge], [-.35, .24, .22, .22, P.turuncu], [.1, .32, .14, .3, P.panel], [.62, .22, .2, .2, P.altin]];
    for (const [x, w, h, d, renk] of koliler) {
      t.kutu('detay', [w, h, d], renk, [x, .765 + h / 2, 0], SIFIR, .012);
      t.kutu('detay', [.04, h + .004, d + .004], P.grafitAcik, [x, .765 + h / 2, 0]);
    }
    // Ayırıcı portal: iki dikme, üst kiriş, kolu ve ışık.
    const px = .95;
    for (const sz of [-1, 1]) t.kutu('detay', [.05, .46, .05], P.grafit, [px, 1.0, sz * .31]);
    t.kutu('detay', [.07, .07, .72], P.grafitAcik, [px, 1.26, 0], SIFIR, .015);
    t.boru('detay', .015, P.metal, [px, 1.26, .1], [px, 1.0, .1], 8);
    t.kutu('detay', [.03, .22, .26], P.turuncu, [px, .9, .13], SIFIR, .008);
    t.kure('isik', .022, P.yesil, [px, 1.32, -.2]);
    // Çıkış oluğu.
    t.kutu('detay', [.48, .025, .52], P.panelGolge, [yar + .2, .6, 0], [0, 0, -.45]);
    for (const sz of [-1, 1]) t.kutu('detay', [.48, .07, .025], P.panelGolge, [yar + .2, .64, sz * .27], [0, 0, -.45]);
  });
  const doku = dokuOnbellek.get(anahtar);
  g.userData.guncelle = (zaman, hareket = 1) => {
    doku.offset.x = (zaman * .12 * hareket) % 1;
  };
  return g;
}

// Sunucu dolabı: ön yüzde 4 karelik LED atlası; kareler doku kaydırılarak değişir (kare başına nesne üretilmez).
const ledDokulari = [];
function sunucuLedDokusu(varyant) {
  return dokuAl(`sunucuLed|${varyant}`, 384, 192, (x, G, Y) => {
    const r = tohum(41 + varyant * 17);
    for (let k = 0; k < 4; k++) {
      const bx = k * 96;
      x.fillStyle = '#0b1220';
      x.fillRect(bx, 0, 96, Y);
      for (let s = 0; s < 6; s++) {
        const y0 = 5 + s * 31;
        x.fillStyle = '#16202f';
        x.fillRect(bx + 4, y0, 88, 27);
        x.fillStyle = '#243247';
        for (let c = 0; c < 6; c++) x.fillRect(bx + 8 + c * 13, y0 + 4, 10, 8);
        for (let c = 0; c < 8; c++) {
          const sans = r();
          x.fillStyle = sans > .95 ? P.turuncu : sans > .55 ? P.yesil : sans > .3 ? P.cyan : '#1d2a3c';
          x.fillRect(bx + 8 + c * 10, y0 + 18, 5, 4);
        }
      }
    }
  }, (d) => ledDokulari.push({ doku: d, varyant, kare: 0 }));
}

// Sunucu dolabı: arka yüz z = 0 (duvara yaslanır), genişlik .9, derinlik .7, yükseklik 2.0.
export function sunucuDolabi({ vurgu = P.cyan, varyant = 0 } = {}) {
  varyant = ((Math.round(varyant) % 3) + 3) % 3;
  return kit('sunucuDolabi', { vurgu, varyant }, (t) => {
    const doku = sunucuLedDokusu(varyant);
    t.kutu('govde', [.9, 1.84, .7], P.grafit, [0, .98, .35], SIFIR, .03);
    t.kutu('detay', [.94, .1, .74], P.grafitAcik, [0, .05, .37], SIFIR, .015);
    t.kutu('govde', [.94, .07, .74], P.panelGolge, [0, 1.955, .37], SIFIR, .02);
    // Ön kapı çerçevesi ve ekran.
    t.kutu('detay', [.78, .03, .02], P.metal, [0, .25, .712]);
    t.kutu('detay', [.78, .03, .02], P.metal, [0, 1.75, .712]);
    for (const x of [-.39, .39]) t.kutu('detay', [.03, 1.5, .02], P.metal, [x, 1.0, .712]);
    t.ekran(`sunucuLed|${varyant}`, doku, [.72, 1.44], [0, 1.0, .716], SIFIR, [0, 0, .25, 1]);
    t.kutu('isik', [.5, .02, .01], vurgu, [0, 1.84, .712]);
    t.kutu('isik', [.04, .02, .01], varyant === 1 ? P.turuncu : P.yesil, [.32, .17, .712]);
    // Tepede iki kablo: yukarı, arkaya (duvara).
    for (const x of [-.2, .2]) {
      t.boru('detay', .018, x < 0 ? vurgu : P.grafitAcik, [x, 1.99, .4], [x, 2.3, .4]);
      t.boru('detay', .018, x < 0 ? vurgu : P.grafitAcik, [x, 2.3, .4], [x, 2.3, 0]);
    }
  });
}

export function sunucuLedGuncelle(zaman, hareket = 1) {
  for (const l of ledDokulari) {
    const kare = Math.floor(zaman * 1.5 * hareket + l.varyant * 1.7) & 3;
    if (kare !== l.kare) {
      l.kare = kare;
      l.doku.offset.x = kare * .25;
    }
  }
}

// Bir eşyanın varsa animasyonunu sürer (dekor.js sonra bağlar): grup.userData.guncelle(t, hareket).
export function mobilyaGuncelle(grup, zaman, hareket = 1) {
  if (grup.userData.guncelle) grup.userData.guncelle(zaman, hareket);
}

// Aynı yayın kartında küçük resim dar görünümde başlığın üstüne taşınır.
function provaKarti(c, sol, gen, dar) {
  c.save();
  c.translate(sol, 0);
  c.fillStyle = P.panelGolge;
  c.fillRect(0, 0, gen, 200);
  c.fillStyle = P.grafit;
  c.fillRect(0, 0, gen, 24);
  c.fillStyle = P.panel;
  c.fillRect(10, 8, 18, 8);
  c.fillRect(gen - 25, 10, 15, 3);

  const resimGen = dar ? gen - 20 : 132;
  const resimYuk = dar ? 62 : 150;
  c.save();
  c.translate(10, 34);
  c.scale(resimGen, resimYuk);
  c.beginPath();
  c.rect(0, 0, 1, 1);
  c.clip();
  c.fillStyle = '#526778';
  c.fillRect(0, 0, 1, 1);
  c.fillStyle = P.panel;
  c.beginPath();
  c.ellipse(.69, .31, 16 / resimGen, 16 / resimYuk, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = P.grafit;
  c.beginPath();
  c.moveTo(0, .92);
  c.lineTo(.43, .41);
  c.lineTo(.72, .72);
  c.lineTo(1, .58);
  c.lineTo(1, 1);
  c.lineTo(0, 1);
  c.fill();
  c.restore();

  const metinX = dar ? 10 : 156;
  const metinY = dar ? 115 : 73;
  c.fillStyle = P.grafit;
  c.font = 'bold 19px sans-serif';
  c.fillText('Ay Atlası', metinX, metinY);
  c.fillStyle = P.grafitAcik;
  c.fillRect(metinX, metinY + 12, dar ? 101 : 142, 4);
  c.fillRect(metinX, metinY + 22, dar ? 76 : 106, 4);
  c.fillStyle = P.grafit;
  c.fillRect(metinX, 159, 62, 25);
  c.fillStyle = P.panel;
  c.font = 'bold 12px sans-serif';
  c.fillText('İncele', metinX + 12, 176);
  c.restore();
}

function provaYuzeyi(t, dar, olcu, konum, donus) {
  const anahtar = 'arayuzProvaAtlas';
  const doku = dokuAl(anahtar, 512, 256, (c) => {
    provaKarti(c, 4, 128, true);
    provaKarti(c, 148, 348, false);
  });
  // Bu atlasa özel malzeme masada ve duvarda aynı pozlamayı kullanır.
  ekranMalzemesi(anahtar, doku).toneMapped = true;
  const uv = bolge(512, 256, dar ? 5 : 149, 1, dar ? 126 : 346, 198);
  t.ekran(anahtar, doku, olcu, konum, donus, uv);
}

export function arayuzProvaMasasi({ vurgu = '#e6e04a' } = {}) {
  return kit('arayuzProvaMasasi', { vurgu }, (t) => {
    t.kutu('govde', [1.20, .09, .82], P.grafitAcik, [0, .045, 0], SIFIR, .04);
    // Kot hattı: tabla üstü 1,09 (≈ 74 cm); taşıyıcı gövde .24 uzar, tabla ve yüzeyler aynı kadar yükselir.
    t.prizma('govde', .64, [[-.30, .08], [.29, .08], [.16, .95], [-.16, .95]], P.panelGolge);
    // Sağ ön köşedeki kesim yaklaşma tarafını, ince pah tablanın üst kenarını tarif eder.
    const hat = new THREE.Shape();
    hat.moveTo(-1.30, .62);
    hat.lineTo(1.30, .62);
    hat.lineTo(1.30, -.35);
    hat.lineTo(1.03, -.62);
    hat.lineTo(-1.22, -.62);
    hat.lineTo(-1.30, -.54);
    hat.closePath();
    const tabla = new THREE.ExtrudeGeometry(hat, {
      depth: .09, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 1,
    });
    t._ekle('govde', tabla, P.panel, matris([0, .95, 0], [-Math.PI / 2, 0, 0]));
    tabla.dispose();
    const yatay = [-Math.PI / 2, 0, 0];
    t.kutu('detay', [2.34, .02, 1.01], P.grafit, [-.02, 1.072, -.025], SIFIR, .009);
    provaYuzeyi(t, true, [.56, .89], [-.85, 1.085, -.025], yatay);
    provaYuzeyi(t, false, [1.55, .89], [.33, 1.085, -.025], yatay);
    t.kutu('detay', [.065, .024, .20], vurgu, [-.50, 1.078, .49]);
  });
}

export function provaEkrani() {
  return kit('provaEkrani', {}, (t) => {
    t.kutu('detay', [.31, .70, .12], P.panelGolge, [-1, 1.22, .06], SIFIR, .03);
    const dirsek = [-.76, 1.48, .48];
    t.boru('detay', .085, P.grafitAcik, [-1, 1.28, .09], dirsek);
    t.boru('detay', .09, P.metal, dirsek, [.12, 1.63, .66]);
    t.silindir('detay', .13, .20, P.panel, dirsek, [Math.PI / 2, 0, 0]);
    const donus = [0, -.42, 0];
    t.kutu('detay', [1.90, 1.14, .13], P.panelGolge, [.12, 1.66, .72], donus, .045);
    // Ön yüzün ofseti de kolun içeri çevirdiği ekran normali boyunca alınır.
    provaYuzeyi(t, false, [1.78, 1.02],
      [.12 + Math.sin(donus[1]) * .068, 1.66, .72 + Math.cos(donus[1]) * .068], donus);
  });
}

export function ekranDenemeRafi() {
  const g = kit('ekranDenemeRafi', {}, (t) => {
    // İki kızak arasındaki alt raf açık kalır; üç cihaz aynı görüş hattındadır.
    for (const x of [-1.04, 1.04]) {
      t.prizma('govde', .12, [[-.33, 0], [.33, 0], [.25, .45], [-.26, .45]], P.grafitAcik, [x, 0, 0]);
    }
    t.kutu('govde', [2.08, .05, .45], P.panelGolge, [0, .16, -.05]);
    t.kutu('govde', [2.54, .08, .84], P.panelGolge, [0, .48, 0], SIFIR, .025);

    const cihazlar = [
      { x: -.98, gen: .24, yuk: .40, egim: -.38, dar: true },
      { x: -.37, gen: .61, yuk: .43, egim: -.52, dar: false },
      { x: .66, gen: .94, yuk: .51, egim: -.56, dar: false },
    ];
    for (const { x, gen, yuk, egim, dar } of cihazlar) {
      // Alt kenar menteşe hattında; kart, kasanın ön yüzünden normal boyunca ayrılır.
      const cos = Math.cos(egim);
      const sin = Math.sin(egim);
      const y = .55 + yuk / 2 * cos;
      const z = -.04 + yuk / 2 * sin;
      const donus = [egim, 0, 0];
      t.kutu('detay', [gen, yuk, .034], P.grafit, [x, y, z], donus, .015);
      provaYuzeyi(t, dar, [gen - .034, yuk - .04], [x, y - .018 * sin, z + .018 * cos], donus);
    }
    for (const [x, gen] of [[-.98, .27], [-.37, .45]]) {
      t.prizma('detay', gen, [[-.16, .52], [.03, .52], [.03, .55], [-.09, .58]], P.grafitAcik, [x, 0, 0]);
    }
    t.kutu('detay', [.95, .03, .41], P.metal, [.66, .535, .145], SIFIR, .014);
    for (let i = 0; i < 3; i++) {
      t.kutu('detay', [.76, .006, .027], P.grafitAcik, [.66, .553, .025 + i * .046]);
    }
    t.kutu('detay', [.24, .006, .088], P.panelGolge, [.66, .553, .247]);
  });
  // Kot hattı: cihaz üstü 0,99 → 1,00; grup 1 cm yükselir, esnemez.
  g.children.forEach((m) => { m.position.y += .01; });
  return g;
}

export function paletPanosu({ vurgu = '#e6e04a' } = {}) {
  return kit('paletPanosu', { vurgu }, (t) => {
    const anahtar = 'baskiProva|' + vurgu;
    const doku = dokuAl(anahtar, 512, 224, (c, w, h) => {
      c.fillStyle = P.grafitAcik;
      c.fillRect(0, 0, w, h);
      c.fillStyle = P.panelGolge;
      c.fillRect(12, 12, 244, 200);
      // Üst harf çizgisi, x yüksekliği ve taban çizgisi basılı numunenin parçasıdır.
      c.fillStyle = P.metal;
      for (const y of [60, 91, 165]) c.fillRect(25, y, 218, 1);
      c.fillStyle = P.grafit;
      c.font = 'bold 146px Georgia, serif';
      c.fillText('Aa', 33, 165);
      for (const [i, renk] of [P.panel, P.guverte, P.metal, vurgu].entries()) {
        const y = 31 + 45 * i;
        c.fillStyle = P.guverte;
        c.fillRect(280, y + 12, 12, 2);
        c.fillStyle = renk;
        c.fillRect(303, y, 169, 24);
      }
    });
    // Bu atlas duvarda baskıdır; kitin dokulu düzlemi mat yüzey malzemesini paylaşır.
    onbellekten(ekranMalzemeOnbellek, anahtar, () => new THREE.MeshStandardMaterial({
      map: doku, roughness: .96, metalness: 0,
    }));
    t.kutu('detay', [1.80, .82, .06], P.grafit, [0, 0, 0], SIFIR, .023);
    t.ekran(anahtar, doku, [1.75, .766], [0, 0, .031]);
  });
}

// Atölye: beslemenin çıkış rakoru, vanalı hattın üst ucuyla aynı eksendedir.
export function servisBeslemesi() {
  return kit('servisBeslemesi', {}, (t) => {
    t.kutu('detay', [1.52, .74, .32], P.guverte, [0, .43, .16], SIFIR, .055);
    t.kutu('detay', [1.42, .62, .04], P.grafit, [0, .43, .33], SIFIR, .02);
    t.kutu('detay', [1.04, .57, .09], P.panel, [-.16, .43, .36], SIFIR, .035);
    // Kapaktaki parmak oyuğu, sağında iki sigortanın açıkta kalan uçları.
    t.kutu('detay', [.38, .13, .02], P.grafitAcik, [-.25, .37, .407], SIFIR, .016);
    t.kutu('detay', [.28, .045, .046], P.guverte, [-.25, .40, .423], SIFIR, .015);
    for (const x of [.45, .60]) {
      t.kutu('detay', [.12, .39, .06], P.panelGolge, [x, .43, .36], SIFIR, .017);
      t.kutu('detay', [.102, .13, .09], P.grafitAcik, [x, .42, .402], [-.28, 0, 0], .014);
    }
    t.silindir('detay', .115, .12, P.grafitAcik, [0, .06, .20], SIFIR, 8);
  });
}

export function ayarHatti() {
  return kit('ayarHatti', {}, (t) => {
    const dirsek = [0, .90, .20];
    t.boru('detay', .076, P.metal, dirsek, [0, 1.64, .20], 16);
    t.kure('detay', .079, P.metal, dirsek);
    t.boru('detay', .076, P.metal, dirsek, [-1.10, .90, .20], 16);
    t.silindir('detay', .11, .10, P.grafitAcik, [-1.03, .90, .20], [0, 0, Math.PI / 2], 8);
    t.kutu('detay', [.22, .14, .20], P.guverte, [0, 1.28, .10], SIFIR, .016);
    t.silindir('detay', .091, .078, P.grafitAcik, [0, 1.28, .20]);
    const oneDogru = [Math.PI / 2, 0, 0];
    t.silindir('detay', .14, .30, P.guverte, [-.42, .90, .27], oneDogru, 12);
    t.halka('detay', .16, .032, P.grafitAcik, [-.42, .90, .44]);
    t.kutu('detay', [.32, .052, .054], P.panelGolge, [-.42, .90, .44], [0, 0, .48], .014);
    t.silindir('detay', .048, .032, P.metal, [-.42, .90, .474], oneDogru, 8);
  });
}

export function ayarKonsolu({ vurgu = '#ffb74d' } = {}) {
  return kit('ayarKonsolu', { vurgu }, (t) => {
    // Kızaklı kaide ile öne taşan eğimli başlık arasındaki girinti diz boşluğu bırakır.
    t.kutu('govde', [1.58, .09, .64], P.grafitAcik, [0, .045, .34], SIFIR, .036);
    t.prizma('govde', 1.30, [[.08, .09], [.59, .09], [.40, .72], [.10, .72]], P.panelGolge);
    t.prizma('govde', 1.88, [[.01, .69], [.65, .69], [.71, .76], [.71, .84],
      [.05, 1.32], [.01, 1.28]], P.panel);
    t.kutu('detay', [1.15, .058, .04], P.grafitAcik, [0, .28, .533], [-.29, 0, 0]);

    // Kadran ve ayar tamburu aynı eğik düzlemdedir. İbre hedef çentiğine bakar.
    const egim = -Math.atan2(.66, .48);
    const yuz = [egim, 0, 0];
    const y = 1.08;
    const z = .38;
    const nokta = (x, yukari, dis) => [x, y + yukari * Math.cos(egim) - dis * Math.sin(egim),
      z + yukari * Math.sin(egim) + dis * Math.cos(egim)];
    t.kutu('detay', [1.71, .76, .032], P.grafitAcik, nokta(0, 0, .018), yuz, .016);
    const eksen = [egim + Math.PI / 2, 0, 0];
    t.silindir('detay', .32, .034, P.metal, nokta(-.39, 0, .048), eksen, 40);
    t.silindir('detay', .287, .016, P.panel, nokta(-.39, 0, .073), eksen, 40);
    for (let i = -3; i <= 3; i++) {
      const aci = i * Math.PI / 6;
      const konum = nokta(-.39 + .239 * Math.sin(aci), .239 * Math.cos(aci), .087);
      t.kutu('detay', [.020, .055, .008], P.grafitAcik, konum, [egim, 0, -aci]);
    }
    const aci = Math.PI / 3;
    t.kutu('isik', [.054, .085, .014], vurgu,
      nokta(-.39 + .260 * Math.sin(aci), .260 * Math.cos(aci), .096), [egim, 0, -aci]);
    t.kutu('detay', [.025, .205, .015], P.grafit, nokta(-.39 + .099 * Math.sin(aci),
      .099 * Math.cos(aci), .097), [egim, 0, -aci]);
    t.silindir('detay', .046, .022, P.grafit, nokta(-.39, 0, .105), eksen);
    t.silindir('detay', .225, .048, P.guverte, nokta(.42, -.02, .057), eksen, 24);
    t.silindir('detay', .171, .125, P.grafit, nokta(.42, -.02, .135), eksen, 12);
    t.kutu('detay', [.068, .27, .035], vurgu, nokta(.42, -.02, .204), [egim, 0, -aci], .016);
    // Başparmağın bastığı uçta boya dar bir şerit halinde metale kadar açılmış.
    t.kutu('detay', [.048, .046, .008], P.metal,
      nokta(.42 + .099 * Math.sin(aci), -.02 + .099 * Math.cos(aci), .223), [egim, 0, -aci]);
  });
}

export function kumpasPanosu() {
  return kit('kumpasPanosu', {}, (t) => {
    t.kutu('detay', [1.44, 1.02, .08], P.panelGolge, [0, 0, 0], SIFIR, .034);
    t.kutu('detay', [1.32, .84, .027], P.grafitAcik, [0, 0, .051], SIFIR, .014);
    // Yatay kumpas: sabit ve kayan çene numunenin dış çapını karşılar.
    for (const x of [-.36, .39]) {
      t.kutu('detay', [.055, .05, .10], P.guverte, [x, .103, .104]);
    }
    t.kutu('detay', [1.12, .075, .055], P.metal, [0, .16, .109]);
    for (const x of [-.47, -.13]) {
      t.kutu('detay', [.085, .32, .072], P.panel, [x, .055, .116], SIFIR, .014);
    }
    t.kutu('detay', [.27, .14, .052], P.guverte, [-.12, .16, .158], SIFIR, .018);
    t.halka('detay', .108, .020, P.panelGolge, [-.30, -.055, .102]);
    t.kutu('detay', [.76, .045, .105], P.metal, [-.04, -.27, .095]);
  });
}

export function parcaArabasi() {
  return kit('parcaArabasi', {}, (t) => {
    // İki açık gözden birinde burçlar, diğerinde mil numuneleri taşınır.
    for (const x of [-.76, .76]) {
      for (const z of [-.28, .28]) {
        t.silindir('detay', .105, .094, P.grafitAcik, [x, .105, z], [0, 0, Math.PI / 2]);
      }
    }
    // Kot hattı: üst 0,79 → 1,00. Gövde .21 yükselir (tekerler aynı), üstündeki tabla ve numuneler aynı kadar taşınır.
    const K = .21;
    t.kutu('detay', [1.80, .37 + K, .80], P.panelGolge, [0, .375 + K / 2, 0], SIFIR, .04);
    t.kutu('detay', [1.57, .23, .036], P.guverte, [0, .38 + K / 2, .403], SIFIR, .017);
    t.kutu('detay', [.51, .058, .045], P.grafitAcik, [0, .425 + K / 2, .433], SIFIR, .016);
    t.kutu('detay', [1.90, .06, .89], P.grafitAcik, [0, .572 + K, 0], SIFIR, .024);
    t.kutu('detay', [1.88, .19, .06], P.panel, [0, .69 + K, -.405], SIFIR, .018);
    t.kutu('detay', [1.88, .09, .065], P.panel, [0, .644 + K, .405], SIFIR, .018);
    for (const x of [-.91, .05, .91]) {
      t.prizma('detay', .054, [[-.40, .60 + K], [.40, .60 + K], [.40, .69 + K], [-.15, .785 + K], [-.40, .785 + K]], P.panelGolge, [x, 0, 0]);
    }
    for (const [x, z] of [[-.66, -.13], [-.31, -.12], [-.51, .15]]) {
      t.halka('detay', .113, .042, P.guverte, [x, .645 + K, z], [Math.PI / 2, 0, 0]);
    }
    for (const z of [-.16, .08]) {
      t.boru('detay', .058, P.metal, [.19, .691 + K, z], [.76, .691 + K, z], 12);
      for (const x of [.24, .64]) {
        t.boru('detay', .089, P.guverte, [x, .691 + K, z], [x + .07, .691 + K, z], 12);
      }
    }
  });
}

// Minderli keson: masanın dış ucunda alçak çekmece. Üst kotu 0,63 (dünyada 0,74 = sandalye oturağı):
// turuncu minder misafir oturağı olarak da kullanılır. Ön yüz +z'ye bakar; taban merkezi orijindir.
export function minderliKeson() {
  return kit('minderliKeson', {}, (t) => {
    t.kutu('govde', [.56, .55, .64], P.panel, [0, .275, 0], SIFIR, .04);
    t.kutu('govde', [.54, .08, .62], P.turuncu, [0, .59, 0], SIFIR, .035);
    // Çekmece bölme çizgisi ve iki kulp.
    t.kutu('detay', [.46, .012, .01], P.panelGolge, [0, .29, .325]);
    for (const y of [.15, .43]) t.kutu('detay', [.16, .02, .02], P.grafit, [0, y, .33], SIFIR, .006);
    // Gölgede kalan grafit taban.
    t.kutu('detay', [.50, .05, .58], P.grafit, [0, .025, 0], SIFIR, .02);
  });
}

// Hidroponik raf: duvara yaslı, üç katta yeşil bitki ve her katın üstünde ışık şeridi (≤ 3 mesh, 1 gölge).
// Arka yüz z = 0, ön yüz +z; ölçü .9 × .3 × 1.6.
export function hidroponikRaf() {
  return kit('hidroponikRaf', {}, (t) => {
    for (const x of [-.43, .43]) t.kutu('govde', [.04, 1.6, .3], P.panelGolge, [x, .8, .15], SIFIR, .012);
    t.kutu('govde', [.82, 1.5, .02], P.grafitAcik, [0, .8, .01]);
    const raflar = [.1, .55, 1.0, 1.45];
    for (const y of raflar) t.kutu('govde', [.82, .03, .28], P.grafit, [0, y, .15], SIFIR, .008);
    const yesiller = ['#5fd8a2', '#3fae6e', '#7fd88f'];
    for (const [k, y] of raflar.slice(0, 3).entries()) {
      // Besleme tepsisi ve üç bitki öbeği.
      t.kutu('detay', [.74, .04, .22], P.metal, [0, y + .035, .15], SIFIR, .01);
      for (const [i, x] of [-.25, 0, .25].entries()) {
        const boy = .13 + ((i + k) % 3) * .03;
        t.kure('detay', boy, yesiller[(i + k) % 3], [x, y + .08 + boy * .6, .15], [1, 1.25, 1]);
      }
    }
    // Bir üst katın altındaki sıcak beyaz ışık şeridi (ışıktan etkilenmeyen malzeme, ışık nesnesi yok).
    for (const y of raflar.slice(1)) t.kutu('isik', [.74, .012, .05], '#ffe9d2', [0, y - .027, .22]);
  });
}

// Aynı kemer motifinin üç kapak etüdü: kesit, yakın kırpım ve tam görünüş.
function eskizBaskisi(c, sira) {
  const en = 192, boy = 288;
  c.save();
  c.translate(sira * en, 0);
  c.fillStyle = ['#e1e0d7', '#e9e5d9', '#f7f4e9'][sira];
  c.fillRect(0, 0, en, boy);
  const [merkez, taban, yaricap] = [[49, 215, 54], [140, 185, 94], [97, 180, 64]][sira];
  c.save();
  c.beginPath();
  c.rect(14, 18, 164, 220);
  c.clip();
  c.fillStyle = P.grafitAcik;
  c.beginPath();
  c.arc(merkez, taban - 40, yaricap, Math.PI, 2 * Math.PI);
  c.lineTo(merkez + yaricap, taban);
  c.lineTo(merkez + yaricap * .48, taban);
  c.arc(merkez, taban - 40, yaricap * .48, 0, Math.PI, true);
  c.lineTo(merkez - yaricap * .48, taban);
  c.lineTo(merkez - yaricap, taban);
  c.closePath();
  c.fill();
  // Pergelin ince yapım yayı ve kesit taraması, baskının kalem izlerini taşır.
  c.strokeStyle = '#858981';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(merkez, taban - 40, yaricap + 8, Math.PI - .2, 2 * Math.PI + .15);
  c.moveTo(8, taban + 1);
  c.lineTo(184, taban + 1);
  for (let x = merkez - yaricap; x < merkez + yaricap; x += 8) {
    c.moveTo(x, taban + 9);
    c.lineTo(x + 6, taban + 2);
  }
  c.stroke();
  c.restore();
  c.fillStyle = P.grafit;
  c.fillRect(16, 244, [48, 82, 104][sira], 7);
  c.fillStyle = P.metal;
  c.fillRect(16, 258, 54, 3);
  c.restore();
}

export function eskizYelpazesi({ vurgu = '#f48fb1' } = {}) {
  return kit('eskizYelpazesi', { vurgu }, (t) => {
    const anahtar = 'kemerEskizleri';
    const doku = dokuAl(anahtar, 576, 288, (c) => {
      for (let i = 0; i < 3; i++) eskizBaskisi(c, i);
    });
    onbellekten(ekranMalzemeOnbellek, anahtar, () => new THREE.MeshStandardMaterial({
      map: doku, roughness: 1, metalness: 0,
    }));
    t.kutu('detay', [1.54, .11, .06], P.metal, [0, .12, 0], SIFIR, .018);
    const yapraklar = [[-.60, -.05, .46], [.60, -.04, -.43], [0, .05, .035]];
    yapraklar.forEach(([x, y, aci], i) => {
      const donus = [0, 0, aci];
      const z = .043 + i * .022;
      t.kutu('detay', [.87, 1.38, .018], P.guverte, [x, y, z], donus);
      t.ekran(anahtar, doku, [.865, 1.375], [x, y, z + .010], donus,
        bolge(576, 288, i * 192 + 1, 1, 190, 286));
    });
    // Ön yaprağın ağzına katlanmış pembe çene ve metal tel tutamak.
    t.kutu('detay', [.34, .15, .071], vurgu, [-.024, .688, .112], [0, 0, .035], .018);
    for (const x of [-.093, .045]) {
      t.boru('detay', .015, P.grafitAcik, [x, .71, .152], [x, .85, .113]);
    }
    t.boru('detay', .015, P.grafitAcik, [-.093, .85, .113], [.045, .85, .113]);
  });
}

export function planAkisPanosu() {
  return kit('planAkisPanosu', {}, (t) => {
    const anahtar = 'planAkisPaftasi';
    const doku = dokuAl(anahtar, 340, 240, (c) => {
      c.fillStyle = '#e9e5d9';
      c.fillRect(0, 0, 340, 240);
      // Katlanmış paftada sıra üst soldan başlar, alt sırada sola döner.
      c.strokeStyle = P.grafitAcik;
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(92, 64);
      c.lineTo(248, 64);
      c.lineTo(248, 176);
      c.lineTo(92, 176);
      c.stroke();
      c.font = 'bold 40px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      [[92, 64], [248, 64], [248, 176], [92, 176]].forEach(([x, y], i) => {
        c.fillStyle = '#faf7ed';
        c.fillRect(x - 44, y - 31, 88, 62);
        c.lineWidth = 4;
        c.strokeRect(x - 44, y - 31, 88, 62);
        c.fillStyle = P.grafit;
        c.fillText(String(i + 1), x, y + 2);
      });
      // Sayfa ayracı üçüncü adımın sağ üst köşesine katlanır.
      c.fillStyle = '#f48fb1';
      c.beginPath();
      c.moveTo(260, 145);
      c.lineTo(292, 145);
      c.lineTo(292, 177);
      c.closePath();
      c.fill();
    });
    onbellekten(ekranMalzemeOnbellek, anahtar, () => new THREE.MeshStandardMaterial({
      map: doku, roughness: 1, metalness: 0,
    }));
    t.kutu('detay', [1.7, 1.22, .06], P.grafitAcik, SIFIR, SIFIR, .018);
    t.ekran(anahtar, doku, [1.64, 1.16], [0, 0, .031]);
  });
}

export function paftaCekmecesi() {
  return kit('paftaCekmecesi', {}, (t) => {
    t.kutu('detay', [1.98, .12, .76], P.grafitAcik, [0, .06, 0], SIFIR, .025);
    t.kutu('detay', [2.16, .66, .88], P.panelGolge, [0, .44, 0], SIFIR, .045);
    for (const y of [.32, .60]) {
      t.kutu('detay', [1.99, .25, .045], P.panel, [0, y, .447], SIFIR, .019);
      t.kutu('detay', [.52, .053, .018], P.grafitAcik, [0, y + .035, .474]);
    }
    // Pafta rulosu iki yanağa oturur. Öne açılan kâğıtta bir plan kesiti görünür.
    for (const x of [-.96, .96]) {
      t.prizma('detay', .12, [[-.42, .75], [.43, .75], [.43, .82], [-.15, 1.17], [-.42, 1.17]],
        P.guverte, [x, 0, 0]);
    }
    const aci = .53;
    const egim = [aci, 0, 0];
    const kagit = '#ece9df';
    t.kutu('detay', [1.84, .045, .78], P.grafitAcik, [0, .94, .06], egim);
    t.kutu('detay', [1.54, .016, .75], kagit, [0, .972, .077], egim);
    t.silindir('detay', .15, 1.57, kagit, [0, 1.19, -.25], [0, 0, Math.PI / 2], 24);
    t.silindir('detay', .053, 1.94, P.grafitAcik, [0, 1.19, -.25], [0, 0, Math.PI / 2]);
    // Kalın kesilen duvar ve kapı boşluğu; çizgiler paftayla aynı eğimde.
    for (const [x, z, en, der] of [[0, -.15, 1.08, .026], [-.53, .02, .028, .34],
      [.53, .02, .028, .34], [-.34, .18, .41, .026], [.39, .18, .31, .026], [.07, -.07, .022, .17]]) {
      t.kutu('detay', [en, .004, der], P.grafitAcik,
        [x, .982 - z * Math.sin(aci), .083 + z * Math.cos(aci)], egim);
    }
  });
}

// İki kaset aynı atlası okur. Alt satırdaki tek sınır değişikliği sağda sınanır.
function incelemeDokusu(anahtar, vurgu) {
  return dokuAl(anahtar, 768, 192, (c) => {
    c.fillStyle = '#192833';
    c.fillRect(0, 0, 768, 192);
    for (const test of [false, true]) {
      const x = test ? 384 : 0;
      c.fillStyle = '#bed0db';
      c.font = 'bold 25px sans-serif';
      c.fillText(test ? 'SINIR TESTİ' : 'KOD FARKI', x + 20, 36);
      c.fillStyle = '#425461';
      c.fillRect(x + 20, 47, 344, 3);
      for (const yeni of [false, true]) {
        const y = yeni ? 144 : 85;
        if (yeni) {
          c.fillStyle = '#253e4e';
          c.fillRect(x + 12, y - 27, 360, 54);
        }
        c.strokeStyle = yeni ? vurgu : '#a7b4be';
        c.lineWidth = 6;
        c.lineCap = 'round';
        c.beginPath();
        if (test && yeni) {
          c.moveTo(x + 24, y);
          c.lineTo(x + 32, y + 8);
          c.lineTo(x + 49, y - 10);
        } else if (test) {
          c.moveTo(x + 27, y - 9);
          c.lineTo(x + 45, y + 9);
          c.moveTo(x + 45, y - 9);
          c.lineTo(x + 27, y + 9);
        } else {
          c.moveTo(x + 24, y);
          c.lineTo(x + 48, y);
          if (yeni) { c.moveTo(x + 36, y - 12); c.lineTo(x + 36, y + 12); }
        }
        c.stroke();
        c.fillStyle = c.strokeStyle;
        c.font = 'bold 39px monospace';
        c.fillText(test ? 'x = 8' : yeni ? 'x ≤ 8' : 'x < 8', x + 74, y + 13);
      }
    }
  });
}

export function incelemeModulu({ test = false, vurgu = '#4fc3f7' } = {}) {
  const g = kit('incelemeKaseti', {}, (t) => {
    // Duvar rayının iki dudağı eğimli kaseti taşır. Asılı parçalar gölge atmaz.
    t.kutu('detay', [1.98, .84, .26], P.grafitAcik, [0, 0, .13], SIFIR, .035);
    const egim = [-.24, 0, 0];
    t.kutu('detay', [2.20, 1.19, .16], P.panel, [0, 0, .27], egim, .058);
    t.kutu('detay', [2.02, .96, .035], P.grafit, [0, .055, .353], egim, .018);
    t.kutu('detay', [.62, .035, .023], P.grafitAcik, [0, -.46, .477], egim);
  });
  const anahtar = 'incelemeAtlasi|' + vurgu;
  const ekran = kit('incelemeYuzu', { test, vurgu }, (t) => {
    const doku = incelemeDokusu(anahtar, vurgu);
    onbellekten(ekranMalzemeOnbellek, anahtar, () => new THREE.MeshBasicMaterial({ map: doku, toneMapped: true }));
    t.ekran(anahtar, doku, [1.94, .88], [0, .061, .375], [-.24, 0, 0],
      bolge(768, 192, test ? 385 : 1, 1, 382, 190));
  });
  g.add(ekran);
  return g;
}

/* ---------- Gün Sonu: devir kasası ve alacakaranlık penceresi ---------- */

// Kasa kapağındaki künye: üç biten iş, ok ve yarına ayrılan tek iş.
function devirKunyesi(anahtar, vurgu) {
  return dokuAl(anahtar, 256, 64, (c) => {
    c.fillStyle = EKRAN_ZEMIN;
    c.fillRect(0, 0, 256, 64);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const x = 14 + i * 40;
      c.fillStyle = '#9fb0bf';
      c.fillRect(x, 17, 30, 30);
      c.strokeStyle = EKRAN_ZEMIN;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x + 7, 32);
      c.lineTo(x + 13, 39);
      c.lineTo(x + 24, 24);
      c.stroke();
    }
    // Ok, açık kalan işi yarının kutusuna taşır.
    c.strokeStyle = vurgu;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(144, 32);
    c.lineTo(190, 32);
    c.moveTo(180, 22);
    c.lineTo(192, 32);
    c.lineTo(180, 42);
    c.stroke();
    c.fillStyle = vurgu;
    c.fillRect(206, 15, 34, 34);
  });
}

// Alçak dosya kasası: alt gözde biten dosyalar, kademeli sürgü kapak, açık kalan ağızda yarının tek dosyası.
export function devirKasasi({ vurgu = '#b39ddb' } = {}) {
  return kit('devirKasasi', { vurgu }, (t) => {
    // Gövde: alt kasa, arka blok ve ağzı çeviren üç ince duvar.
    t.kutu('govde', [1.36, .08, .66], P.grafitAcik, [0, .04, 0], SIFIR, .02);
    t.kutu('govde', [1.50, .32, .80], P.panel, [0, .24, 0], SIFIR, .04);
    t.kutu('govde', [1.50, .18, .52], P.panel, [0, .49, -.14], SIFIR, .02);
    t.kutu('govde', [1.50, .18, .04], P.panel, [0, .49, .38]);
    for (const x of [-.73, .73]) t.kutu('govde', [.04, .18, .24], P.panel, [x, .49, .24]);
    // Sürgü kapak iki kademede kapanır: açık kabuktan griye, oradan karanlık ağza.
    t.kutu('govde', [1.54, .055, .44], P.panel, [0, .6475, -.20], SIFIR, .02);
    t.kutu('govde', [1.48, .04, .26], P.guverte, [0, .60, .01], SIFIR, .015);
    t.kutu('isik', [1.42, .02, .03], vurgu, [0, .622, .13]);
    // Kapağın kaydığı iki ray, ağzın yan duvarlarında görünür.
    for (const x of [-.73, .73]) t.kutu('detay', [.036, .012, .26], P.metal, [x, .586, .25]);

    // Ağzın karanlık içi ve yarına ayrılmış, açık duran tek dosya.
    t.kutu('detay', [1.42, .01, .24], P.grafit, [0, .405, .24]);
    const yaprak = (aci, en, boy, renk, kalin) => {
      t.kutu('detay', [en, boy, kalin], renk,
        [.22, .405 + boy / 2 * Math.cos(aci), .24 + boy / 2 * Math.sin(aci)], [aci, 0, 0]);
    };
    yaprak(-.10, .52, .44, P.panelGolge, .014);
    yaprak(.08, .46, .46, '#f2efe6', .006);
    yaprak(.34, .52, .36, P.panelGolge, .014);
    t.kutu('detay', [.15, .06, .018], vurgu,
      [.38, .405 + .46 * Math.cos(-.10), .24 + .46 * Math.sin(-.10)], [-.10, 0, 0]);

    // Ön yüzdeki sığ göz: biten dosyalar kapalı ve üst üste istiflenmiş.
    t.kutu('detay', [1.26, .22, .012], P.grafit, [0, .235, .403]);
    const istif = [P.guverte, '#ece9df', P.panelGolge, '#ece9df', P.guverte];
    istif.forEach((renk, i) => {
      const kayma = [.02, -.03, .01, -.015, .025][i];
      t.kutu('detay', [1.12 + kayma, .028, .03], renk, [kayma, .15 + i * .04, .41 + (i === 3 ? .012 : 0)]);
    });
    t.kutu('detay', [1.32, .028, .03], P.panelGolge, [0, .36, .41], SIFIR, .012);
    // Sağ yan yüzde gömme tutamak.
    t.kutu('detay', [.012, .05, .30], P.grafitAcik, [.756, .27, -.10]);

    t.ekran('devirKunyesi|' + vurgu, devirKunyesi('devirKunyesi|' + vurgu, vurgu),
      [.44, .11], [-.40, .676, -.20], [-Math.PI / 2, 0, 0]);
  });
}

// Pahlı dikdörtgen çizgisi (çerçeve dış hattı ya da deliği).
function pahliHat(hedef, w, h, p) {
  const x = w / 2;
  const y = h / 2;
  hedef.moveTo(-x + p, -y);
  hedef.lineTo(x - p, -y);
  hedef.lineTo(x, -y + p);
  hedef.lineTo(x, y - p);
  hedef.lineTo(x - p, y);
  hedef.lineTo(-x + p, y);
  hedef.lineTo(-x, y - p);
  hedef.lineTo(-x, -y + p);
  hedef.closePath();
  return hedef;
}

// Pencere görüntüsü: gezegenin gece yarısı soldan ilerler, güneş sağ ufukta batıyor.
function alacakaranlikDokusu(anahtar) {
  return dokuAl(anahtar, 640, 184, (c, w, h) => {
    const gok = c.createLinearGradient(0, 0, 0, h);
    gok.addColorStop(0, '#0a1124');
    gok.addColorStop(.5, '#1d2848');
    gok.addColorStop(1, '#5a5c80');
    c.fillStyle = gok;
    c.fillRect(0, 0, w, h);
    const r = tohum(19);
    c.fillStyle = '#e8ecf1';
    for (let i = 0; i < 46; i++) {
      c.globalAlpha = .25 + r() * .6;
      c.fillRect(r() * w, r() * h * .55, 1.6, 1.6);
    }
    c.globalAlpha = 1;
    const mx = w * .58;
    const my = h * 3.35;
    const R = h * 2.78;
    // Ufuk üstündeki ince hava katmanı.
    const hale = c.createRadialGradient(mx, my, R, mx, my, R + 26);
    hale.addColorStop(0, 'rgba(150,200,240,.55)');
    hale.addColorStop(1, 'rgba(150,200,240,0)');
    c.fillStyle = hale;
    c.beginPath();
    c.arc(mx, my, R + 26, 0, Math.PI * 2);
    c.fill();
    const yer = c.createLinearGradient(0, 0, w, 0);
    yer.addColorStop(0, '#0c1322');
    yer.addColorStop(.6, '#152238');
    yer.addColorStop(.86, '#3b5c7d');
    yer.addColorStop(1, '#5d86a8');
    c.fillStyle = yer;
    c.beginPath();
    c.arc(mx, my, R, 0, Math.PI * 2);
    c.fill();
    // Gece tarafında seyrek yerleşim ışıkları.
    c.fillStyle = '#e9dfc8';
    for (let i = 0; i < 22; i++) {
      const px = 30 + r() * w * .5;
      const py = h * .66 + r() * h * .3;
      if (Math.hypot(px - mx, py - my) > R - 4) continue;
      c.globalAlpha = .3 + r() * .4;
      c.fillRect(px, py, 2, 2);
    }
    c.globalAlpha = 1;
    // Batan güneşin ufuktaki son ışığı.
    const bx = w * .93;
    const by = my - Math.sqrt(R * R - (bx - mx) * (bx - mx));
    const gunes = c.createRadialGradient(bx, by, 0, bx, by, 46);
    gunes.addColorStop(0, 'rgba(255,255,255,.95)');
    gunes.addColorStop(.25, 'rgba(210,236,255,.5)');
    gunes.addColorStop(1, 'rgba(210,236,255,0)');
    c.fillStyle = gunes;
    c.fillRect(bx - 46, by - 46, 92, 92);
  });
}

// Yatay ufuk penceresi: pahlı çerçeve ve iki kayıt. Asılı parça gölge atmaz.
export function alacakaranlikPenceresi() {
  return kit('alacakaranlikPenceresi', {}, (t) => {
    const cerceve = pahliHat(new THREE.Shape(), 2.56, .92, .15);
    cerceve.holes.push(pahliHat(new THREE.Path(), 2.30, .66, .10));
    const geo = new THREE.ExtrudeGeometry(cerceve, { depth: .07, bevelEnabled: false });
    t._ekle('detay', geo, P.panel, matris(SIFIR));
    geo.dispose();
    for (const x of [-.40, .40]) t.kutu('detay', [.035, .66, .022], P.grafitAcik, [x, 0, .045]);
    const anahtar = 'alacakaranlik';
    t.ekran(anahtar, alacakaranlikDokusu(anahtar), [2.30, .66], [0, 0, .022]);
  });
}

// CEO'nun görev dağıtım panosu: tek giriş, ortada dağıtım düğümü, üç kola ayrılan kabartma kanal.
// Turuncu tek sürgü işin verildiği kolu, o kolun yuvasındaki kart da teslim edilen işi gösterir. Asılı parça gölge atmaz.
export function gorevDagitimPanosu({ vurgu = '#ff8a3d' } = {}) {
  return kit('gorevDagitimPanosu', { vurgu }, (t) => {
    // Pahlı çerçeve (geri çekilmiş yüz) ve önündeki açık panel.
    const cerceve = new THREE.ExtrudeGeometry(pahliHat(new THREE.Shape(), 2.30, 1.24, .16), { depth: .045, bevelEnabled: false });
    t._ekle('detay', cerceve, P.panelGolge, matris(SIFIR));
    cerceve.dispose();
    const yuz = new THREE.ExtrudeGeometry(pahliHat(new THREE.Shape(), 2.16, 1.10, .12), { depth: .02, bevelEnabled: false });
    t._ekle('detay', yuz, P.panel, matris([0, 0, .045]));
    yuz.dispose();

    // Kanal: kabartma sırt (güverte grisi) ve içindeki grafit oyuk; dirseklerde yuvarlak birleşim.
    const Z = .065;
    const kanal = (x0, y0, x1, y1) => {
      const boy = Math.hypot(x1 - x0, y1 - y0);
      const aci = Math.atan2(y1 - y0, x1 - x0);
      const orta = [(x0 + x1) / 2, (y0 + y1) / 2];
      t.kutu('detay', [boy, .085, .024], P.guverte, [orta[0], orta[1], Z + .012], [0, 0, aci]);
      t.kutu('detay', [boy, .026, .006], P.grafit, [orta[0], orta[1], Z + .025], [0, 0, aci]);
    };
    const dirsek = (x, y) => {
      t.silindir('detay', .0425, .024, P.guverte, [x, y, Z + .012], [Math.PI / 2, 0, 0], 14);
      t.silindir('detay', .013, .006, P.grafit, [x, y, Z + .025], [Math.PI / 2, 0, 0], 10);
    };
    const J = [-.36, 0];
    const KOL_Y = [.32, 0, -.32];
    kanal(-.86, 0, J[0], 0);
    for (const y of KOL_Y) {
      if (y) {
        kanal(J[0], 0, .10, y);
        dirsek(.10, y);
        kanal(.10, y, .78, y);
      } else {
        kanal(J[0], 0, .78, 0);
      }
    }

    // Giriş yuvası (gelen iş) ve üç kolun teslim yuvaları: grafit çerçeve, içte açık yarık.
    const yuva = (x, y, w, h) => {
      t.kutu('detay', [w, h, .04], P.grafitAcik, [x, y, Z + .02], SIFIR, .015);
      t.kutu('detay', [w * .55, .022, .006], P.panelGolge, [x, y, Z + .042]);
    };
    yuva(-.93, 0, .2, .3);
    for (const y of KOL_Y) yuva(.9, y, .18, .2);

    // Dağıtım düğümü: metal göbek, grafit eksen.
    t.silindir('detay', .115, .04, P.metal, [J[0], J[1], Z + .02], [Math.PI / 2, 0, 0], 24);
    t.silindir('detay', .045, .012, P.grafit, [J[0], J[1], Z + .046], [Math.PI / 2, 0, 0], 16);

    // Seçili kol: turuncu sürgü (üst kanalda) ve teslim yuvasından taşan iş kartı.
    t.kutu('detay', [.17, .125, .05], vurgu, [.47, KOL_Y[0], Z + .035], SIFIR, .02);
    t.kutu('isik', [.10, .018, .004], '#ffd9bf', [.47, KOL_Y[0] + .022, Z + .062]);
    t.kutu('detay', [.12, .15, .008], '#f2efe6', [.9, KOL_Y[0] + .07, Z + .046], [-.12, 0, 0]);
  });
}
