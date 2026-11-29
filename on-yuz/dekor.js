// Oda dekoru: eski eşya kiti (bu dosyada) + mobilya.js kiti, sekizgen/pahlı oda tabanına göre yerleşim.
// Bütün eşyalar oda.grup altındaki TEK "Dekor" kökünde, GERÇEK oda koordinatında durur (kök orijinde: index.html'in
// geniş odada eşya kaydırma kuralı |x|,|z| > .6 çocuklara uygulanır, kök ona takılmaz). Sonda aynı malzemeli statik
// parçalar oda başına birleştirilir (mesh sayısı düşer); dönen/animasyonlu parçalar ayrı kalır.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RENK, istasyonKutu as kutu, istasyonMat as mat, istasyonParca } from './istasyon.js';
import {
  boruHatti, kabloTavasi, havalandirmaIzgarasi, isikliPanel, duvarKonsolu, izlemeDuvari, basincTanki,
  rafUnitesi, zeminIzgarasi, duvarDikmesi, yildizHaritasiMasasi, sogutmaUnitesi, ayirmaBandi, sunucuDolabi,
  mobilyaGuncelle, sunucuLedGuncelle,
  arayuzProvaMasasi, provaEkrani, gorevDagitimPanosu, minderliKeson, hidroponikRaf,
} from './mobilya.js';
import { uzayKedisi } from './karakterler/maskot.js';

const BIRIM_SILINDIR = new THREE.CylinderGeometry(1, 1, 1, 24);
const BIRIM_KURE = new THREE.SphereGeometry(1, 14, 10);
const BIRIM_HALKA = new THREE.TorusGeometry(1, .03, 6, 40);
const BIRIM_DUZLEM = new THREE.PlaneGeometry(1, 1);
const ZEMIN_Y = .11;

const isikMat = (renk, siddet = .6) => mat(renk, { emissive: renk, emissiveIntensity: siddet });

function silindir(g, yaricap, yukseklik, malzeme, x = 0, y = 0, z = 0, golge = true) {
  const mesh = istasyonParca(g, BIRIM_SILINDIR, malzeme, x, y, z);
  mesh.scale.set(yaricap, yukseklik, yaricap);
  mesh.castShadow = golge;
  return mesh;
}

function tuvalYap(genislik, yukseklik) {
  const tuval = document.createElement('canvas');
  tuval.width = genislik;
  tuval.height = yukseklik;
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  return { x: tuval.getContext('2d'), doku };
}

// Küçük deterministik rastgele: her oda her açılışta aynı görünür.
function tohum(yazi) {
  let h = 2166136261;
  for (const ch of yazi) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296);
}

/* ---------- ortak eşya kiti ---------- */

const TUP_CAMI = new THREE.MeshStandardMaterial({ color: '#bdeeff', transparent: true, opacity: .26, roughness: .1, depthWrite: false });

// Cam tüpte ışıklı bitki.
function bitkiTupu() {
  const g = new THREE.Group();
  kutu(g, .8, .2, .8, RENK.grafit, 0, .1, 0, .08);
  silindir(g, .36, 1.35, TUP_CAMI, 0, .88, 0, false).renderOrder = 2;
  // Kapak ve iki ince taşıyıcı.
  silindir(g, .36, .04, mat(RENK.panelGolge, { roughness: .5, metalness: .1 }), 0, 1.575, 0);
  for (const yon of [-1, 1]) silindir(g, .012, 1.35, mat(RENK.metal, { metalness: .6, roughness: .3 }), yon * .33, .88, 0, false);
  const halka = istasyonParca(g, BIRIM_HALKA, isikMat(RENK.cyan, .9), 0, .22, 0);
  halka.rotation.x = Math.PI / 2;
  halka.scale.setScalar(.34);
  halka.castShadow = false;
  // Yapraklar tek instanced mesh.
  const yaprak = new THREE.InstancedMesh(BIRIM_KURE, mat('#4fc08c', { emissive: '#2c8f68', emissiveIntensity: .35, roughness: .6 }), 7);
  const gecici = new THREE.Object3D();
  for (let i = 0; i < 7; i++) {
    const aci = i * 2.4;
    const egim = .18 + (i % 3) * .14;
    gecici.position.set(Math.cos(aci) * .1 * egim * 3, .52 + (i % 4) * .16, Math.sin(aci) * .1 * egim * 3);
    gecici.rotation.set(Math.sin(aci) * egim, 0, -Math.cos(aci) * egim);
    gecici.scale.set(.07, .3 + (i % 3) * .06, .07);
    gecici.updateMatrix();
    yaprak.setMatrixAt(i, gecici.matrix);
  }
  yaprak.castShadow = false;
  g.add(yaprak);
  return g;
}

function dolap() {
  const g = new THREE.Group();
  kutu(g, 1.1, .78, .5, RENK.panel, 0, .61, 0, .04);
  kutu(g, 1.12, .22, .52, RENK.grafit, 0, .11, 0, .03);
  kutu(g, .04, .5, .02, RENK.grafitAcik, 0, .62, .255, .006).castShadow = false;
  kutu(g, .05, .26, .04, isikMat(RENK.turuncu, .35), .16, .62, .27, .012).castShadow = false;
  return g;
}

function kargoSandigi() {
  const g = new THREE.Group();
  kutu(g, .85, .5, .6, RENK.grafitAcik, 0, .25, 0, .04);
  kutu(g, .87, .07, .62, RENK.metal, 0, .535, 0, .03);
  kutu(g, .2, .02, .5, isikMat(RENK.turuncu, .35), 0, .575, 0, .006).castShadow = false;
  return g;
}

// Duvara asılı teknik panel: koyu zeminde cyan grafik.
const panelDokulari = [];
function panelDokusu(sira) {
  if (panelDokulari[sira]) return panelDokulari[sira];
  const { x, doku } = tuvalYap(256, 160);
  x.fillStyle = '#0a1426';
  x.fillRect(0, 0, 256, 160);
  x.strokeStyle = '#2c5a78';
  x.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    x.beginPath();
    x.moveTo(0, i * 26);
    x.lineTo(256, i * 26);
    x.stroke();
  }
  x.strokeStyle = '#62d6ff';
  x.lineWidth = 3;
  x.beginPath();
  for (let i = 0; i <= 20; i++) {
    const px = 12 + i * 11.6;
    const py = sira % 2 ? 90 + Math.sin(i * .7) * 30 : 100 - Math.abs(Math.sin(i * .45)) * 55;
    if (i) x.lineTo(px, py);
    else x.moveTo(px, py);
  }
  x.stroke();
  x.fillStyle = '#62d6ff';
  for (let i = 0; i < 7; i++) x.fillRect(14 + i * 14, 138 - (i * 17 + sira * 9) % 30, 8, (i * 17 + sira * 9) % 30 + 6);
  x.fillStyle = '#ff8a3d';
  x.fillRect(200, 16, 40, 8);
  doku.needsUpdate = true;
  panelDokulari[sira] = doku;
  return doku;
}

function teknikPanel(sira) {
  const g = new THREE.Group();
  kutu(g, 1.04, .66, .05, RENK.grafit, 0, 0, 0, .02);
  levha(g, panelDokusu(sira), .94, .56, 0, 0, .03);
  return g;
}

// Küçük dinlenme kanepesi (turuncu minder).
function kanepe() {
  const g = new THREE.Group();
  kutu(g, 1.9, .28, .8, RENK.grafit, 0, .14, 0, .05);
  kutu(g, 1.9, .55, .2, RENK.panelGolge, 0, .5, -.3, .06);
  for (const yon of [-1, 1]) kutu(g, .88, .14, .6, RENK.turuncu, yon * .47, .35, .08, .06);
  kutu(g, .14, .34, .8, RENK.panelGolge, -.97, .4, 0, .04);
  kutu(g, .14, .34, .8, RENK.panelGolge, .97, .4, 0, .04);
  return g;
}

function sehpa() {
  const g = new THREE.Group();
  silindir(g, .36, .05, mat(RENK.panel), 0, .48, 0);
  silindir(g, .05, .45, mat(RENK.metal, { metalness: .6 }), 0, .25, 0);
  silindir(g, .3, .04, mat(RENK.grafit), 0, .02, 0);
  return g;
}

function toplantiMasasi() {
  const g = new THREE.Group();
  // Kot hattı: tabla üstü 0,78 → 1,09; ayak uzar, tabla ve ışık halkası aynı kadar yükselir.
  silindir(g, 1.05, .07, mat(RENK.panel), 0, 1.05, 0);
  silindir(g, .13, .93, mat(RENK.metal, { metalness: .6 }), 0, .555, 0);
  silindir(g, .55, .06, mat(RENK.grafit), 0, .03, 0);
  const halka = istasyonParca(g, BIRIM_HALKA, isikMat(RENK.cyan, .7), 0, 1.01, 0);
  halka.rotation.x = Math.PI / 2;
  halka.scale.setScalar(1.0);
  halka.castShadow = false;
  return g;
}

function tabure() {
  const g = new THREE.Group();
  // Kot hattı: oturak üstü 0,55 → 0,74; ayak uzar.
  silindir(g, .27, .1, mat(RENK.turuncu), 0, .69, 0);
  silindir(g, .05, .61, mat(RENK.metal, { metalness: .6 }), 0, .355, 0);
  silindir(g, .22, .04, mat(RENK.grafit), 0, .02, 0);
  return g;
}
/* ---------- temalı oda eşyaları ---------- */

const tuvalOnbellek = new Map();
const ekranMatOnbellek = new Map();

// Anahtarlı tuval dokusu: aynı çizim bir kez üretilir, odalar paylaşır.
function dokuAl(anahtar, gen, yuk, ciz) {
  if (!tuvalOnbellek.has(anahtar)) {
    const { x, doku } = tuvalYap(gen, yuk);
    ciz(x, gen, yuk);
    doku.anisotropy = 4;
    doku.needsUpdate = true;
    tuvalOnbellek.set(anahtar, doku);
  }
  return tuvalOnbellek.get(anahtar);
}

function levhaMat(doku) {
  if (!ekranMatOnbellek.has(doku)) ekranMatOnbellek.set(doku, new THREE.MeshBasicMaterial({ map: doku, toneMapped: false }));
  return ekranMatOnbellek.get(doku);
}

// Işıksız, tuvalden dokulu düz levha.
function levha(g, doku, w, h, x, y, z) {
  const mesh = new THREE.Mesh(BIRIM_DUZLEM, levhaMat(doku));
  mesh.scale.set(w, h, 1);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}

const LOMBOZ_HALKA = new THREE.TorusGeometry(1, .09, 10, 40);
const LOMBOZ_DISK = new THREE.CircleGeometry(1, 36);
const BORU_CAMI = new THREE.MeshStandardMaterial({ color: '#bdeeff', transparent: true, opacity: .3, roughness: .1, depthWrite: false });

function ilhamPanosu() {
  const g = new THREE.Group();
  kutu(g, 1.8, 1.1, .05, RENK.panelGolge, 0, 0, 0, .02);
  const doku = dokuAl('ilham', 288, 176, (x, G, Y) => {
    x.fillStyle = '#e8ecf1';
    x.fillRect(0, 0, G, Y);
    ['#f48fb1', '#b39ddb', '#62d6ff', '#f1c66b', '#ff8a3d', '#5fd8a2'].forEach((renk, i) => {
      const cx = 12 + (i % 3) * 92;
      const cy = 12 + Math.floor(i / 3) * 84;
      x.fillStyle = renk;
      x.beginPath();
      x.roundRect(cx, cy, 82, 74, 6);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,.55)';
      x.fillRect(cx + 8, cy + 52, 44, 5);
      x.fillRect(cx + 8, cy + 62, 28, 4);
    });
  });
  levha(g, doku, 1.7, 1.0, 0, 0, .03);
  return g;
}

function renkSeridi() {
  const g = new THREE.Group();
  kutu(g, 2.5, .3, .04, RENK.grafit, 0, 0, 0, .015);
  const doku = dokuAl('seritRenk', 400, 40, (x, G, Y) => {
    ['#f48fb1', '#b39ddb', '#62d6ff', '#5fd8a2', '#f1c66b', '#ff8a3d', '#e8ecf1', '#414a58'].forEach((r, i) => {
      x.fillStyle = r;
      x.fillRect(i * 50 + 2, 2, 46, Y - 4);
    });
  });
  levha(g, doku, 2.42, .24, 0, 0, .025);
  return g;
}

// Işıklı çizim tablalı yaratıcı masa.
function cizimMasasi(vurgu) {
  const g = new THREE.Group();
  silindir(g, .5, .04, mat(RENK.grafit), 0, .02, 0, false);
  // Kot hattı: tabla üstü 0,87 → 1,09; ayak .22 uzar, tabla, tablet ve ekran aynı kadar yükselir.
  silindir(g, .07, .94, mat(RENK.metal, { metalness: .6 }), 0, .49, 0, false);
  kutu(g, 1.3, .06, .85, RENK.panel, 0, .98, 0, .03);
  const tablet = kutu(g, .75, .03, .48, RENK.grafit, 0, 1.03, .02, .015);
  tablet.rotation.x = -.18;
  tablet.castShadow = false;
  const doku = dokuAl('cizim' + vurgu, 192, 128, (x, G, Y) => {
    x.fillStyle = '#0c1a2c';
    x.fillRect(0, 0, G, Y);
    x.strokeStyle = vurgu;
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(20, 90);
    x.bezierCurveTo(50, 20, 90, 120, 120, 50);
    x.bezierCurveTo(140, 20, 160, 70, 176, 40);
    x.stroke();
    x.strokeStyle = '#f1c66b';
    x.lineWidth = 2;
    x.strokeRect(30, 30, 40, 30);
  });
  const ekran = levha(g, doku, .68, .42, 0, 1.048, .02);
  ekran.rotation.x = -Math.PI / 2 - .18;
  return g;
}

// Gözlem penceresi: duvara oturan dairesel lomboz.
function lomboz() {
  const g = new THREE.Group();
  const doku = dokuAl('lomboz', 128, 128, (x, G) => {
    x.fillStyle = '#04081a';
    x.fillRect(0, 0, G, G);
    const r = tohum('lomboz');
    x.fillStyle = '#fff';
    for (let i = 0; i < 60; i++) x.fillRect(r() * G, r() * G, 1.4, 1.4);
    const gr = x.createRadialGradient(40, 90, 4, 40, 90, 62);
    gr.addColorStop(0, '#79a773');
    gr.addColorStop(.5, '#145782');
    gr.addColorStop(1, '#06182c');
    x.fillStyle = gr;
    x.beginPath();
    x.arc(40, 90, 62, 0, 7);
    x.fill();
  });
  const disk = new THREE.Mesh(LOMBOZ_DISK, levhaMat(doku));
  disk.scale.setScalar(.58);
  disk.position.z = .02;
  g.add(disk);
  const halka = istasyonParca(g, LOMBOZ_HALKA, mat(RENK.panelGolge, { roughness: .45 }), 0, 0, .04);
  halka.scale.set(.64, .64, 1.2);
  halka.castShadow = false;
  return g;
}

function teleskop() {
  const g = new THREE.Group();
  silindir(g, .22, .05, mat(RENK.grafit), 0, .025, 0, false);
  silindir(g, .04, .95, mat(RENK.metal, { metalness: .6 }), 0, .5, 0, false);
  const tup = silindir(g, .1, .8, mat(RENK.panel), 0, 1.05, .05, false);
  tup.rotation.x = Math.PI / 2 - .7;
  const lens = istasyonParca(g, BIRIM_HALKA, isikMat(RENK.cyan, .9), 0, 1.3, .38);
  lens.scale.setScalar(.1);
  lens.rotation.x = -.7;
  lens.castShadow = false;
  return g;
}

function arsivRafi() {
  const g = new THREE.Group();
  kutu(g, 1.7, 1.9, .4, RENK.grafitAcik, 0, .95, 0, .03);
  const doku = dokuAl('arsiv', 272, 304, (x, G, Y) => {
    x.fillStyle = '#2b313b';
    x.fillRect(0, 0, G, Y);
    const r = tohum('arsiv');
    const renkler = ['#8fa8c8', '#b6a58a', '#9bb59a', '#c9b8d6', '#d8cdb0', '#7c8aa0'];
    for (let satir = 0; satir < 4; satir++) {
      let px = 10;
      while (px < G - 20) {
        const w = 8 + r() * 10;
        const h = 48 + r() * 16;
        x.fillStyle = renkler[Math.floor(r() * renkler.length)];
        x.fillRect(px, 8 + satir * 74 + (68 - h), w, h);
        px += w + 2;
      }
      x.fillStyle = '#5a6a7c';
      x.fillRect(4, 74 + satir * 74 - 2, G - 8, 3);
    }
  });
  levha(g, doku, 1.6, 1.8, 0, .95, .21);
  return g;
}

function koltuk() {
  const g = new THREE.Group();
  kutu(g, .9, .3, .8, RENK.panelGolge, 0, .25, 0, .08);
  kutu(g, .9, .5, .18, RENK.panelGolge, 0, .62, -.32, .07);
  for (const yon of [-1, 1]) kutu(g, .14, .3, .7, RENK.grafit, yon * .5, .4, 0, .04);
  return g;
}

function akisPanosu() {
  const g = new THREE.Group();
  kutu(g, 2.3, .9, .05, RENK.grafit, 0, 0, 0, .02);
  const doku = dokuAl('akis', 368, 144, (x) => {
    x.fillStyle = '#0a1426';
    x.fillRect(0, 0, 368, 144);
    const balon = (px, py, w, renk) => {
      x.fillStyle = renk;
      x.beginPath();
      x.roundRect(px, py, w, 22, 10);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,.7)';
      x.fillRect(px + 10, py + 9, w - 20, 4);
    };
    balon(14, 12, 130, '#2a6f8a');
    balon(60, 42, 110, '#4dd0c8');
    balon(14, 72, 150, '#2a6f8a');
    balon(80, 102, 100, '#ff8a3d');
    x.strokeStyle = '#62d6ff';
    x.lineWidth = 3;
    x.beginPath();
    for (let i = 0; i < 12; i++) {
      const px = 200 + i * 14;
      const py = 120 - i * 5 - Math.sin(i) * 12;
      if (i) x.lineTo(px, py);
      else x.moveTo(px, py);
    }
    x.stroke();
    x.fillStyle = '#4dd0c8';
    for (let i = 0; i < 6; i++) x.fillRect(200 + i * 26, 34, 14, 12 + i * 4);
  });
  levha(g, doku, 2.2, .8, 0, 0, .03);
  return g;
}

function halkaIsigi() {
  const g = new THREE.Group();
  silindir(g, .22, .04, mat(RENK.grafit), 0, .02, 0, false);
  silindir(g, .025, 1.4, mat(RENK.metal, { metalness: .6 }), 0, .72, 0, false);
  const halka = istasyonParca(g, BIRIM_HALKA, isikMat('#e9fbff', .9), 0, 1.5, 0);
  halka.scale.setScalar(.34);
  halka.castShadow = false;
  kutu(g, .12, .08, .1, RENK.grafit, 0, 1.5, .02, .02).castShadow = false;
  return g;
}

function takvimPanosu(vurgu) {
  const g = new THREE.Group();
  kutu(g, 1.6, 1.15, .05, RENK.grafit, 0, 0, 0, .02);
  const doku = dokuAl('takvim' + vurgu, 304, 208, (x, G, Y) => {
    x.fillStyle = '#0d1424';
    x.fillRect(0, 0, G, Y);
    x.fillStyle = vurgu;
    x.fillRect(10, 10, 110, 10);
    x.strokeStyle = '#3c4a66';
    x.lineWidth = 1.5;
    for (let i = 0; i <= 7; i++) {
      x.beginPath();
      x.moveTo(10 + i * 40, 36);
      x.lineTo(10 + i * 40, 196);
      x.stroke();
    }
    for (let i = 0; i <= 5; i++) {
      x.beginPath();
      x.moveTo(10, 36 + i * 32);
      x.lineTo(290, 36 + i * 32);
      x.stroke();
    }
    x.fillStyle = '#f1c66b';
    x.fillRect(90, 100, 38, 28);
    x.fillStyle = vurgu;
    x.globalAlpha = .75;
    x.fillRect(12, 68, 76, 12);
    x.fillRect(172, 134, 76, 12);
    x.fillRect(52, 164, 116, 12);
    x.globalAlpha = 1;
  });
  levha(g, doku, 1.5, 1.05, 0, 0, .03);
  return g;
}

// Alet duvarı: delikli pano ve alet silüetleri.
function aletDuvari() {
  const g = new THREE.Group();
  kutu(g, 2.1, 1.05, .05, RENK.grafitAcik, 0, 0, 0, .02);
  const doku = dokuAl('alet', 336, 168, (x, G, Y) => {
    x.fillStyle = '#414a58';
    x.fillRect(0, 0, G, Y);
    x.fillStyle = '#2b313b';
    for (let py = 8; py < Y; py += 14) for (let px = 8; px < G; px += 14) x.fillRect(px, py, 2, 2);
    x.lineWidth = 5;
    x.lineCap = 'round';
    const cizgi = (renk, a, b, c, d) => {
      x.strokeStyle = renk;
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(c, d);
      x.stroke();
    };
    cizgi('#cdd4dd', 40, 40, 40, 128);
    cizgi('#ff8a3d', 40, 40, 70, 34);
    cizgi('#f1c66b', 110, 30, 150, 130);
    cizgi('#62d6ff', 200, 40, 200, 130);
    x.strokeStyle = '#cdd4dd';
    x.strokeRect(238, 40, 70, 40);
    x.strokeRect(250, 100, 46, 34);
  });
  levha(g, doku, 2.0, .98, 0, 0, .03);
  return g;
}

function prototipTezgahi() {
  const g = new THREE.Group();
  kutu(g, .75, .08, 1.5, RENK.panel, 0, .86, 0, .03);
  for (const yon of [-1, 1]) kutu(g, .6, .82, .12, RENK.grafit, 0, .41, yon * .6, .03);
  // Küçük 3D yazıcı.
  kutu(g, .36, .04, .36, RENK.grafit, 0, .92, 0, .015).castShadow = false;
  for (const yon of [-1, 1]) kutu(g, .03, .5, .03, RENK.metal, yon * .17, 1.17, -.15, .01).castShadow = false;
  kutu(g, .38, .035, .035, RENK.grafit, 0, 1.4, -.15, .01).castShadow = false;
  kutu(g, .06, .05, .06, isikMat(RENK.turuncu, .6), 0, 1.33, -.05, .01).castShadow = false;
  kutu(g, .1, .1, .1, isikMat(RENK.cyan, .5), 0, .99, 0, .01).castShadow = false;
  return g;
}

function kupa() {
  const g = new THREE.Group();
  silindir(g, .26, .5, mat(RENK.panelGolge), 0, .25, 0, false);
  const altin = mat(RENK.altin, { metalness: .5, roughness: .34 });
  silindir(g, .1, .06, altin, 0, .53, 0, false);
  silindir(g, .03, .14, altin, 0, .63, 0, false);
  silindir(g, .14, .04, altin, 0, .74, 0, false);
  return g;
}

// Depolama dolapları ve diskli, LED'li dolap.
function depolama() {
  const g = new THREE.Group();
  kutu(g, 1.3, 1.9, .5, RENK.panelGolge, 0, .95, 0, .03);
  const doku = dokuAl('depolama', 208, 304, (x, G, Y) => {
    x.fillStyle = '#cdd4dd';
    x.fillRect(0, 0, G, Y);
    x.strokeStyle = '#8d98a5';
    x.lineWidth = 3;
    for (let i = 0; i < 3; i++) x.strokeRect(8 + i * 66, 10, 60, Y - 20);
    x.fillStyle = '#414a58';
    for (let i = 0; i < 3; i++) x.fillRect(48 + i * 66, 150, 6, 30);
    x.fillStyle = '#a5d06a';
    for (let i = 0; i < 3; i++) x.fillRect(14 + i * 66, 20, 10, 4);
  });
  levha(g, doku, 1.26, 1.86, 0, .95, .26);
  return g;
}

function diskRafi() {
  const g = new THREE.Group();
  kutu(g, 1.1, 1.7, .5, RENK.grafit, 0, .85, 0, .03);
  const doku = dokuAl('disk', 176, 272, (x, G) => {
    x.fillStyle = '#0d1624';
    x.fillRect(0, 0, G, 272);
    const r = tohum('disk');
    for (let i = 0; i < 9; i++) {
      x.fillStyle = '#2b3646';
      x.fillRect(10, 10 + i * 28, G - 20, 22);
      x.fillStyle = r() > .85 ? '#ff8a3d' : '#5fd8a2';
      x.fillRect(G - 26, 17 + i * 28, 8, 6);
      x.fillStyle = '#62d6ff';
      x.fillRect(18, 18 + i * 28, 40 + r() * 60, 4);
    }
  });
  levha(g, doku, 1.06, 1.66, 0, .85, .26);
  return g;
}

function taramaPaneli() {
  const g = new THREE.Group();
  kutu(g, 1.2, .8, .05, RENK.grafit, 0, 0, 0, .02);
  const doku = dokuAl('tarama', 192, 128, (x, G, Y) => {
    x.fillStyle = '#0a1426';
    x.fillRect(0, 0, G, Y);
    x.strokeStyle = '#a5d06a';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(96, 16);
    x.lineTo(150, 36);
    x.lineTo(144, 84);
    x.lineTo(96, 112);
    x.lineTo(48, 84);
    x.lineTo(42, 36);
    x.closePath();
    x.stroke();
    x.fillStyle = '#a5d06a';
    x.globalAlpha = .6;
    x.fillRect(30, 62, 132, 3);
    x.globalAlpha = 1;
    x.fillStyle = '#ff8a3d';
    x.fillRect(10, 10, 24, 6);
  });
  levha(g, doku, 1.12, .72, 0, 0, .03);
  return g;
}

// Pnömatik posta tüpü: duvara yakın cam boru ve içinde kapsül.
function postaTupu() {
  const g = new THREE.Group();
  silindir(g, .09, 2.5, BORU_CAMI, 0, 1.3, 0, false).renderOrder = 2;
  for (const y of [.25, 2.5]) silindir(g, .14, .07, mat(RENK.grafit), 0, y, 0, false);
  silindir(g, .06, .24, mat(RENK.turuncu), 0, 1.0, 0, false);
  return g;
}

function paketYigini() {
  const g = new THREE.Group();
  kutu(g, .6, .09, .5, RENK.grafit, 0, .045, 0, .02);
  kutu(g, .5, .3, .4, '#c9b08a', 0, .24, 0, .02);
  kutu(g, .36, .22, .3, '#d6c3a0', .02, .5, 0, .02);
  return g;
}


/* ---------- geometri: dikdörtgen/daire çarpışma (oda-yerel gerçek koordinat) ---------- */

const DUVAR = .24;                 // yüksek duvar kalınlığı: eşya iç yüze yaslanır
const YON = { x: .5005, z: .8657 }; // kameranın yatay yönü (35.9, 62.1) birim
const YON_ACI = Math.atan2(YON.x, YON.z);
const SOL = Math.PI / 2;           // yüzü +x'e bakan (sol duvara yaslı) eşya
const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));

// Dönüş y = a: yerel x → (cos a, -sin a), yerel z → (sin a, cos a).
const dortgen = (x, z, hw, hd, a = 0) => ({ x, z, hw, hd, a, c: Math.cos(a), s: Math.sin(a) });
function koseler(r) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [
    r.x + i * r.hw * r.c + j * r.hd * r.s, r.z - i * r.hw * r.s + j * r.hd * r.c]);
}
function kesisir(a, b, pay = 0) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  for (const [ux, uz] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) {
    const ra = a.hw * Math.abs(a.c * ux - a.s * uz) + a.hd * Math.abs(a.s * ux + a.c * uz);
    const rb = b.hw * Math.abs(b.c * ux - b.s * uz) + b.hd * Math.abs(b.s * ux + b.c * uz);
    if (Math.abs(dx * ux + dz * uz) > ra + rb + pay) return false;
  }
  return true;
}
function daireKesisir(d, r, pay = 0) {
  const dx = d.x - r.x;
  const dz = d.z - r.z;
  const ax = dx * r.c - dz * r.s;
  const az = dx * r.s + dz * r.c;
  return Math.hypot(ax - sinirla(ax, -r.hw, r.hw), az - sinirla(az, -r.hd, r.hd)) < d.r + pay;
}

/* ---------- oda bağlamı: kenarlar, engeller, yerleştirme ---------- */

const halkaOnbellek = new Map();
function halkaAdaylar(R, adim) {
  const anahtar = R + '|' + adim;
  if (!halkaOnbellek.has(anahtar)) {
    const liste = [];
    const n = Math.ceil(R / adim);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const d = Math.hypot(i, j) * adim;
        if (d <= R + 1e-6) liste.push([i * adim, j * adim, d]);
      }
    }
    halkaOnbellek.set(anahtar, liste.sort((p, q) => p[2] - q[2]));
  }
  return halkaOnbellek.get(anahtar);
}

function tabanKenarlari(oda) {
  const duvarlar = oda.duvarlar ?? (() => {
    const x = oda.w / 2;
    const z = oda.d / 2;
    const p = .9;
    const t = [[-x + p, -z], [-x, -z + p], [-x, z - p], [-x + p, z], [x - p, z], [x, z - p], [x, -z + p], [x - p, -z]];
    return t.map((a, i) => ({ a, b: t[(i + 1) % 8], yuksek: i === 7 || i === 0 || i === 1 || i === 6 }));
  })();
  return duvarlar.map(({ a, b, yuksek }, j) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const T = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const N = [T[1], -T[0]];                                   // içeri bakan birim normal
    const ters = T[0] < -1e-6 || (Math.abs(T[0]) < 1e-6 && T[1] < 0);
    const R = ters ? [-T[0], -T[1]] : T;                       // okuma yönü: soldan sağa / arkadan öne
    let ad = null;
    if (yuksek) {
      if (N[1] > .9) ad = 'arka';
      else if (N[0] > .9) ad = 'sol';
      else if (N[0] > .5 && N[1] > .5) ad = 'arkaSol';
      else if (N[0] < -.5 && N[1] > .5) ad = 'arkaSag';
    }
    return { j, a, b, L, N, R, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], yuksek, ad, engel: [] };
  });
}

function baglamKur(oda, masalar, hafif, denetim) {
  const kok = new THREE.Group();
  kok.name = 'Dekor';
  oda.grup.add(kok);
  const kenarlar = tabanKenarlari(oda);
  const cerceve = {};
  for (const k of kenarlar) if (k.ad && k.L > 2) cerceve[k.ad] = k;
  const B = {
    oda, kok, kenarlar, cerceve, hafif, hw: oda.w / 2, hd: oda.d / 2, v: oda.vurgu ?? RENK.cyan, v2: oda.vurgu2 ?? RENK.turuncu,
    engeller: [], koniler: [], yerlesik: [], duzler: [], animli: [], rapor: denetim ? [] : null, yok: [],
  };
  const arka = cerceve.arka;
  // Masalar: karakter + masa + (ayaksız ise arka duvara dayalı ekran) bölgesi, kameraya doğru görüş konisi.
  for (const m of masalar.filter((q) => q.oda === oda.id)) {
    const ol = m.olcek ?? 1.15;
    const z0 = m.ayak ? m.lz - 1.7 * ol : -B.hd;
    const z1 = m.lz + 1.45 * ol;
    B.engeller.push(dortgen(m.x, (z0 + z1) / 2, .95 * ol + .3, (z1 - z0) / 2, 0));
    B.koniler.push(dortgen(m.x + YON.x * 2.2, m.lz + YON.z * 2.2, 1.25, 1.8, YON_ACI));
    if (!m.ayak && arka) arka.engel.push({ c0: m.x - arka.mid[0] - 1.15, c1: m.x - arka.mid[0] + 1.15, y0: 1.1, y1: 2.5 });
  }
  // Kapılar: x,z kapı ortası (duvar çizgisinde), nx,nz içeri bakan normal. İçeri 3 birim, ≥1.6 genişlik açık.
  for (const k of oda.kapilar ?? []) {
    if (typeof k.nx !== 'number') continue;
    B.engeller.push({ ...dortgen(k.x + k.nx * 1.65, k.z + k.nz * 1.65, .95, 1.65, Math.atan2(k.nx, k.nz)), kapi: true });
    for (const f of kenarlar.filter((q) => q.ad)) {
      const dik = (k.x - f.a[0]) * f.N[0] + (k.z - f.a[1]) * f.N[1];
      const boyl = (k.x - f.mid[0]) * f.R[0] + (k.z - f.mid[1]) * f.R[1];
      if (Math.abs(dik) < .2 && Math.abs(boyl) < f.L / 2 + .6) {
        const yari = (k.gen ?? 1.6) / 2 + .45;
        f.engel.push({ c0: boyl - yari, c1: boyl + yari, y0: 0, y1: 3 });
      }
    }
  }
  // CEO hub: hologram çevresi ve pano önü boş.
  if (oda.cekirdek) B.engeller.push({ daire: true, x: oda.cekirdek[0], z: oda.cekirdek[2], r: 1.55 });
  if (oda.pano) B.engeller.push(dortgen(oda.pano[0], oda.pano[2] + 1.55, 2.05, 1.85, 0));
  return B;
}

function uygunMu(B, r, h, sahip = -1) {
  const k = koseler(r);
  for (const f of B.kenarlar) {
    const pay = f.j === sahip ? .2 : f.yuksek ? .28 : .34;
    const alcakYakin = !f.yuksek && h > 1.0;
    for (const [px, pz] of k) {
      const d = (px - f.a[0]) * f.N[0] + (pz - f.a[1]) * f.N[1];
      if (d < pay || (alcakYakin && d < 1.0)) return false;
    }
  }
  for (const e of B.engeller) if (e.daire ? daireKesisir(e, r) : kesisir(r, e)) return false;
  if (h > 1.0) for (const q of B.koniler) if (kesisir(r, q)) return false;
  for (const p of B.yerlesik) {
    if (sahip >= 0 && p.sahip === sahip) continue;
    if (kesisir(r, p.r, .1)) return false;
  }
  return true;
}

// Düz (yüksekliksiz) zemin parçası: yalnız tabandan .6 içeride kalır, masa/hub bölgesine ve kendi türüne girmez.
function duzMu(B, r) {
  for (const f of B.kenarlar) {
    for (const [px, pz] of koseler(r)) if ((px - f.a[0]) * f.N[0] + (pz - f.a[1]) * f.N[1] < .6) return false;
  }
  for (const e of B.engeller) if (!e.kapi && (e.daire ? daireKesisir(e, r) : kesisir(r, e))) return false;
  return B.duzler.every((p) => !kesisir(r, p, .25)) && B.yerlesik.every((p) => !kesisir(r, p.r, .05));
}

// Spec: { ad, yap, gen, der, dis, fp:[lx,lz,hw,hd], h, y, y0, y1, ince, anim, duz }.
const fpAl = (s) => s.fp ?? [0, s.der / 2 - (s.dis ?? 0), s.gen / 2, s.der / 2];

function kur(B, s, x, z, aci, y = 0) {
  const g = s.yap();
  if (B.rapor) {
    // Denetim: yerel (dönmemiş) kutu + konum/dönüş; harici denetim bununla gerçek yönlü dikdörtgeni kurar.
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g, true);
    B.rapor.push({ ad: s.ad, x, z, aci, h: s.h ?? 0, duz: !!s.duz, yerel: [b.min.x, b.min.z, b.max.x, b.max.z], yb: b.min.y + y, yy: b.max.y + y });
  }
  g.position.set(x, ZEMIN_Y + y, z);
  g.rotation.y = aci;
  B.kok.add(g);
  if (s.anim) B.animli.push(g);
  return g;
}

function yerNesnesi(s, x, z, aci) {
  const [lx, lz, hw, hd] = fpAl(s);
  const c = Math.cos(aci);
  const sn = Math.sin(aci);
  return dortgen(x + lx * c + lz * sn, z - lx * sn + lz * c, hw, hd, aci);
}

// Yüksek duvara yaslı eşya: tercih 'bas' | 'son' | 'orta' | sayı (duvar boyunca hedef konum).
function duvarEkle(B, adlar, s, tercih = 'orta', sessiz = false) {
  if (B.hafif && s.ince) return null;
  const y0 = s.y0 ?? s.y ?? 0;
  const y1 = s.y1 ?? y0 + (s.h ?? 2);
  const yFp = y0 < .9 && s.der > .1;   // duvara yassı (der ≤ .1) parçalar zemin denetimine girmez
  for (const ad of [].concat(adlar)) {
    const f = B.cerceve[ad];
    if (!f) continue;
    const aralik = f.engel.filter((e) => e.y1 > y0 + .02 && e.y0 < y1 - .02)
      .map((e) => [e.c0 - .1, e.c1 + .1]).sort((p, q) => p[0] - q[0]);
    const sinir = f.L / 2 - .2;
    const bos = [];
    let bas = -sinir;
    for (const [a, b] of aralik) {
      if (a > bas) bos.push([bas, Math.min(a, sinir)]);
      bas = Math.max(bas, b);
    }
    if (bas < sinir) bos.push([bas, sinir]);
    const adaylar = [];
    for (const [i0, i1] of bos) {
      for (let c = i0 + s.gen / 2; c <= i1 - s.gen / 2 + 1e-6; c += .1) adaylar.push(c);
      if (i1 - i0 >= s.gen) adaylar.push(i1 - s.gen / 2);
    }
    const anahtar = tercih === 'bas' ? (c) => c : tercih === 'son' ? (c) => -c
      : tercih === 'orta' ? (c) => Math.abs(c) : (c) => Math.abs(c - tercih);
    adaylar.sort((p, q) => anahtar(p) - anahtar(q));
    const aci = Math.atan2(f.N[0], f.N[1]);
    for (const c of adaylar) {
      const x = f.mid[0] + f.R[0] * c + f.N[0] * (DUVAR + (s.dis ?? 0));
      const z = f.mid[1] + f.R[1] * c + f.N[1] * (DUVAR + (s.dis ?? 0));
      let r = null;
      if (yFp) {
        r = yerNesnesi(s, x, z, aci);
        if (!uygunMu(B, r, s.h ?? 2, f.j)) continue;
      }
      f.engel.push({ c0: c - s.gen / 2, c1: c + s.gen / 2, y0, y1 });
      if (r) B.yerlesik.push({ r, sahip: f.j });
      kur(B, s, x, z, aci, s.y ?? 0);
      return { x, z, N: f.N, c, ad: s.ad };
    }
  }
  if (!sessiz) B.yok.push(s.ad);
  return null;
}

// Serbest zemin eşyası: hedef çevresinde R yarıçapında en yakın uygun yer.
function zeminEkle(B, s, tx, tz, aci = 0, R = 1.5) {
  if (B.hafif && s.ince) return null;
  for (const [dx, dz] of halkaAdaylar(R, .25)) {
    const x = tx + dx;
    const z = tz + dz;
    const r = yerNesnesi(s, x, z, aci);
    if (s.duz ? !duzMu(B, r) : !uygunMu(B, r, s.h ?? 1)) continue;
    if (s.duz) B.duzler.push(r);
    else B.yerlesik.push({ r, sahip: null });
    kur(B, s, x, z, aci, 0);
    return { x, z, ad: s.ad };
  }
  B.yok.push(s.ad);
  return null;
}

/* ---------- eşya tanımları (boyutlar yerleştirme denetimi içindir) ---------- */

const asili = (ad, yap, gen, hy, y) => ({ ad, yap, gen, der: .06, dis: .03, y, y0: y - hy / 2, y1: y + hy / 2 });
const S = {
  konsol: (v) => ({ ad: 'konsol', yap: () => duvarKonsolu({ vurgu: v }), gen: 1.76, der: .6, h: 1.75 }),
  izleme: (c, s, v) => {
    const top = .66 + s * .58 + .16 + .14;
    return { ad: 'izleme', yap: () => izlemeDuvari({ sutun: c, satir: s, vurgu: v }), gen: c * .9 + .32, der: .55, h: top };
  },
  sunucu: (v, k = 0) => ({ ad: 'sunucu', yap: () => sunucuDolabi({ vurgu: v, varyant: k % 3 }), gen: .94, der: .74, h: 2.0 }),
  raf: (n, gen, v) => ({ ad: 'raf', yap: () => rafUnitesi({ raf: n, gen, vurgu: v }), gen: gen + .04, der: .44, h: .18 + n * .44 }),
  tank: () => ({ ad: 'tank', yap: basincTanki, gen: .92, der: 1.25, dis: .6, fp: [0, .025, .46, .63], h: 2.0 }),
  soguk: (v) => ({ ad: 'soğutma', yap: () => sogutmaUnitesi({ vurgu: v }), gen: 1.28, der: .76, h: 2.35, anim: true }),
  boru: (u, y, renkler) => ({ ad: 'boru', yap: () => boruHatti({ uzunluk: u, yukseklik: y, renkler }), gen: u + .25, der: .2, h: 2.4 }),
  tava: (u) => ({ ad: 'tava', yap: () => kabloTavasi({ uzunluk: u, yukseklik: 2.3 }), gen: u + .4, der: .3, y0: 2.05, y1: 2.42, ince: true }),
  izgara: (gen, yuk, y) => ({ ad: 'ızgara', yap: () => havalandirmaIzgarasi({ gen, yuk }), gen, der: .06, y, y0: y, y1: y + yuk, ince: true }),
  panel: (gen, yuk, y, v) => ({ ad: 'panel', yap: () => isikliPanel({ gen, yuk, vurgu: v }), gen, der: .04, y, y0: y, y1: y + yuk, ince: true }),
  dikme: (v) => ({ ad: 'dikme', yap: () => duvarDikmesi({ yuk: 2.5, vurgu: v }), gen: .32, der: .2, h: 2.5, ince: true }),
  izgaraZemin: () => ({ ad: 'zemin ızgarası', yap: () => zeminIzgarasi({ gen: 1.4, der: 1.0 }), fp: [0, 0, .7, .5], h: .03, duz: true, ince: true }),
  teknik: (sira, y) => ({ ...asili('teknik panel', () => teknikPanel(sira), 1.04, .66, y), ince: true }),
  ilham: (y) => asili('ilham panosu', ilhamPanosu, 1.8, 1.1, y),
  renk: (y) => asili('renk şeridi', renkSeridi, 2.5, .3, y),
  akis: (y) => asili('akış panosu', akisPanosu, 2.3, .9, y),
  takvim: (v, y) => asili('takvim', () => takvimPanosu(v), 1.6, 1.15, y),
  alet: (y) => asili('alet duvarı', aletDuvari, 2.1, 1.05, y),
  tarama: (y) => asili('tarama paneli', taramaPaneli, 1.2, .8, y),
  lomboz: (y) => ({ ...asili('lomboz', lomboz, 1.4, 1.4, y), der: .12 }),
  dolap: () => ({ ad: 'dolap', yap: dolap, gen: 1.12, der: .52, dis: .26, h: .9 }),
  arsiv: () => ({ ad: 'arşiv rafı', yap: arsivRafi, gen: 1.72, der: .42, dis: .21, h: 1.92 }),
  depolama: () => ({ ad: 'depolama', yap: depolama, gen: 1.32, der: .52, dis: .26, h: 1.92 }),
  diskRafi: () => ({ ad: 'disk rafı', yap: diskRafi, gen: 1.12, der: .52, dis: .26, h: 1.72 }),
  kanepe: () => ({ ad: 'kanepe', yap: kanepe, gen: 1.98, der: .82, dis: .41, h: .8 }),
  koltuk: () => ({ ad: 'koltuk', yap: koltuk, gen: .92, der: .82, dis: .41, h: .8 }),
  postaTupu: () => ({ ad: 'posta tüpü', yap: postaTupu, gen: .32, der: .32, dis: .16, h: 2.55 }),
  bitki: () => ({ ad: 'bitki', yap: bitkiTupu, fp: [0, 0, .42, .42], h: 1.7 }),
  hidro: () => ({ ad: 'hidroponik raf', yap: hidroponikRaf, gen: .9, der: .3, h: 1.6 }),
  sehpa: () => ({ ad: 'sehpa', yap: sehpa, fp: [0, 0, .38, .38], h: .5 }),
  tabure: () => ({ ad: 'tabure', yap: tabure, fp: [0, 0, .29, .29], h: .74 }),
  toplanti: () => ({ ad: 'toplantı masası', yap: toplantiMasasi, fp: [0, 0, 1.08, 1.08], h: 1.09 }),
  kupa: () => ({ ad: 'kupa', yap: kupa, fp: [0, 0, .28, .28], h: .8, ince: true }),
  paket: () => ({ ad: 'paket', yap: paketYigini, fp: [0, 0, .32, .27], h: .65 }),
  sandik: () => ({ ad: 'sandık', yap: kargoSandigi, fp: [0, 0, .45, .32], h: .6 }),
  cizim: (v) => ({ ad: 'çizim masası', yap: () => cizimMasasi(v), fp: [0, 0, .68, .48], h: 1.09 }),
  teleskop: () => ({ ad: 'teleskop', yap: teleskop, fp: [0, .08, .3, .38], h: 1.5 }),
  tezgah: () => ({ ad: 'prototip tezgâhı', yap: prototipTezgahi, fp: [0, 0, .4, .78], h: 1.45 }),
  yildiz: (v) => ({ ad: 'yıldız haritası', yap: () => yildizHaritasiMasasi({ vurgu: v }), fp: [0, 0, .82, .82], h: 1.55 }),
  bant: (v) => ({ ad: 'ayırma bandı', yap: () => ayirmaBandi({ uzunluk: 2.6, vurgu: v }), fp: [.2, 0, 1.55, .42], h: 1.35, anim: true }),
  lamba: () => ({ ad: 'halka ışığı', yap: halkaIsigi, fp: [0, 0, .25, .25], h: 1.7 }),
};

/* ---------- oda kompozisyonları ---------- */
// Ana eşya önce, sonra ortak çerçeve (dikme, tava, ızgara, panel, bitki, zemin ızgarası). Yerleşemeyen eşya B.yok'a düşer.

const duvarlar = (B, adlar, liste) => liste.forEach(([s, t]) => duvarEkle(B, adlar, s, t));

const KOMPOZISYON = {
  gorsel: (({ ekranDenemeRafi, paletPanosu }) => (B) => {
    // Kolun duvardan öne çıkardığı ekran dahil tüm derinliği boş tut.
    duvarEkle(B, 'sol', { ad: 'kollu önizleme ekranı', yap: provaEkrani,
      gen: 2.34, der: 1.18, h: 2.24, y0: .86, y1: 2.24 }, -.85);
    // Ajanın solunda, çalışma yüzeyi kameraya dönük bir yan cep.
    // U kokpit: prova masası masanın soluna L dönüşü olur, yüzü ajana (+x) bakar; masa bölgesine bilerek bitişik.
    const prova = { ad: 'arayüz prova masası', yap: () => arayuzProvaMasasi({ vurgu: B.v }),
      fp: [0, 0, 1.33, .65], h: 1.09 };
    // Odadaki en soldaki masaya bitişir (tek ajanda x = −1,9·1,15/2 − .65 − .04); duvara sığmazsa eski yerleştirme.
    const solMasa = B.masalar.filter((m) => !m.ayak).sort((p, q) => p.x - q.x)[0] ?? { x: 0, lz: -B.hd + 2.15, olcek: 1.15 };
    const provaX = solMasa.x - (1.9 * solMasa.olcek / 2 + .65 + .04);
    const provaZ = solMasa.lz + .75;
    if (provaX - .65 > -B.hw + .5) {
      B.yerlesik.push({ r: yerNesnesi(prova, provaX, provaZ, SOL), sahip: null });
      kur(B, prova, provaX, provaZ, SOL, 0);
    } else {
      zeminEkle(B, prova, -B.hw + 2.20, B.hd - B.oda.d0 / 2 + .8, .30, 2.5);
    }
    zeminEkle(B, { ad: 'duyarlı deneme rafı', yap: ekranDenemeRafi,
      fp: [0, 0, 1.27, .42], h: 1 }, B.hw - 1.85, -.25, .22, 1.5);
    duvarEkle(B, 'arka', asili('renk ve yazı örnek panosu', () => paletPanosu({ vurgu: B.v }),
      1.80, .82, 1.56), B.hw - 3.05);
  })(await import('./mobilya.js')),
  kod: (({ incelemeModulu }) => (B) => {
    let ekranMat;
    function kaset(test, olcek) {
      return {
        ad: test ? 'sınır testi kaseti' : 'kod farkı kaseti',
        gen: 2.36 * olcek, der: .51 * olcek, y: 1.55,
        y0: 1.55 - .61 * olcek, y1: 1.55 + .61 * olcek,
        anim: !ekranMat,
        yap() {
          const g = incelemeModulu({ test, vurgu: B.v });
          g.scale.setScalar(olcek);
          const ekran = g.getObjectByName('ekran');
          if (!ekranMat) {
            // Oda rozeti “ajan sayısı|etkin sayısı” anahtarını durum değişince yeniler.
            // İki yüz birleştirildikten sonra da aynı oda malzemesini kullanır.
            ekranMat = ekran.material.clone();
            g.userData.guncelle = () => {
              const etkin = B.oda.zeminAnahtar && !B.oda.zeminAnahtar.endsWith('|0');
              ekranMat.color.setScalar(etkin ? 1 : .57);
            };
            g.userData.guncelle();
          }
          ekran.material = ekranMat;
          return g;
        },
      };
    }
    // Sol duvarda +z kamerada sola düşer: önce fark, hemen sağında aynı satırın testi.
    for (const test of [false, true]) {
      const hedef = test ? -1.34 : 1.34;
      if (!duvarEkle(B, 'sol', kaset(test, 1), hedef, true)) {
        duvarEkle(B, ['sol', 'arka'], kaset(test, .72), hedef);
      }
    }
    duvarEkle(B, 'sol', S.izgara(1.35, .26, .59), -1.34);
    duvarEkle(B, 'arka', S.sunucu(B.v), 'son');
  })(await import('./mobilya.js')),
  tasarim: (({ eskizYelpazesi, paftaCekmecesi, planAkisPanosu }) => (B) => {
    function yelpaze(olcek) {
      return { ...asili('eskiz yelpazesi', () => {
        const g = eskizYelpazesi({ vurgu: B.v });
        g.scale.setScalar(olcek);
        return g;
      }, 2.65 * olcek, 1.76 * olcek, 1.52), der: .20 * olcek, dis: .03 * olcek };
    }
    // İkinci masa arka duvarı daraltırsa aynı üç baskı daha küçük basılır.
    if (!duvarEkle(B, 'arka', yelpaze(1), 'son', true)) {
      duvarEkle(B, ['arka', 'sol'], yelpaze(.65), 'son');
    }
    duvarEkle(B, 'sol', asili('plan akış panosu', planAkisPanosu, 1.7, 1.22, 1.42), 'son');
    const masa = S.cizim(B.v);
    zeminEkle(B, { ...masa, fp: [0, 0, .68, .51], yap: () => {
      const g = masa.yap();
      g.traverse(m => { if (m.isMesh) m.castShadow = false; });
      return g;
    } }, B.hw - 2.2, .6, -SOL, 1.8);
    zeminEkle(B, { ad: 'rulo pafta çekmecesi', yap: paftaCekmecesi,
      fp: [0, .02, 1.08, .47], h: 1.35 }, -B.hw + 2.17, B.hd - 3.48, .04, 3.2);
  })(await import('./mobilya.js')),
  arastirma(B) {
    const v = B.v;
    duvarEkle(B, 'sol', S.lomboz(1.68), 'bas');
    duvarEkle(B, 'sol', S.lomboz(1.68), 'son');
    duvarEkle(B, 'arka', S.konsol(v), 'son');
    duvarEkle(B, 'arka', S.tarama(1.6), 'bas');
    zeminEkle(B, S.yildiz(v), -B.hw + 2.7, B.hd - 2.5, 0, 2);
    zeminEkle(B, S.teleskop(), -B.hw + 1.1, 0, SOL, 1.8);
  },
  yazi(B) {
    const v = B.v;
    duvarEkle(B, 'sol', S.arsiv(), 'bas');
    duvarEkle(B, 'sol', S.arsiv(), 'bas');
    duvarEkle(B, 'arka', S.arsiv(), 'son');
    duvarEkle(B, 'arka', S.panel(1.6, .5, 1.3, v), 'bas');
    const k = duvarEkle(B, 'sol', S.koltuk(), 'son');
    zeminEkle(B, S.sehpa(), k ? k.x + 1.2 : -B.hw + 1.6, k ? k.z - .2 : B.hd - 1.8, 0, 1.2);
    zeminEkle(B, S.koltuk(), B.hw - 3, B.hd - 1.5, Math.PI, 1.5);
  },
  sosyal(B) {
    const v = B.v;
    duvarEkle(B, 'arka', S.akis(1.65), 'son');
    duvarEkle(B, 'arka', S.izleme(2, 1, v), 'bas');
    duvarEkle(B, 'sol', S.izleme(3, 1, v), 'bas');
    duvarEkle(B, 'sol', S.konsol(v), 'son');
    zeminEkle(B, S.lamba(), B.hw - 1.8, B.hd - 1.6, 0, 1.4);
  },
  'gun-sonu': (({ devirKasasi, alacakaranlikPenceresi }) => (B) => {
    let kunyeMat;
    // İmza: devir kasası sağ cepte, ağzı kameraya dönük. Künye ajan çalışırken parlar, boşta kısılır.
    zeminEkle(B, { ad: 'devir kasası', fp: [0, 0, .87, .48], h: .95, anim: true, yap() {
      const g = devirKasasi({ vurgu: B.v });
      g.scale.setScalar(1.12);
      const ekran = g.getObjectByName('ekran');
      if (!kunyeMat) {
        kunyeMat = ekran.material.clone();
        g.userData.guncelle = () => {
          const etkin = B.oda.zeminAnahtar && !B.oda.zeminAnahtar.endsWith('|0');
          kunyeMat.color.setScalar(etkin ? 1 : .6);
        };
        g.userData.guncelle();
      }
      ekran.material = kunyeMat;
      return g;
    } }, B.hw - 1.9, .35, .3, 1.6);
    // Arka duvarda günün kapandığı ufuk; takvim yarına zaman bağlamı verir, kanepe işin bittiği durak.
    duvarEkle(B, 'arka', { ...asili('alacakaranlık penceresi', alacakaranlikPenceresi, 2.56, .96, 1.70),
      der: .13, dis: 0 }, 'son');
    const k = duvarEkle(B, 'sol', S.kanepe(), .2);
    duvarEkle(B, 'sol', S.takvim(B.v, 1.62), k ? k.c : 'son');
    // Sehpa kanepenin önünde; ön köşedeki bitkinin kapak gölgesini üstüne alır.
    // Sehpa kanepenin ortasına, önünden 41 cm uzağa; bitkiyle arası açılır.
    if (k) zeminEkle(B, S.sehpa(), k.x + .41 + .6 + .36, k.z, 0, .3);
    // Hidroponik raf: arka duvarın başında, sessizce (yer yoksa konmaz).
    duvarEkle(B, 'arka', S.hidro(), 'bas', true);
  })(await import('./mobilya.js')),
  atolye: (({ servisBeslemesi, ayarHatti, ayarKonsolu, kumpasPanosu, parcaArabasi }) => (B) => {
    // Üç parça tek duvar aralığı ister; kapı ve masa engelleri rakorları birbirinden ayırmaz.
    function ayarDuzenegi() {
      const g = new THREE.Group();
      const besleme = servisBeslemesi();
      besleme.position.set(1.05, 1.62, 0);
      const hat = ayarHatti();
      hat.position.x = 1.05;
      const konsol = ayarKonsolu({ vurgu: B.v });
      konsol.position.x = -.95;
      g.add(besleme, hat, konsol);
      return g;
    }
    duvarEkle(B, 'sol', { ad: 'besleme, vana ve ayar konsolu', yap: ayarDuzenegi,
      gen: 3.80, der: .72, h: 2.42 }, 'bas');
    // Sol duvar dibini bitkiye ayır; tüp kapağının gölgesi tezgâh ayağına düşer.
    zeminEkle(B, S.tezgah(), -B.hw + 1.75, B.hd - 3.05, -.05, 1.4);
    duvarEkle(B, 'arka', { ...asili('kumpas panosu', kumpasPanosu, 1.44, 1.02, 1.67),
      der: .23, dis: .04 }, 'son');
    zeminEkle(B, { ad: 'numune parça arabası', yap: parcaArabasi,
      fp: [0, 0, .95, .46], h: 1.00 }, B.hw - 1.80, B.hd - 2.60, -.20, 1.5);
  })(await import('./mobilya.js')),
  bakim(B) {
    const v = B.v;
    duvarEkle(B, 'sol', S.tank(), 'bas');
    duvarEkle(B, 'sol', S.tank(), 'bas');
    duvarEkle(B, 'arka', S.alet(1.65), 'son');
    duvarEkle(B, 'arka', S.tarama(1.6), 'son');
    duvarEkle(B, 'sol', S.depolama(), 'son');
    zeminEkle(B, S.sandik(), B.hw - 1.7, -.2, .2, 1.5);
  },
  posta(B) {
    const v = B.v;
    duvarEkle(B, 'arka', S.raf(4, 1.4, v), 'bas');
    duvarEkle(B, 'arka', S.raf(4, 1.4, v), 'bas');
    duvarEkle(B, 'arka', S.postaTupu(), 'son');
    duvarEkle(B, 'sol', S.raf(3, 1.4, v), 'orta');
    zeminEkle(B, S.bant(v), -B.hw + 3.2, B.hd - 2.6, 0, 2);
    zeminEkle(B, S.paket(), B.hw - 1.5, .3, .3, 1.5);
  },
  veri(B) {
    const v = B.v;
    duvarEkle(B, 'sol', S.sunucu(v, 0), 'bas');
    duvarEkle(B, 'sol', S.sunucu(v, 1), 'bas');
    duvarEkle(B, 'sol', S.sunucu(v, 2), 'bas');
    duvarEkle(B, 'sol', S.soguk(v), 'son');
    duvarEkle(B, 'arka', S.sunucu(v, 1), 'bas');
    duvarEkle(B, 'arka', S.teknik(0, 1.65), 'son');
  },
};

// Bilinmeyen oda: tohumlu, dengeli dolgu (bir ana duvar eşyası + bir yan eşya).
function genelKomp(B) {
  const r = tohum(B.oda.id);
  const v = B.v;
  const secim = Math.floor(r() * 3);
  duvarEkle(B, 'arka', S.konsol(v), 'son');
  duvarEkle(B, 'arka', secim === 1 ? S.teknik(1, 1.65) : S.tarama(1.6), 'bas');
  if (secim === 0) {
    duvarEkle(B, 'sol', S.raf(3, 1.4, v), 'bas');
    duvarEkle(B, 'sol', S.dolap(), 'son');
  } else if (secim === 1) {
    duvarEkle(B, 'sol', S.boru(2.8, 1.05, [v, RENK.cyan, B.v2]), 'bas');
    duvarEkle(B, 'sol', S.sunucu(v, 0), 'son');
  } else {
    duvarEkle(B, 'sol', S.tank(), 'bas');
    duvarEkle(B, 'sol', S.depolama(), 'son');
  }
  zeminEkle(B, S.sandik(), B.hw - 1.7, -.2, .25, 1.6);
}

// CEO hub: arka-sol köşede görev dağıtım panosu (oda imzası), karşı köşede tek konsol, sol duvarda oturma köşesi
// ve kanepedeki uzay kedisi (maskot), sağda toplantı masası, bitkiler. Turuncu yalnız panonun sürgüsünde; ikincil ışık cyan.
function hubKomp(B) {
  const v = B.v;
  // Pano köşe duvarının sol ucunda: sağ ucu kameradan bakınca mevcut ayaklı panonun arkasında kalır.
  duvarEkle(B, 'arkaSol', { ...asili('görev dağıtım panosu', () => gorevDagitimPanosu({ vurgu: v }), 2.3, 1.24, 1.5),
    der: .14, dis: 0 }, -.75);
  duvarEkle(B, 'arkaSag', S.konsol(B.v2), 'bas');
  duvarEkle(B, 'arka', S.panel(2.0, .5, 1.25, B.v2), 'son');
  duvarEkle(B, 'arka', S.panel(2.0, .5, 1.25, B.v2), 'bas');
  duvarEkle(B, 'arka', S.tava(3), 'son');
  const k = duvarEkle(B, 'sol', S.kanepe(), 'orta');
  duvarEkle(B, 'sol', S.panel(2.4, .5, 1.3, B.v2), 'orta');
  if (k) {
    // Maskot: kanepenin kameraya yakın minderinde oturur (görev almaz). Birleştirmeden sonra köke eklenir.
    const a = Math.atan2(k.N[0], k.N[1]);
    const [lx, lz] = [-.5, .1];
    B.maskot = uzayKedisi({ hafif: B.hafif, yon: a - .55 });
    B.maskot.scale.setScalar(1.3);
    B.maskot.position.set(k.x + lx * Math.cos(a) + lz * Math.sin(a), ZEMIN_Y + .42, k.z - lx * Math.sin(a) + lz * Math.cos(a));
    B.animli.push(B.maskot);
    const sh = zeminEkle(B, S.sehpa(), k.x + 1.5, k.z, 0, 1);
    if (sh) {
      zeminEkle(B, S.koltuk(), sh.x, sh.z + 1.25, Math.PI, .6);
      zeminEkle(B, S.koltuk(), sh.x, sh.z - 1.25, 0, .6);
    }
  }
  duvarEkle(B, 'sol', S.dikme(v), 'bas');
  zeminEkle(B, S.bitki(), -B.hw + 1.2, -2.4, 0, 1.6);
  zeminEkle(B, S.bitki(), -B.hw + 1.2, 2.4, 0, 1.6);
  zeminEkle(B, S.bitki(), B.hw - 2.6, -B.hd + 2.4, 0, 1.8);
  // Masa 0,9 birim öne alınır; sağ kapıdan CEO masasına giden yol tabure arkasından rahat geçer.
  const m = zeminEkle(B, S.toplanti(), B.hw - 3.0, 1.7, 0, 1);
  // Dört tabure 90° arayla, kamera eksenine 45° kaydırılmış (masanın üstü açık kalır), yarıçap 1,6.
  const TABURELER = [75, 165, 255, 345].map((d) => [1.6 * Math.sin(d * Math.PI / 180), 1.6 * Math.cos(d * Math.PI / 180)]);
  if (m) TABURELER.forEach(([dx, dz]) => zeminEkle(B, S.tabure(), m.x + dx, m.z + dz, 0, .3));
  zeminEkle(B, S.izgaraZemin(), -B.hw + 2.2, B.hd * .35, SOL, 2.5);
  zeminEkle(B, S.izgaraZemin(), B.hw * .55, -B.hd + 1.7, 0, 2.5);
  // Hidroponik raf: sol duvarın sonunda, sessizce (yer yoksa konmaz).
  duvarEkle(B, 'sol', S.hidro(), 'son', true);
}

// Minderli keson: ikilinin dış ucuna, tek masanın sağına. Kapı yolunu kesiyor ya da duvara sığmıyorsa konmaz.
// Görsel Atölye'de kokpitin sağ kanadını cihaz rafı tamamlar; keson araya 18 cm ölü boşluk bırakırdı.
function kesonlariKur(B, masalar) {
  if (B.oda.cam || B.oda.id === 'arastirma' || B.oda.id === 'gorsel') return;
  const keson = { ad: 'minderli keson', yap: minderliKeson, fp: [0, 0, .28, .32], h: .63 };
  const odaMasalari = masalar.filter((q) => q.oda === B.oda.id);
  for (const m of odaMasalari.filter((q) => !q.ayak)) {
    const yon = m.yan === 'sag' ? -1 : 1;   // ikilide iç yan bitişik tablaya bakar: keson dış uca gider
    const x = m.x + yon * (1.9 * m.olcek / 2 + .1 + .28);
    const z = m.lz + .9 * m.olcek;
    const r = dortgen(x, z, .28, .32, 0);
    if (Math.abs(x) + .28 > B.hw - .5) continue;
    if (B.engeller.some((e) => e.kapi && kesisir(r, e))) continue;
    // Komşu masanın tablasına (ayrı yerleşimde) girmesin.
    if (odaMasalari.some((q) => q !== m && !q.ayak && kesisir(r, dortgen(q.x, q.lz + .9 * q.olcek, .95 * q.olcek, .52, 0), .05))) continue;
    B.yerlesik.push({ r, sahip: null });
    kur(B, keson, x, z, 0, 0);
  }
}

function ortakKomp(B) {
  const v = B.v;
  // Üst: kablo tavaları (uzun, sığmazsa kısa).
  for (const [ad, t] of [['arka', 'orta'], ['arka', 'bas'], ['arka', 'son'], ['sol', 'orta'], ['sol', 'bas']]) {
    if (!duvarEkle(B, ad, S.tava(1.8), t, true)) duvarEkle(B, ad, S.tava(1.2), t, true);
  }
  // Alt: süpürgelik hizasında ışıklı şeritler ve havalandırma ızgaraları.
  for (const [ad, t] of [['arka', 'bas'], ['arka', 'son'], ['arka', 'orta'], ['sol', 'orta']]) duvarEkle(B, ad, S.panel(1.5, .2, .42, v), t, true);
  duvarEkle(B, 'sol', S.izgara(.9, .6, 1.2), 'orta', true);
  duvarEkle(B, 'arka', S.izgara(.9, .6, 1.3), 'son', true);
  duvarEkle(B, 'arka', S.panel(1.6, .5, 1.2, v), 'orta', true);
  // Tezgâh düzeninde depolama kişiye, kesona taşındı: ortak dolap yalnız Araştırma ve cam odada kalır.
  if (!B.keson || B.oda.id === 'arastirma' || B.oda.cam) duvarEkle(B, 'sol', S.dolap(), 'son', true);
  zeminEkle(B, S.bitki(), -B.hw + 1.3, B.hd - 2.4, 0, 2);
  if (!B.oda.cam) zeminEkle(B, S.izgaraZemin(), -B.hw + 1.1, B.hd * .2, SOL, 3);
}

/* ---------- birleştirme ---------- */

// Aynı malzeme + gölge ayarı + öznitelik imzalı statik parçaları tek mesh'e toplar; saydam, instanced ve dönen parça kalır.
function birlestir(kok) {
  kok.updateMatrixWorld(true);
  const ters = new THREE.Matrix4().copy(kok.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const gruplar = new Map();
  kok.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.name === 'pervane' || Array.isArray(m.material)) return;
    if (m.material.transparent || m.renderOrder) return;
    const g = m.geometry;
    const imza = Object.keys(g.attributes).sort().join(',') + (g.index ? 'i' : 'n');
    const anahtar = `${m.material.uuid}|${m.castShadow}|${m.receiveShadow}|${imza}`;
    if (!gruplar.has(anahtar)) gruplar.set(anahtar, { malzeme: m.material, golge: m.castShadow, alici: m.receiveShadow, mesh: [], geo: [] });
    const t = gruplar.get(anahtar);
    t.mesh.push(m);
    t.geo.push(g.clone().applyMatrix4(rel.multiplyMatrices(ters, m.matrixWorld)));
  });
  for (const t of gruplar.values()) {
    const birlesik = t.geo.length > 1 ? mergeGeometries(t.geo, false) : t.geo[0];
    if (t.geo.length > 1) t.geo.forEach((g) => g.dispose());
    if (!birlesik) continue;
    t.mesh.forEach((m) => m.parent.remove(m));
    const mesh = new THREE.Mesh(birlesik, t.malzeme);
    mesh.castShadow = t.golge;
    mesh.receiveShadow = t.alici;
    kok.add(mesh);
  }
  // Boşalan eşya grupları silinir.
  const temizle = (d) => {
    for (const c of [...d.children]) {
      if (!c.isGroup) continue;
      temizle(c);
      if (!c.children.length) d.remove(c);
    }
  };
  temizle(kok);
}

/* ---------- şerit denetimi (yalnız ?denetim=1) ---------- */
// 1 birim ≈ 68 cm. Sandalye arkası en az 1,1 birim; kapıdan masa önüne en dar geçiş en az 1,32 birim (≈ 90 cm).
// Yöntem: 5 cm ızgara, engellere öklid uzaklık dönüşümü, en geniş yol için eşik üzerinde ikili arama + BFS.
// Python karşılığı: mobilya_analiz.py (aynı sonucu verir).
const SERIT = { coz: .05, arkaEn: 1.1, gecitEn: 1.32, sandalyeArka: .43 * 1.15, masaOn: 1.35 * 1.15, ceoOlcek: 1.2, tablaYari: 1.9 * 1.15 / 2 };

// Dışbükey dörtgen içinde mi: her kenarda çapraz çarpım, çokgenin yönüyle aynı işaret.
function dortgenIcindeMi(px, pz, k) {
  let alan = 0;
  for (let i = 0; i < 4; i++) alan += k[i][0] * k[(i + 1) % 4][1] - k[(i + 1) % 4][0] * k[i][1];
  const yon = alan >= 0 ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = k[i];
    const [bx, bz] = k[(i + 1) % 4];
    if (((bx - ax) * (pz - az) - (bz - az) * (px - ax)) * yon < -1e-9) return false;
  }
  return true;
}

// Denetimde engel sayılan eşya: zemin düzlemi, ince parça ve baş üstü (≥ 1,6) eşya yürümeyi kesmez.
function serbestlikEngeli(e) {
  const [x0, z0, x1, z1] = e.yerel;
  return !(e.duz || Math.min(x1 - x0, z1 - z0) < .16 || e.ad === 'tava' || e.yb >= 1.6);
}

// Engel kümesine uzaklık dönüşümü: Felzenszwalb, iki geçiş. Dönen değer hücre cinsinden kare uzaklık.
function uzaklikDonusumu(dolu, W, H) {
  const SONSUZ = 1e12;
  const f = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) f[i] = dolu[i] ? 0 : SONSUZ;
  const n = Math.max(W, H);
  const g = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const bir = (N) => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < N; q++) {
      let s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < N; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + g[v[k]];
    }
  };
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) g[y] = f[y * W + x];
    bir(H);
    for (let y = 0; y < H; y++) f[y * W + x] = d[y];
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) g[x] = f[y * W + x];
    bir(W);
    for (let x = 0; x < W; x++) f[y * W + x] = d[x];
  }
  return f;
}

// Oda ızgarası: duvar içi payı, masa/eşya dörtgenleri ve hologram çekirdeği engel sayılır.
function seritIzgarasi(B, masalar) {
  const { coz } = SERIT;
  const w = B.oda.w;
  const d = B.oda.d;
  const W = Math.round(w / coz);
  const H = Math.round(d / coz);
  const serbest = new Uint8Array(W * H).fill(1);
  const xs = (i) => -w / 2 + coz / 2 + i * coz;
  const zs = (j) => -d / 2 + coz / 2 + j * coz;
  for (const f of B.kenarlar) {
    const pay = f.yuksek ? .24 : .2;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        if ((xs(i) - f.a[0]) * f.N[0] + (zs(j) - f.a[1]) * f.N[1] < pay) serbest[j * W + i] = 0;
      }
    }
  }
  const engeller = [];
  for (const m of masalar) {
    if (B.oda.cam) {
      const yari = 2.6 * SERIT.ceoOlcek / 2 + 1;
      engeller.push([[m.x - yari, m.lz - .55], [m.x + yari, m.lz - .55], [m.x + yari, m.lz + 1.45 * SERIT.ceoOlcek], [m.x - yari, m.lz + 1.45 * SERIT.ceoOlcek]]);
    } else {
      const y = SERIT.tablaYari;
      engeller.push([[m.x - y, m.lz - SERIT.sandalyeArka], [m.x + y, m.lz - SERIT.sandalyeArka], [m.x + y, m.lz + SERIT.masaOn], [m.x - y, m.lz + SERIT.masaOn]]);
    }
  }
  for (const e of B.rapor) {
    if (!serbestlikEngeli(e)) continue;
    const [x0, z0, x1, z1] = e.yerel;
    const c = Math.cos(e.aci);
    const s = Math.sin(e.aci);
    engeller.push([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([lx, lz]) => [e.x + lx * c + lz * s, e.z - lx * s + lz * c]));
  }
  for (const k of engeller) {
    const i0 = Math.max(0, Math.floor((Math.min(...k.map((p) => p[0])) + w / 2) / coz) - 1);
    const i1 = Math.min(W - 1, Math.ceil((Math.max(...k.map((p) => p[0])) + w / 2) / coz) + 1);
    const j0 = Math.max(0, Math.floor((Math.min(...k.map((p) => p[1])) + d / 2) / coz) - 1);
    const j1 = Math.min(H - 1, Math.ceil((Math.max(...k.map((p) => p[1])) + d / 2) / coz) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (dortgenIcindeMi(xs(i), zs(j), k)) serbest[j * W + i] = 0;
  }
  if (B.oda.cekirdek) {
    const [cx, , cz] = B.oda.cekirdek;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (Math.hypot(xs(i) - cx, zs(j) - cz) < 1.4) serbest[j * W + i] = 0;
  }
  return { W, H, serbest, xs, zs };
}

// En geniş yol: kapı ağzından masa önüne, yarıçap eşiği üzerinde ikili arama + 8 komşulu BFS.
function enGenisYol(D, serbest, W, H, bas, son, kapiAgzi, masaAgzi, xs, zs) {
  const D2 = Float64Array.from(D);
  // Uçlar "ağız" sayılır: .75 yarıçapta serbest hücreler geniş kabul edilir; ölçülen, aradaki yolun en dar yeri.
  for (const [[ux, uz], hc] of [[kapiAgzi, bas], [masaAgzi, son]]) {
    if (!serbest[hc]) continue;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (serbest[j * W + i] && Math.hypot(xs(i) - ux, zs(j) - uz) <= .75) D2[j * W + i] = 9;
  }
  const onceki = new Int32Array(W * H);
  const kuyruk = new Int32Array(W * H);
  const bagli = (r) => {
    if (D2[bas] < r || D2[son] < r) return false;
    onceki.fill(-2);
    onceki[bas] = -1;
    let bas0 = 0;
    let son0 = 0;
    kuyruk[son0++] = bas;
    while (bas0 < son0) {
      const c = kuyruk[bas0++];
      if (c === son) return true;
      const cy = Math.floor(c / W);
      const cx = c - cy * W;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx;
          if (onceki[n] === -2 && D2[n] >= r) {
            onceki[n] = c;
            kuyruk[son0++] = n;
          }
        }
      }
    }
    return false;
  };
  let alt = 0;
  let ust = Math.min(1.6, D2[bas], D2[son]);
  if (!bagli(1e-6)) return { genislik: 0, yok: true };
  for (let n = 0; n < 18; n++) {
    const orta = (alt + ust) / 2;
    if (bagli(orta)) alt = orta;
    else ust = orta;
  }
  bagli(alt);
  const yol = [];
  for (let c = son; c !== -1; c = onceki[c]) yol.push(c);
  const ic = yol.filter((c) => D2[c] < 9);
  const aday = ic.length ? ic : yol;
  const dar = Math.min(...aday.map((c) => D2[c]));
  return { genislik: 2 * Math.min(dar, 1.5), yok: false };
}

// Oda başına: sandalye arkası boşluğu (en küçük) ve kapı→masa önü en dar geçiş. İhlal listesi de döner.
function seritDenetimi(B, masalar) {
  const { coz } = SERIT;
  const odaMasalari = masalar.filter((m) => m.oda === B.oda.id);
  const { W, H, serbest, xs, zs } = seritIzgarasi(B, odaMasalari);
  const dolu = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) dolu[j * W + i] = (!serbest[j * W + i] || i === 0 || j === 0 || i === W - 1 || j === H - 1) ? 1 : 0;
  }
  const D = uzaklikDonusumu(dolu, W, H);
  for (let i = 0; i < D.length; i++) D[i] = Math.sqrt(D[i]) * coz;
  const sutun = (x) => Math.max(0, Math.min(W - 1, Math.round((x - xs(0)) / coz)));
  const satir = (z) => Math.max(0, Math.min(H - 1, Math.round((z - zs(0)) / coz)));
  const hucre = (x, z) => satir(z) * W + sutun(x);
  const sonuc = { arka: Infinity, gecit: Infinity, ihlal: [] };
  for (const m of odaMasalari) {
    // Sandalye arkası: sırttan duvara/eşyaya doğru, sandalye genişliğinde şeritte kesintisiz boş mesafe.
    const arkaZ = m.lz - (B.oda.cam ? .55 : SERIT.sandalyeArka);
    let bos = 0;
    for (let z = arkaZ - coz; z > -B.hd; z -= coz) {
      if (![-.35, 0, .35].every((dx) => serbest[hucre(m.x + dx, z)])) break;
      bos += coz;
    }
    sonuc.arka = Math.min(sonuc.arka, bos);
    if (bos < SERIT.arkaEn) sonuc.ihlal.push(`sandalye arkası ${Math.round(bos * 68)} cm (x ${m.x.toFixed(2)})`);
    for (const k of B.oda.kapilar ?? []) {
      if (typeof k.nx !== 'number') continue;
      const kapiAgzi = [k.x + k.nx * .9, k.z + k.nz * .9];
      const on = m.lz + (B.oda.cam ? 1.45 * SERIT.ceoOlcek : SERIT.masaOn) + .7;
      const r = enGenisYol(D, serbest, W, H, hucre(...kapiAgzi), hucre(m.x, on), kapiAgzi, [m.x, on], xs, zs);
      sonuc.gecit = Math.min(sonuc.gecit, r.genislik);
      if (r.genislik < SERIT.gecitEn) sonuc.ihlal.push(`kapı→masa geçişi ${Math.round(r.genislik * 68)} cm (x ${m.x.toFixed(2)})${r.yok ? ' · yol yok' : ''}`);
    }
  }
  return sonuc;
}

export function dekorKur(odalar, { hafif = false, masalar = [], denetim = false, tezgah = false } = {}) {
  const animli = [];
  const rapor = {};
  for (const oda of odalar) {
    if (!oda.grup) continue;
    const B = baglamKur(oda, masalar, hafif, denetim);
    B.masalar = masalar.filter((q) => q.oda === oda.id);   // oda masaları (bağlam karması korunduğu için burada eklenir)
    B.keson = tezgah;
    if (tezgah) kesonlariKur(B, masalar);
    if (oda.cam || oda.id === 'ceo') hubKomp(B);
    else (KOMPOZISYON[oda.id] ?? genelKomp)(B);
    ortakKomp(B);
    duvarEkle(B, 'arka', S.dikme(B.v), 'bas');
    duvarEkle(B, 'arka', S.dikme(B.v), 'son');
    animli.push(...B.animli);
    if (denetim) {
      rapor[oda.id] = { yok: B.yok, ogeler: B.rapor, mesh: 0, serit: seritDenetimi(B, masalar) };
      for (const ihlal of rapor[oda.id].serit.ihlal) console.warn(`[denetim] ${oda.id}: ${ihlal}`);
    }
    birlestir(B.kok);
    if (B.maskot) B.kok.add(B.maskot);   // maskot birleştirilmez: kendi animasyonu var
    if (denetim) B.kok.traverse((m) => { if (m.isMesh) rapor[oda.id].mesh++; });
  }
  return {
    // Kare başına nesne üretmez: pervane dönüşü, bant dokusu kayması, LED kare değişimi.
    guncelle(t, dt, hareket = 1) {
      for (const g of animli) mobilyaGuncelle(g, t, hareket);
      sunucuLedGuncelle(t, hareket);
    },
    rapor,
  };
}
