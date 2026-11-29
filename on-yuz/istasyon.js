// Yörünge istasyonu kiti: uzay, ışık, modül kabuğu, geçitler, çalışma istasyonu, hafıza çekirdeği.
// Her şey çalışma anında üretilir; dışarıdan model ya da doku istenmez.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const RENK = Object.freeze({
  uzay: '#060a18',
  panel: '#e8ecf1',
  panelGolge: '#cdd4dd',
  guverte: '#b3bcc8',
  grafit: '#2b313b',
  grafitAcik: '#414a58',
  metal: '#8d98a5',
  turuncu: '#ff8a3d',
  cyan: '#62d6ff',
  yesil: '#5fd8a2',
  altin: '#f1c66b',
});

/* ---------- ortak yardımcılar ---------- */

const geometriOnbellek = new Map();
const malzemeOnbellek = new Map();

export function istasyonMat(renk, ek = {}) {
  const anahtar = renk + JSON.stringify(ek);
  if (!malzemeOnbellek.has(anahtar)) {
    malzemeOnbellek.set(anahtar, new THREE.MeshStandardMaterial({ color: renk, roughness: .56, metalness: .12, ...ek }));
  }
  return malzemeOnbellek.get(anahtar);
}

export function istasyonKutu(g, w, h, d, renk, x = 0, y = 0, z = 0, r = .045) {
  const anahtar = [w, h, d, r].join('|');
  if (!geometriOnbellek.has(anahtar)) {
    const yaricap = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
    geometriOnbellek.set(anahtar, new RoundedBoxGeometry(w, h, d, 2, yaricap));
  }
  const malzeme = typeof renk === 'string' ? istasyonMat(renk) : renk;
  const mesh = new THREE.Mesh(geometriOnbellek.get(anahtar), malzeme);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

export function istasyonParca(g, geometri, malzeme, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometri, malzeme);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

const mat = istasyonMat;
const kutu = istasyonKutu;
const BIRIM_SILINDIR = new THREE.CylinderGeometry(1, 1, 1, 28);
const BIRIM_KURE = new THREE.SphereGeometry(1, 32, 20);
const BIRIM_HALKA = new THREE.TorusGeometry(1, .025, 6, 64);
const BIRIM_DUZLEM = new THREE.PlaneGeometry(1, 1);

// Küçük, ışıklı (emissive) malzeme.
const isikMat = (renk, siddet = .6) => mat(renk, { emissive: renk, emissiveIntensity: siddet });

function silindir(g, yaricap, yukseklik, malzeme, x = 0, y = 0, z = 0) {
  const mesh = istasyonParca(g, BIRIM_SILINDIR, malzeme, x, y, z);
  mesh.scale.set(yaricap, yukseklik, yaricap);
  return mesh;
}

function tuvalYap(genislik, yukseklik) {
  const tuval = document.createElement('canvas');
  tuval.width = genislik;
  tuval.height = yukseklik;
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  return { tuval, x: tuval.getContext('2d'), doku };
}

// Deterministik küçük rastgele: sahne her açılışta aynı görünür.
function tohum(baslangic) {
  let n = baslangic >>> 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

/* ---------- kıta taslakları (Dünya ve hafıza küresi paylaşır) ---------- */

const KITALAR = [
  [[-168, 66], [-143, 71], [-126, 59], [-125, 49], [-117, 32], [-106, 23], [-97, 18], [-88, 22], [-82, 9], [-78, 9], [-84, 25], [-80, 32], [-68, 45], [-55, 53], [-64, 60], [-88, 63], [-103, 73], [-135, 72]],
  [[-81, 12], [-68, 11], [-60, 5], [-49, 0], [-35, -8], [-40, -20], [-52, -35], [-66, -56], [-73, -50], [-77, -25]],
  [[-52, 60], [-40, 62], [-20, 78], [-39, 84], [-61, 77]],
  [[-17, 36], [0, 37], [16, 33], [32, 31], [35, 20], [51, 12], [43, 0], [40, -15], [30, -34], [18, -35], [11, -18], [8, 4], [-7, 5], [-17, 17]],
  [[-10, 36], [-9, 44], [2, 51], [5, 58], [18, 72], [31, 70], [39, 59], [58, 58], [70, 72], [105, 77], [140, 69], [171, 65], [179, 53], [156, 48], [144, 36], [126, 38], [121, 23], [108, 20], [108, 8], [100, 2], [94, 16], [80, 7], [69, 25], [56, 25], [47, 35], [37, 42], [28, 41], [21, 38], [12, 45], [4, 43]],
  [[113, -22], [121, -17], [132, -12], [140, -17], [150, -25], [152, -36], [137, -39], [129, -32], [115, -35]],
  [[48, -13], [51, -16], [49, -25], [45, -23]],
  [[130, 32], [141, 45], [145, 43], [139, 32]],
  [[166, -34], [175, -40], [169, -47]],
];

// Çokgen içinde nokta testi (enlem-boylam düzleminde).
function kitadaMi(boylam, enlem) {
  for (const kita of KITALAR) {
    let icerde = false;
    for (let i = 0, j = kita.length - 1; i < kita.length; j = i++) {
      const [xi, yi] = kita[i];
      const [xj, yj] = kita[j];
      const keser = (yi > enlem) !== (yj > enlem) && boylam < (xj - xi) * (enlem - yi) / (yj - yi) + xi;
      if (keser) icerde = !icerde;
    }
    if (icerde) return true;
  }
  return false;
}

/* ---------- uzay ---------- */

function dunyaDokusuUret(hafif) {
  const G = hafif ? 1024 : 2048;
  const Y = G / 2;
  const { x, doku } = tuvalYap(G, Y);
  const gradyan = x.createLinearGradient(0, 0, 0, Y);
  gradyan.addColorStop(0, '#0f4a73');
  gradyan.addColorStop(.5, '#1d6fa0');
  gradyan.addColorStop(1, '#0f4a73');
  x.fillStyle = gradyan;
  x.fillRect(0, 0, G, Y);
  const px = (boylam) => (boylam + 180) / 360 * G;
  const py = (enlem) => (90 - enlem) / 180 * Y;
  // Önce sığ deniz ışıması, sonra kara: kıyılar yumuşak kalır.
  for (const gecis of [[28, '#3a9bb8', .5], [8, '#6f9e5f', 1]]) {
    x.shadowBlur = gecis[0] * G / 1024;
    x.shadowColor = gecis[1];
    x.fillStyle = gecis[1];
    x.globalAlpha = gecis[2];
    for (const kita of KITALAR) {
      x.beginPath();
      kita.forEach(([boylam, enlem], i) => (i ? x.lineTo(px(boylam), py(enlem)) : x.moveTo(px(boylam), py(enlem))));
      x.closePath();
      x.fill();
    }
  }
  x.shadowBlur = 0;
  // Çöl tonları: yalnız kara üzerine kırpılmış yumuşak lekeler.
  x.save();
  x.beginPath();
  for (const kita of KITALAR) {
    kita.forEach(([boylam, enlem], i) => (i ? x.lineTo(px(boylam), py(enlem)) : x.moveTo(px(boylam), py(enlem))));
    x.closePath();
  }
  x.clip();
  x.fillStyle = '#b9a97a';
  x.shadowColor = '#b9a97a';
  x.shadowBlur = 14 * G / 1024;
  x.globalAlpha = .9;
  for (const [boylam, enlem, yb, ye] of [[10, 23, 28, 8], [46, 24, 12, 7], [100, 42, 18, 6], [134, -26, 14, 8], [-108, 33, 8, 5], [24, -23, 8, 5]]) {
    x.beginPath();
    x.ellipse(px(boylam), py(enlem), yb * G / 360, ye * Y / 180, 0, 0, 7);
    x.fill();
  }
  x.restore();
  x.shadowBlur = 0;
  x.globalAlpha = .9;
  x.fillStyle = '#c9e2e4';
  x.fillRect(0, 0, G, Y * .03);
  x.fillRect(0, Y * .93, G, Y * .07);
  // Bulut şeritleri.
  const rastgele = tohum(829);
  x.globalAlpha = .5;
  x.strokeStyle = '#ffffff';
  x.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    x.lineWidth = (3 + rastgele() * 5) * G / 1024;
    const cx = rastgele() * G;
    const cy = Y * (.1 + rastgele() * .8);
    x.beginPath();
    x.ellipse(cx, cy, (20 + rastgele() * 90) * G / 1024, (3 + rastgele() * 10) * G / 1024, -.25, 0, Math.PI * 1.35);
    x.stroke();
  }
  x.globalAlpha = 1;
  doku.anisotropy = 4;
  doku.needsUpdate = true;
  return doku;
}

// Yön vektörü: d0 = varsayılan bakış yönü; u0 = kamera-yukarı; sağ = d0 x u0.
const BAKIS_YONU = new THREE.Vector3(-35.9, -52.5, -62.1).normalize();
const BAKIS_YUKARI = new THREE.Vector3(0, 1, 0).addScaledVector(BAKIS_YONU, -BAKIS_YONU.y).normalize();
const BAKIS_SAG = new THREE.Vector3().crossVectors(BAKIS_YONU, BAKIS_YUKARI).normalize();

const DUNYA_VERTEX = `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const DUNYA_FRAGMAN = `
uniform sampler2D harita;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  vec3 c = texture2D(harita, vUv).rgb;
  float d = dot(n, normalize(vec3(-.45, .1, .85)));
  float gun = smoothstep(-.12, .3, d);
  c *= mix(.16, 1.0, gun);
  float gri = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(gri), c, .95) * .95;
  float e = 1.0 - clamp(dot(n, normalize(vV)), 0.0, 1.0);
  c += vec3(.35, .74, 1.0) * (pow(e, 3.0) * .3 + pow(e, 7.0) * .9) * (.3 + .7 * gun);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function uzayKur(scene, { hafif = false } = {}) {
  // Arka plan: dikey gradyan; sis yok.
  const arka = tuvalYap(4, 256);
  const gradyan = arka.x.createLinearGradient(0, 0, 0, 256);
  gradyan.addColorStop(0, '#060a18');
  gradyan.addColorStop(1, '#0b1330');
  arka.x.fillStyle = gradyan;
  arka.x.fillRect(0, 0, 4, 256);
  arka.doku.needsUpdate = true;
  scene.background = arka.doku;
  scene.fog = null;

  // Gök grubu yalnız kameranın konumunu izler; yönü dünyaya sabittir.
  const gok = new THREE.Group();
  gok.name = 'Gök';
  scene.add(gok);

  // Yıldızlar: küre üzerinde seyrek dağılım; üç boy, renk köşe renginde.
  const rastgele = tohum(70431);
  const toplam = hafif ? 1200 : 2400;
  const boyDilimleri = [[.6, .8], [.28, 1.2], [.12, 1.8]];
  let uretilen = 0;
  boyDilimleri.forEach(([oran, boy], sira) => {
    const sayi = sira === boyDilimleri.length - 1 ? toplam - uretilen : Math.round(toplam * oran);
    uretilen += sayi;
    const konumlar = new Float32Array(sayi * 3);
    const renkler = new Float32Array(sayi * 3);
    const renk = new THREE.Color();
    for (let i = 0; i < sayi; i++) {
      const z = rastgele() * 2 - 1;
      const aci = rastgele() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      konumlar.set([Math.cos(aci) * r * 300, z * 300, Math.sin(aci) * r * 300], i * 3);
      const ton = rastgele();
      renk.set(ton < .65 ? '#c4dcff' : ton < .88 ? '#ffffff' : '#ffe2bd');
      renk.multiplyScalar(.55 + rastgele() * .45);
      renkler.set([renk.r, renk.g, renk.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(konumlar, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(renkler, 3));
    const yildizlar = new THREE.Points(geo, new THREE.PointsMaterial({
      size: boy, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false, fog: false,
    }));
    yildizlar.renderOrder = -20;
    yildizlar.frustumCulled = false;
    gok.add(yildizlar);
  });

  // Dünya: gök kubbede sabit yön; opak çizilir, her şeyin arkasında kalır.
  const MERKEZ_UZAKLIK = 220;
  const YARICAP = 100;
  const yon = BAKIS_YONU.clone().multiplyScalar(Math.cos(THREE.MathUtils.degToRad(35.5)))
    .addScaledVector(BAKIS_YUKARI, Math.sin(THREE.MathUtils.degToRad(35.5)))
    .addScaledVector(BAKIS_SAG, Math.sin(THREE.MathUtils.degToRad(2.5)))
    .normalize();
  const eksen = new THREE.Group();
  eksen.position.copy(yon).multiplyScalar(MERKEZ_UZAKLIK);
  gok.add(eksen);
  const tasiyici = new THREE.Group();
  eksen.add(tasiyici);
  const dunya = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 80), new THREE.ShaderMaterial({
    uniforms: { harita: { value: dunyaDokusuUret(hafif) } },
    vertexShader: DUNYA_VERTEX,
    fragmentShader: DUNYA_FRAGMAN,
    depthTest: false,
    depthWrite: false,
    fog: false,
  }));
  dunya.scale.setScalar(YARICAP);
  // Kameraya dönük yüz: boylam 20°, enlem 55°; kadrajda görünen alt kenar şeridi Afrika'nın güneyi ve okyanuslara denk gelir.
  const kameraYonu = yon.clone().negate();
  const fi = (20 + 180) / 360 * Math.PI * 2;
  const enl = THREE.MathUtils.degToRad(55);
  const yuz = new THREE.Vector3(-Math.cos(fi) * Math.cos(enl), Math.sin(enl), Math.sin(fi) * Math.cos(enl));
  const q1 = new THREE.Quaternion().setFromUnitVectors(yuz, kameraYonu);
  const izdus = (v) => v.clone().addScaledVector(kameraYonu, -v.dot(kameraYonu)).normalize();
  const kuzey = izdus(new THREE.Vector3(0, 1, 0).applyQuaternion(q1));
  const hedef = izdus(BAKIS_YUKARI);
  const roll = Math.atan2(new THREE.Vector3().crossVectors(kuzey, hedef).dot(kameraYonu), kuzey.dot(hedef)) + .3;
  tasiyici.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(kameraYonu, roll).multiply(q1));
  dunya.renderOrder = -10;
  dunya.frustumCulled = false;
  tasiyici.add(dunya);

  let sonZaman = 0;
  return {
    guncelle(camera, t = 0, hareket = 1) {
      gok.position.copy(camera.position);
      const gecen = Math.max(0, Math.min(1, t - sonZaman));
      sonZaman = t;
      dunya.rotation.y += gecen * .004 * hareket;
    },
  };
}

/* ---------- ışık ---------- */

export function isiklariKur(scene, { hafif = false } = {}) {
  // Son değerler önizlemede açık panellerin patlamadığı noktada seçildi.
  scene.add(new THREE.HemisphereLight('#cfe0ff', '#18223a', 1.0));
  const gunes = new THREE.DirectionalLight('#fff4e6', 2.8);
  gunes.position.set(-22, 40, 24);
  gunes.castShadow = true;
  const golgeBoy = hafif ? 1024 : 2048;
  gunes.shadow.mapSize.set(golgeBoy, golgeBoy);
  Object.assign(gunes.shadow.camera, { left: -32, right: 32, top: 26, bottom: -26, near: 5, far: 110 });
  gunes.shadow.bias = -.0002;
  gunes.shadow.normalBias = .016;
  gunes.shadow.radius = 4;
  scene.add(gunes);
  const dolgu = new THREE.DirectionalLight('#7fb8ff', .35);
  dolgu.position.set(30, 18, -10);
  scene.add(dolgu);
  return { gunes };
}

/* ---------- zemin ---------- */

let derzDokusu = null;

function derzDokusuAl() {
  if (derzDokusu) return derzDokusu;
  const { x, doku } = tuvalYap(256, 256);
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#c3ccd8';
  x.lineWidth = 3;
  x.strokeRect(1.5, 1.5, 253, 253);
  x.fillStyle = '#d3dae3';
  for (const [px, py] of [[16, 16], [240, 16], [16, 240], [240, 240]]) {
    x.beginPath();
    x.arc(px, py, 2.5, 0, 7);
    x.fill();
  }
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.anisotropy = 4;
  derzDokusu = doku;
  return doku;
}

export function zeminMalzemesi(oda) {
  // Ortak tuval, her oda kendi tekrar sayısıyla.
  const doku = derzDokusuAl().clone();
  doku.needsUpdate = true;
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.repeat.set(Math.max(1, Math.round(oda.w / 1.3)), Math.max(1, Math.round(oda.d / 1.3)));
  return new THREE.MeshStandardMaterial({
    color: oda.zemin ?? RENK.guverte,
    map: doku,
    roughness: .73,
    metalness: .13,
    emissive: oda.vurgu ?? RENK.cyan,
    emissiveIntensity: 0,
  });
}

/* ---------- çokgen kabuk: ortak geometri ve statik birleştirme ---------- */

const ZEMIN_Y = .11;
const DUVAR_Y = 2.6;
const ALCAK_Y = .26;
const BIRIM_KUTU = new THREE.BoxGeometry(1, 1, 1);
const KABUK_ONBELLEK = new Map();
const CAM_MALZEME = new THREE.MeshStandardMaterial({
  color: '#b5e7f4', transparent: true, opacity: .18, roughness: .3,
  metalness: .05, depthWrite: false, side: THREE.DoubleSide,
});

// Dış kenar a→b, iç normal N=(Tz,-Tx). Duvarın tamamı tabanın İÇİNDE kalır.
function kenarCercevesi(a, b) {
  const boy = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / boy;
  const tz = (b[1] - a[1]) / boy;
  return { a, b, boy, tx, tz, nx:tz, nz:-tx };
}

function kenarda(f, s, ic = 0) {
  return [f.a[0] + f.tx * s + f.nx * ic, f.a[1] + f.tz * s + f.nz * ic];
}

// Değişken kalınlıklı iç kenarların kesişimi: pah köşelerinde delik veya dışarı taşma olmaz.
function icKose(onceki, simdiki, onceKal, simdiKal) {
  const p = kenarda(onceki, onceki.boy, onceKal);
  const q = kenarda(simdiki, 0, simdiKal);
  const capraz = onceki.tx * simdiki.tz - onceki.tz * simdiki.tx;
  if (Math.abs(capraz) < 1e-8) return q;
  const t = ((q[0] - p[0]) * simdiki.tz - (q[1] - p[1]) * simdiki.tx) / capraz;
  return [p[0] + onceki.tx * t, p[1] + onceki.tz * t];
}

function cokgenPrizma(noktalar, alt, ust) {
  const sekil = new THREE.Shape(noktalar.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(sekil, { depth:ust - alt, bevelEnabled:false, steps:1, curveSegments:1 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, alt, 0);
  return geo;
}

function geometriTopla(yigin, geo, malzeme, golge = false, alici = true) {
  // Box/Cylinder indeksli, Extrude indekssizdir. Aynı attribute sözleşmesiyle birleştirilir.
  const ham = geo.index ? geo.toNonIndexed() : geo;
  if (ham !== geo) geo.dispose();
  ham.clearGroups();
  const anahtar = malzeme.uuid + '|' + golge + '|' + alici;
  if (!yigin.has(anahtar)) yigin.set(anahtar, { malzeme, golge, alici, parcalar:[] });
  yigin.get(anahtar).parcalar.push(ham);
}

function kutuTopla(yigin, malzeme, w, h, d, x, y, z, aci = 0, golge = false) {
  if (Math.min(w, h, d) <= 1e-6) return;
  const geo = BIRIM_KUTU.clone();
  geo.scale(w, h, d);
  geo.rotateY(aci);
  geo.translate(x, y, z);
  geometriTopla(yigin, geo, malzeme, golge);
}

function cubukTopla(yigin, malzeme, a, b, en, derinlik = en, normal = null) {
  const yon = new THREE.Vector3().subVectors(b, a);
  const boy = yon.length();
  if (boy < 1e-6) return;
  const geo = BIRIM_KUTU.clone();
  geo.scale(en, boy, derinlik);
  yon.divideScalar(boy);
  if (normal) {
    const sag = new THREE.Vector3().crossVectors(yon, normal).normalize();
    geo.applyMatrix4(new THREE.Matrix4().makeBasis(sag, yon, normal));
  } else {
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), yon));
  }
  geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  geometriTopla(yigin, geo, malzeme);
}

function kenarKutu(yigin, f, malzeme, s, y, ic, boy, yuk, kal) {
  const p = kenarda(f, s, ic);
  kutuTopla(yigin, malzeme, boy, yuk, kal, p[0], y, p[1], -Math.atan2(f.tz, f.tx));
}

function birlestir(yigin) {
  const sonuc = [];
  for (const { malzeme, golge, alici, parcalar } of yigin.values()) {
    const geometri = mergeGeometries(parcalar, false);
    parcalar.forEach(p => p.dispose());
    if (!geometri) throw new Error('İstasyonun statik geometrisi birleştirilemedi.');
    geometri.computeBoundingBox();
    geometri.computeBoundingSphere();
    sonuc.push({ geometri, malzeme, golge, alici });
  }
  return sonuc;
}

function birlesikleriEkle(g, liste) {
  for (const { geometri, malzeme, golge, alici } of liste) {
    const mesh = new THREE.Mesh(geometri, malzeme);
    mesh.name = golge ? 'Kabuk gövdesi' : 'Birleşik donanım';
    mesh.castShadow = golge;
    mesh.receiveShadow = alici;
    if (malzeme.transparent) mesh.renderOrder = 2;
    g.add(mesh);
  }
}

function duvarAyakIzi(f, bas, son, kal, icBas, icSon) {
  return [kenarda(f, bas), kenarda(f, son),
    son > f.boy - 1e-6 ? icSon : kenarda(f, son, kal),
    bas < 1e-6 ? icBas : kenarda(f, bas, kal)];
}

function kapilariKenarinda(oda, f) {
  return (oda.kapilar ?? []).map(k => ({ ...k, s:(k.x - f.a[0]) * f.tx + (k.z - f.a[1]) * f.tz }))
    .filter(k => Math.abs((k.x - f.a[0]) * f.nx + (k.z - f.a[1]) * f.nz) < 1e-5
      && k.s > 0 && k.s < f.boy)
    .sort((a, b) => a.s - b.s);
}

function duvarAraliklari(boy, kapilar) {
  const sonuc = [];
  let imlec = 0;
  for (const k of kapilar) {
    const bas = Math.max(0, k.s - k.gen / 2 - .08);
    const son = Math.min(boy, k.s + k.gen / 2 + .08);
    if (bas > imlec + 1e-6) sonuc.push([imlec, bas]);
    imlec = Math.max(imlec, son);
  }
  if (imlec < boy - 1e-6) sonuc.push([imlec, boy]);
  return sonuc;
}

// Altıgen, üstü açık kesit. Net yürüyüş genişliği gen; net tepe yüksekliği yaklaşık 2.2.
// Kapılar ve tüp nervürleri aynı kesiti paylaşır; iki uçta fazladan bir bağlantı parçası gerekmez.
function tupKesiti(gen) {
  const yari = gen / 2 + .04;
  return [[-yari, ZEMIN_Y], [yari, ZEMIN_Y], [yari, 1.91],
    [yari - .26, 2.35], [-yari + .26, 2.35], [-yari, 1.91]];
}

function kapiUstu(yigin, f, k, kal, malzeme) {
  const yari = k.gen / 2 + .08;
  const tepe = yari - .26;
  const profil = [[-yari, 1.91], [-tepe, 2.39], [tepe, 2.39],
    [yari, 1.91], [yari, ZEMIN_Y + DUVAR_Y], [-yari, ZEMIN_Y + DUVAR_Y]];
  // Yerel +z içeri bakar; sağ elli dönüş için yerel x kenar teğetinin tersidir.
  const sekil = new THREE.Shape(profil.map(([s, y]) => new THREE.Vector2(-s, y)));
  const geo = new THREE.ExtrudeGeometry(sekil, { depth:kal, bevelEnabled:false, steps:1, curveSegments:1 });
  const donus = new THREE.Matrix4().makeBasis(new THREE.Vector3(-f.tx, 0, -f.tz),
    new THREE.Vector3(0, 1, 0), new THREE.Vector3(f.nx, 0, f.nz));
  const p = kenarda(f, k.s);
  donus.setPosition(p[0], 0, p[1]);
  geo.applyMatrix4(donus);
  geometriTopla(yigin, geo, malzeme, true);
}

function kapiKur(yigin, f, k, kal, yuksek, duvarMal, hafif) {
  const kilit = k.tur === 'hava-kilidi';
  const cerceve = mat(RENK.panel);
  const isik = isikMat(kilit ? RENK.turuncu : RENK.cyan, .8);
  const kesit = tupKesiti(k.gen);
  const normal = new THREE.Vector3(f.nx, 0, f.nz);
  const nokta = (s, y, ic) => {
    const p = kenarda(f, k.s + s, ic);
    return new THREE.Vector3(p[0], y, p[1]);
  };
  // Alt yatay kenar eşiktir; iki dikme ve üst pahlar ince, açık renkli çerçevedir.
  for (let i = 1; i < kesit.length; i++) {
    const a = kesit[i];
    const b = kesit[(i + 1) % kesit.length];
    cubukTopla(yigin, cerceve, nokta(...a, kal / 2), nokta(...b, kal / 2), .08, kal, normal);
  }
  for (const s of [-1, 1]) {
    kenarKutu(yigin, f, isik, k.s + s * (k.gen / 2 + .015), 1.02, kal + .003, .022, 1.66, .008);
    if (kilit) kenarKutu(yigin, f, isik, k.s + s * (k.gen / 2 + .04), .38, kal + .008, .08, .3, .016);
  }
  kenarKutu(yigin, f, isik, k.s, 2.315, kal + .005, k.gen - .44, .025, .012);
  kenarKutu(yigin, f, mat(RENK.panelGolge), k.s, .112, kal / 2, k.gen, .004, kal);
  kenarKutu(yigin, f, isik, k.s, .117, kal / 2, k.gen - .16, .006, .035);
  if (kilit && !hafif) {
    for (const s of [-.42, 0, .42]) {
      kenarKutu(yigin, f, isik, k.s + s, .115, kal + .14, .18, .006, .07);
    }
  }
  if (yuksek) kapiUstu(yigin, f, k, kal, duvarMal);
}

function duvarKur(yigin, oda, f, yuksek, kal, icBas, icSon, hafif) {
  const kapilar = kapilariKenarinda(oda, f);
  const araliklar = duvarAraliklari(f.boy, kapilar);
  const duvarMal = mat(oda.cam ? RENK.panelGolge : (oda.duvar ?? RENK.panel));
  const panel = mat(RENK.panel);
  const grafit = mat(RENK.grafit);
  const derz = mat(RENK.panelGolge);
  const cyan = isikMat(RENK.cyan, .8);
  const vurgu = isikMat(oda.vurgu ?? RENK.cyan, .35);
  for (const [bas, son] of araliklar) {
    const iz = duvarAyakIzi(f, bas, son, kal, icBas, icSon);
    const boy = son - bas;
    const orta = (bas + son) / 2;
    if (yuksek) {
      geometriTopla(yigin, cokgenPrizma(iz, ZEMIN_Y, ZEMIN_Y + DUVAR_Y), duvarMal, true);
      // Bir mm yüzey kaplaması derinlik çakışmasını önler; ana duvarın iç yüzü .24'tür.
      kenarKutu(yigin, f, grafit, orta, .165, kal - .011, Math.max(.01, boy - .12), .1, .024);
      kenarKutu(yigin, f, cyan, orta, 2.61, kal + .001, Math.max(.01, boy - .28), .02, .004);
      if (!hafif && boy > 1.2) {
        const adet = Math.floor(boy / 2.6);
        for (let i = 1; i <= adet; i++) {
          kenarKutu(yigin, f, derz, bas + boy * i / (adet + 1), 1.48, kal + .001, .025, 2.12, .004);
        }
        kenarKutu(yigin, f, vurgu, orta, .94, kal + .002, Math.min(1.4, boy - .3), .035, .004);
      }
    } else {
      const govdeUst = ZEMIN_Y + (oda.cam && !hafif ? .1 : .24);
      geometriTopla(yigin, cokgenPrizma(iz, ZEMIN_Y, govdeUst), panel);
      if (oda.cam && !hafif) {
        kenarKutu(yigin, f, CAM_MALZEME, orta, ZEMIN_Y + .18, kal / 2, Math.max(.01, boy - .12), .16, .025);
      }
      // Ön/sağ ve ön-sol pahın toplam yüksekliği .26: karakter ve masa önünü kapatmaz.
      kenarKutu(yigin, f, cyan, orta, ZEMIN_Y + ALCAK_Y - .012, kal / 2, Math.max(.01, boy - .12), .024, .028);
    }
    // Zemindeki çevre kılavuzu kapı aralığını kesmez; yürüyüş hattı .4 içeridedir.
    if (!hafif && boy > 1) {
      kenarKutu(yigin, f, vurgu, orta, .114, .42, Math.min(boy - .4, oda.cam ? 2.2 : 1.25), .006, .035);
    }
  }
  for (const k of kapilar) kapiKur(yigin, f, k, kal, yuksek, duvarMal, hafif);
}

// Taç duvarın arka üç yüzünü izler; bütün dikmeler dış çevrededir, CEO önünde kolon yoktur.
function hubTaciKur(yigin, kenarlar, kalinliklar) {
  // Taç duvarla aynı .24 kesittedir; üst üste gelen kaplama yüzleri titreşmez.
  const panel = mat(RENK.panel, { polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 });
  const isik = isikMat(RENK.cyan, .8);
  const yumusakIsik = isikMat('#e5f8ff', .35);
  const arka = kenarlar.filter(f => f.a[1] < 0 && f.b[1] < 0 && f.nz > .1);
  for (const f of arka) {
    // Köşelerde taç da duvarla aynı iç miteri kullanır.
    const i = kenarlar.indexOf(f);
    const once = kenarlar[(i + kenarlar.length - 1) % kenarlar.length];
    const sonra = kenarlar[(i + 1) % kenarlar.length];
    const onceKal = kalinliklar[(i + kenarlar.length - 1) % kenarlar.length];
    const sonraKal = kalinliklar[(i + 1) % kenarlar.length];
    const iz = duvarAyakIzi(f, 0, f.boy, .24, icKose(once, f, onceKal, .24), icKose(f, sonra, .24, sonraKal));
    geometriTopla(yigin, cokgenPrizma(iz, 2.49, 2.71), panel);
    kenarKutu(yigin, f, isik, f.boy / 2, 2.495, .242, Math.max(.1, f.boy - .12), .025, .008);
    // Açık taçtaki yumuşak şerit, ince cyan alt çizgiyi tamamlar; iç düzlem değişmez.
    kenarKutu(yigin, f, yumusakIsik, f.boy / 2, 2.665, .242, Math.max(.1, f.boy - .12), .035, .008);
  }
  for (const f of arka.filter(f => Math.abs(f.tx) < .9)) {
    const s = f.a[1] > f.b[1] ? .16 : f.boy - .16;
    kenarKutu(yigin, f, panel, s, 1.41, .12, .22, DUVAR_Y, .24);
    kenarKutu(yigin, f, isik, s, 1.38, .242, .026, 2.32, .008);
  }
}

export function modulKur(g, oda, { hafif = false } = {}) {
  const taban = oda.taban;
  if (!taban?.length || !oda.duvarlar?.length) throw new Error('Modül için u2 tabanı ve duvarları gerekli: ' + oda.id);
  const kok = new THREE.Group();
  kok.name = 'Modül kabuğu';
  g.add(kok);
  // Döşeme ayrı mesh ve ayrı emissive malzeme olarak kalır; seçim diğer odaları etkilemez.
  const zeminAnahtar = 'taban|' + JSON.stringify(taban);
  if (!geometriOnbellek.has(zeminAnahtar)) {
    const geo = cokgenPrizma(taban, -.09, ZEMIN_Y);
    const konum = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < konum.count; i++) {
      uv.setXY(i, (konum.getX(i) + oda.w / 2) / oda.w, (-konum.getZ(i) + oda.d / 2) / oda.d);
    }
    geometriOnbellek.set(zeminAnahtar, geo);
  }
  const zemin = new THREE.Mesh(geometriOnbellek.get(zeminAnahtar), zeminMalzemesi(oda));
  zemin.name = 'Seçilebilir çokgen güverte';
  zemin.userData.oda = oda.id;
  zemin.receiveShadow = true;
  kok.add(zemin);
  const anahtar = JSON.stringify([taban, oda.duvarlar, oda.kapilar, oda.cam,
    oda.duvar, oda.vurgu, hafif]);
  if (!KABUK_ONBELLEK.has(anahtar)) {
    const yigin = new Map();
    geometriTopla(yigin, cokgenPrizma(taban, -.9, -.2), mat(RENK.grafit), true);
    geometriTopla(yigin, cokgenPrizma(taban, -.2, -.09), mat(RENK.panel));
    const kenarlar = oda.duvarlar.map(f => kenarCercevesi(f.a, f.b));
    const kalinliklar = oda.duvarlar.map(f => f.yuksek ? .24 : .2);
    const ic = kenarlar.map((f, i) => {
      const once = (i + kenarlar.length - 1) % kenarlar.length;
      return icKose(kenarlar[once], f, kalinliklar[once], kalinliklar[i]);
    });
    kenarlar.forEach((f, i) => {
      duvarKur(yigin, oda, f, oda.duvarlar[i].yuksek, kalinliklar[i], ic[i], ic[(i + 1) % ic.length], hafif);
      if (!hafif && !oda.duvarlar[i].yuksek && f.boy > 2) {
        const adet = Math.ceil(f.boy / 3.2);
        for (let k = 0; k < adet; k++) {
          kenarKutu(yigin, f, mat(RENK.panelGolge), f.boy * (k + .5) / adet, -.48, -.001, .68, .18, .004);
        }
      }
    });
    if (oda.cam) hubTaciKur(yigin, kenarlar, kalinliklar);
    KABUK_ONBELLEK.set(anahtar, birlestir(yigin));
  }
  birlesikleriEkle(kok, KABUK_ONBELLEK.get(anahtar));
  return { zemin };
}

/* ---------- dirsekli, pencereli bağlantı tüpleri ---------- */

// Aynı kapıdan çıkan rotalar ortak gövdeyi paylaşabilir. Kesişimlerde böl, ortak kenarı bir kez çiz.
// Bu yalnız çizim ağıdır; yerleşimin oda/kapı/rota sözleşmesi değiştirilmez.
function tupAginiKur(tupler) {
  const esik = 1e-6;
  const parcalar = [];
  for (const tup of tupler) {
    if (!Array.isArray(tup.noktalar)) throw new Error('koridorlariKur: koridorlar yerine u2 tupler listesini iletin.');
    for (let i = 1; i < tup.noktalar.length; i++) {
      const a = tup.noktalar[i - 1];
      const b = tup.noktalar[i];
      const yatay = Math.abs(a[1] - b[1]) < esik;
      const eksen = yatay ? 0 : 1;
      const bas = Math.min(a[eksen], b[eksen]);
      const son = Math.max(a[eksen], b[eksen]);
      if (son - bas < esik) continue;
      if (!yatay && Math.abs(a[0] - b[0]) >= esik) throw new Error('u2 tüp rotası eksene paralel olmalı.');
      parcalar.push({ eksen, sabit:a[1 - eksen], bas, son, gen:tup.gen, kes:[bas, son] });
    }
  }
  for (let i = 0; i < parcalar.length; i++) {
    const a = parcalar[i];
    for (let j = i + 1; j < parcalar.length; j++) {
      const b = parcalar[j];
      if (a.eksen === b.eksen) {
        if (Math.abs(a.sabit - b.sabit) > esik) continue;
        for (const s of [b.bas, b.son]) if (s > a.bas + esik && s < a.son - esik) a.kes.push(s);
        for (const s of [a.bas, a.son]) if (s > b.bas + esik && s < b.son - esik) b.kes.push(s);
      } else if (b.sabit >= a.bas - esik && b.sabit <= a.son + esik
        && a.sabit >= b.bas - esik && a.sabit <= b.son + esik) {
        a.kes.push(Math.max(a.bas, Math.min(a.son, b.sabit)));
        b.kes.push(Math.max(b.bas, Math.min(b.son, a.sabit)));
      }
    }
  }
  const dugumler = new Map();
  const kenarlar = new Map();
  function dugum(x, z) {
    const anahtar = x.toFixed(6) + '|' + z.toFixed(6);
    if (!dugumler.has(anahtar)) dugumler.set(anahtar, { anahtar, x, z, kenarlar:[] });
    return dugumler.get(anahtar);
  }
  for (const p of parcalar) {
    const kes = [...new Set(p.kes)].sort((a, b) => a - b);
    for (let i = 1; i < kes.length; i++) {
      if (kes[i] - kes[i - 1] < esik) continue;
      const a = p.eksen ? dugum(p.sabit, kes[i - 1]) : dugum(kes[i - 1], p.sabit);
      const b = p.eksen ? dugum(p.sabit, kes[i]) : dugum(kes[i], p.sabit);
      const anahtar = [a.anahtar, b.anahtar].sort().join('/');
      if (kenarlar.has(anahtar)) continue;
      const k = { a, b, gen:p.gen };
      kenarlar.set(anahtar, k);
      a.kenarlar.push(k);
      b.kenarlar.push(k);
    }
  }
  const biten = new Set();
  const yollar = [];
  function yuru(bas, ilk) {
    const noktalar = [[bas.x, bas.z]];
    let simdi = bas;
    let kenar = ilk;
    while (kenar && !biten.has(kenar)) {
      biten.add(kenar);
      const sonra = kenar.a === simdi ? kenar.b : kenar.a;
      const p = [sonra.x, sonra.z];
      // Düz çizgideki bölme noktaları nervür ritmini veya miteri değiştirmez.
      if (noktalar.length > 1) {
        const a = noktalar.at(-2);
        const b = noktalar.at(-1);
        if (Math.abs((b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0])) < esik) noktalar.pop();
      }
      noktalar.push(p);
      simdi = sonra;
      if (simdi.kenarlar.length !== 2 || simdi === bas) break;
      kenar = simdi.kenarlar.find(k => !biten.has(k));
    }
    yollar.push({ noktalar, gen:ilk.gen, basKavsak:bas.kenarlar.length > 2, sonKavsak:simdi.kenarlar.length > 2 });
  }
  for (const d of dugumler.values()) {
    if (d.kenarlar.length === 2) continue;
    for (const k of d.kenarlar) if (!biten.has(k)) yuru(d, k);
  }
  for (const k of kenarlar.values()) if (!biten.has(k)) yuru(k.a, k);
  const kavsaklar = [...dugumler.values()].filter(d => d.kenarlar.length > 2).map(d => ({
    x:d.x, z:d.z, gen:Math.max(...d.kenarlar.map(k => k.gen)),
    yonler:d.kenarlar.map(k => {
      const b = k.a === d ? k.b : k.a;
      return Math.abs(b.x - d.x) > Math.abs(b.z - d.z) ? [Math.sign(b.x - d.x), 0] : [0, Math.sign(b.z - d.z)];
    }),
  }));
  return { yollar, kavsaklar };
}

// Kırık çizginin iki sınırı ortak miter kesitinde buluşur. Kısa S dirseğinde de delik kalmaz.
function tupCerceveleri(noktalar) {
  const p = noktalar.filter((a, i) => !i || Math.hypot(a[0] - noktalar[i - 1][0], a[1] - noktalar[i - 1][1]) > 1e-6);
  const yonler = p.slice(1).map((b, i) => {
    const a = p[i];
    const boy = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { tx:(b[0] - a[0]) / boy, tz:(b[1] - a[1]) / boy, boy };
  });
  let yol = 0;
  return p.map((a, i) => {
    const once = yonler[Math.max(0, i - 1)];
    const sonra = yonler[Math.min(i, yonler.length - 1)];
    if (!once || !sonra) return null;
    const payda = 1 + once.tx * sonra.tx + once.tz * sonra.tz;
    if (payda < 1e-6) throw new Error('Tüp rotasında geri dönen kenar var.');
    if (i) yol += once.boy;
    return { x:a[0], z:a[1], mx:-(once.tz + sonra.tz) / payda,
      mz:(once.tx + sonra.tx) / payda, yol, tx:sonra.tx, tz:sonra.tz };
  }).filter(Boolean);
}

function tupNoktasi(f, s, y) {
  return new THREE.Vector3(f.x + f.mx * s, y, f.z + f.mz * s);
}

// Kavşağa çok yakın bir dirseğin miteri başlangıç düzlemini aşabilir.
// Döşeme bu durumda kavşağın mevcut güvertesine uzanır; kapı ucu asla yer değiştirmez.
function tupZeminKesitleri(tup, kesitler) {
  const sonuc = kesitler.map(f => ({ ...f }));
  const yari = tup.gen / 2 + .14;
  for (const bas of [true, false]) {
    if (!(bas ? tup.basKavsak : tup.sonKavsak) || sonuc.length < 2) continue;
    const a = sonuc[bas ? 0 : sonuc.length - 2];
    const b = sonuc[bas ? 1 : sonuc.length - 1];
    const boy = Math.hypot(b.x - a.x, b.z - a.z);
    const tx = (b.x - a.x) / boy;
    const tz = (b.z - a.z) / boy;
    const uzama = Math.max(0, yari * Math.abs((b.mx - a.mx) * tx + (b.mz - a.mz) * tz) - boy + .005);
    const uc = bas ? a : b;
    uc.x += (bas ? -1 : 1) * tx * uzama;
    uc.z += (bas ? -1 : 1) * tz * uzama;
  }
  return sonuc;
}

function tupYuzeyi(yigin, a, b, s0, y0, s1, y1, malzeme) {
  const noktalar = [tupNoktasi(a, s0, y0), tupNoktasi(b, s0, y0),
    tupNoktasi(b, s1, y1), tupNoktasi(a, s1, y1)];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(noktalar.flatMap(p => [p.x, p.y, p.z]), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  geometriTopla(yigin, geo, malzeme, false, false);
}

function tupSeridi(yigin, a, b, s, alt, ust, en, malzeme, golge = false) {
  const p = [tupNoktasi(a, s - en / 2, 0), tupNoktasi(b, s - en / 2, 0),
    tupNoktasi(b, s + en / 2, 0), tupNoktasi(a, s + en / 2, 0)];
  geometriTopla(yigin, cokgenPrizma(p.map(v => [v.x, v.z]), alt, ust), malzeme, golge);
}

function tupAraKesit(a, b, yol) {
  const t = (yol - a.yol) / (b.yol - a.yol);
  return { x:a.x + (b.x - a.x) * t, z:a.z + (b.z - a.z) * t,
    mx:a.mx + (b.mx - a.mx) * t, mz:a.mz + (b.mz - a.mz) * t, yol };
}

export function koridorlariKur(scene, tupler, { hafif = false } = {}) {
  const g = new THREE.Group();
  g.name = 'Dirsekli bağlantı tüpleri';
  scene.add(g);
  const yigin = new Map();
  const panel = mat(RENK.panel);
  const grafit = mat(RENK.grafit);
  const guverte = mat(RENK.guverte);
  const cyan = isikMat(RENK.cyan, .8);
  const { yollar, kavsaklar } = tupAginiKur(tupler);
  for (const tup of yollar) {
    const kesitler = tupCerceveleri(tup.noktalar);
    if (kesitler.length < 2) continue;
    const zeminKesitleri = tupZeminKesitleri(tup, kesitler);
    const kesit = tupKesiti(tup.gen);
    const yan = tup.gen / 2 + .04;
    const gen = tup.gen + .28;
    const uzunluk = kesitler.at(-1).yol;
    const ilkBoy = kesitler[1].yol;
    const sonBoy = uzunluk - kesitler.at(-2).yol;
    const basAcik = tup.basKavsak ? yan + .04 + (ilkBoy < gen / 2 ? ilkBoy + .1 : 0) : 0;
    const sonAcik = tup.sonKavsak ? yan + .04 + (sonBoy < gen / 2 ? sonBoy + .1 : 0) : 0;
    for (let i = 1; i < kesitler.length; i++) {
      const a = kesitler[i - 1];
      const b = kesitler[i];
      tupSeridi(yigin, zeminKesitleri[i - 1], zeminKesitleri[i], 0, -.36, -.09, gen, grafit, true);
      tupSeridi(yigin, zeminKesitleri[i - 1], zeminKesitleri[i], 0, -.09, ZEMIN_Y, gen, guverte);
      // T/kesişim merkezinde yan duvar veya nervür bulunmaz: bütün kollar yürünebilirdir.
      const bas = Math.max(a.yol, basAcik);
      const son = Math.min(b.yol, uzunluk - sonAcik);
      if (son - bas < 1e-6) continue;
      const ka = tupAraKesit(a, b, bas);
      const kb = tupAraKesit(a, b, son);
      const arka = (-a.tz * 35.9 + a.tx * 62.1) > 0 ? -1 : 1;
      for (const s of [-1, 1]) {
        tupSeridi(yigin, ka, kb, s * yan, ZEMIN_Y, .31, .08, panel);
        tupSeridi(yigin, ka, kb, s * yan, .31, .335, .025, cyan);
      }
      if (!hafif) {
        tupYuzeyi(yigin, ka, kb, arka * yan, .335, arka * yan, 1.91, CAM_MALZEME);
        tupYuzeyi(yigin, ka, kb, arka * yan, 1.91, arka * (yan - .26), 2.35, CAM_MALZEME);
        cubukTopla(yigin, panel, tupNoktasi(ka, arka * (yan - .26), 2.35),
          tupNoktasi(kb, arka * (yan - .26), 2.35), .045);
      }
    }
    const ritim = hafif ? 2.9 : 1.45;
    let parca = 1;
    // İstasyonlar toplam yol uzunluğundan sayılır: dirsekte nervür ritmi yeniden başlamaz.
    for (let yol = ritim; yol < uzunluk - .18; yol += ritim) {
      if (yol < basAcik + .08 || yol > uzunluk - sonAcik - .08) continue;
      while (parca < kesitler.length - 1 && kesitler[parca].yol < yol) parca++;
      const f = tupAraKesit(kesitler[parca - 1], kesitler[parca], yol);
      for (let i = 1; i < kesit.length; i++) {
        cubukTopla(yigin, panel, tupNoktasi(f, ...kesit[i]), tupNoktasi(f, ...kesit[(i + 1) % kesit.length]), .055);
      }
    }
    parca = 1;
    for (let yol = .36; yol < uzunluk - .2; yol += hafif ? 1.8 : .9) {
      if (yol < basAcik || yol > uzunluk - sonAcik) continue;
      while (parca < kesitler.length - 1 && kesitler[parca].yol < yol) parca++;
      const a = kesitler[parca - 1];
      const b = kesitler[parca];
      const p = tupAraKesit(a, b, yol);
      const aci = -Math.atan2(b.z - a.z, b.x - a.x);
      kutuTopla(yigin, cyan, Math.min(.28, b.yol - yol + .02), .006, .035, p.x, .115, p.z, aci);
    }
  }
  for (const k of kavsaklar) {
    const yan = k.gen / 2 + .04;
    // Birbirine çok yakın kavşaklar tek açık köprü alanı gibi kalır; içeri yeni perde girmez.
    if (kavsaklar.some(q => q !== k && Math.hypot(q.x - k.x, q.z - k.z) < k.gen + .3)) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (k.yonler.some(v => v[0] === nx && v[1] === nz)) continue;
      const a = { x:k.x - nz * (yan + .04), z:k.z + nx * (yan + .04), mx:nx, mz:nz };
      const b = { x:k.x + nz * (yan + .04), z:k.z - nx * (yan + .04), mx:nx, mz:nz };
      tupSeridi(yigin, a, b, yan, ZEMIN_Y, .31, .08, panel);
      tupSeridi(yigin, a, b, yan, .31, .335, .025, cyan);
      if (!hafif && nx * 35.9 + nz * 62.1 < 0) {
        tupYuzeyi(yigin, a, b, yan, .335, yan, 1.91, CAM_MALZEME);
        tupYuzeyi(yigin, a, b, yan, 1.91, yan - .26, 2.35, CAM_MALZEME);
        cubukTopla(yigin, panel, tupNoktasi(a, yan - .26, 2.35), tupNoktasi(b, yan - .26, 2.35), .045);
      }
    }
  }
  birlesikleriEkle(g, birlestir(yigin));
  return g;
}


/* ---------- çalışma istasyonu ---------- */

let golgeDokusu = null;
let klavyeDokusu = null;

function golgeDokusuAl() {
  if (golgeDokusu) return golgeDokusu;
  const { x, doku } = tuvalYap(128, 128);
  const gradyan = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradyan.addColorStop(0, 'rgba(6,10,24,.5)');
  gradyan.addColorStop(1, 'rgba(6,10,24,0)');
  x.fillStyle = gradyan;
  x.fillRect(0, 0, 128, 128);
  doku.needsUpdate = true;
  golgeDokusu = doku;
  return doku;
}

function klavyeDokusuAl() {
  if (klavyeDokusu) return klavyeDokusu;
  const { x, doku } = tuvalYap(160, 64);
  x.fillStyle = '#2b313b';
  x.fillRect(0, 0, 160, 64);
  x.fillStyle = '#5a6a7c';
  for (let satir = 0; satir < 4; satir++) {
    for (let sutun = 0; sutun < 13; sutun++) {
      x.fillRect(6 + sutun * 11.7, 6 + satir * 14, 9, 11);
    }
  }
  doku.needsUpdate = true;
  klavyeDokusu = doku;
  return doku;
}

// Ortak holo dokusu: beyaz çizimler, yarı saydam zemin (renk malzemeden gelir).
let holoDokusu = null;
const HOLO_CERCEVE = new Map();

function holoDokusuAl() {
  if (holoDokusu) return holoDokusu;
  const { x, doku } = tuvalYap(512, 256);
  x.clearRect(0, 0, 512, 256);
  x.fillStyle = 'rgba(255,255,255,.25)';
  x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#fff';
  x.strokeStyle = '#fff';
  x.lineWidth = 2;
  // Başlık çubuğu, iki yan blok ve ızgara çizgileri.
  x.fillRect(16, 16, 120, 10);
  x.fillRect(150, 16, 40, 10);
  x.strokeRect(16, 40, 150, 90);
  x.strokeRect(16, 146, 150, 94);
  for (let i = 1; i < 5; i++) {
    x.beginPath();
    x.moveTo(190, 40 + i * 40);
    x.lineTo(496, 40 + i * 40);
    x.stroke();
  }
  // Çizgi grafik ve sütunlar.
  x.beginPath();
  for (let i = 0; i <= 15; i++) {
    const px = 190 + i * 20.4;
    const py = 150 - Math.abs(Math.sin(i * .55)) * 70 - (i % 3) * 6;
    if (i) x.lineTo(px, py);
    else x.moveTo(px, py);
  }
  x.stroke();
  for (let i = 0; i < 12; i++) x.fillRect(196 + i * 25, 240 - (i * 19) % 46 - 12, 12, (i * 19) % 46 + 12);
  x.fillRect(30, 60, 90, 6);
  x.fillRect(30, 76, 60, 6);
  x.fillRect(30, 92, 100, 6);
  x.strokeRect(1, 1, 510, 254);
  doku.anisotropy = 4;
  doku.needsUpdate = true;
  holoDokusu = doku;
  return doku;
}

// Oda vurgusu yalnız ince bir çerçeve çizgisinde.
function holoCerceveMalzemesi(vurgu) {
  if (!HOLO_CERCEVE.has(vurgu)) HOLO_CERCEVE.set(vurgu, new THREE.LineBasicMaterial({ color: vurgu, transparent: true, opacity: .55, depthWrite: false }));
  return HOLO_CERCEVE.get(vurgu);
}

let holoCerceveGeo = null;

// ic: 'sag' | 'sol' → tezgâh komşusu bu yanda; zemin pedi ve o yandaki iç ayak üretilmez (ortak parçaları tezgah.js kurar).
export function calismaIstasyonu(g, { ekranDoku, ez = -1.55, ayak = false, ceo = false, robot = false, vurgu = RENK.cyan, olcek = 1, ic = null } = {}) {
  const koyu = mat(RENK.grafit, { roughness: .38, metalness: .4 });
  const panel = RENK.panel;
  // Zemin pedi: açık güvertede açık renkli karakterler kaybolmasın.
  if (!ceo && !ic) {
    kutu(g, 2.04, .03, 2.4, isikMat(vurgu, .3), 0, .015, .35, .03).castShadow = false;
    kutu(g, 2.04 - .05, .04, 2.4 - .05, mat('#596575'), 0, .02, .35, .03).castShadow = false;
  }
  // Temas gölgesi lekesi.
  const leke = new THREE.Mesh(BIRIM_DUZLEM, new THREE.MeshBasicMaterial({ map: golgeDokusuAl(), transparent: true, depthWrite: false }));
  leke.rotation.x = -Math.PI / 2;
  leke.position.set(0, .048, .3);
  leke.scale.set(ceo ? 4.8 : 2.7, ceo ? 3.6 : 2.0, 1);
  leke.renderOrder = 1;
  g.add(leke);

  if (ceo) {
    // Komuta platformu ve ışık halkası.
    silindir(g, 2.3, .06, mat('#cdd4dd', { roughness: .65, metalness: .05 }), 0, .03, .3).castShadow = false;
    const halka = istasyonParca(g, BIRIM_HALKA, isikMat('#62d6ff', .8), 0, .066, .3);
    halka.rotation.x = -Math.PI / 2;
    halka.scale.set(2.2, 2.2, 1);
    halka.castShadow = false;
  }

  // Koltuk ya da robot tablası.
  if (robot) {
    silindir(g, .43, .08, koyu, 0, .1, 0);
    const halka = istasyonParca(g, BIRIM_HALKA, isikMat(RENK.cyan, .9), 0, .15, 0);
    halka.rotation.x = -Math.PI / 2;
    halka.scale.setScalar(.36);
    halka.castShadow = false;
  } else {
    const minder = ceo ? '#dfe6ee' : RENK.turuncu;
    const kabuk = ceo ? '#cfd8e2' : panel;
    silindir(g, .32, .06, koyu, 0, .08, 0);
    silindir(g, .07, .32, mat(RENK.metal, { metalness: .6, roughness: .3 }), 0, .27, 0);
    kutu(g, .74, .1, .66, minder, 0, .51, 0, .06);
    const ustY = ceo ? 1.05 : .925;
    const yuk = ceo ? .9 : .65;
    kutu(g, .76, yuk, .1, kabuk, 0, ustY, -.38, .05);
    kutu(g, .66, yuk - .1, .05, minder, 0, ustY, -.305, .03);
  }

  // Masa: kırık beyaz tabla, yan ayaklar, ön panel.
  const tablaGen = ceo ? 2.6 : 1.9;
  kutu(g, tablaGen, .09, .9, panel, 0, .815, .9, .04);
  const icYon = ic === 'sag' ? 1 : ic === 'sol' ? -1 : 0;
  for (const yon of [-1, 1]) if (yon !== icYon) kutu(g, .14, .72, .8, koyu, yon * (tablaGen / 2 - .1), .41, .9, .04);
  kutu(g, tablaGen - .3, .42, .04, RENK.panelGolge, 0, .6, 1.33, .02);
  kutu(g, tablaGen - .4, .04, .02, isikMat(RENK.turuncu, .45), 0, .66, 1.355, .008).castShadow = false;
  const lamba = new THREE.Mesh(new THREE.SphereGeometry(.036, 10, 8), new THREE.MeshBasicMaterial({ color: '#607786' }));
  lamba.position.set(tablaGen / 2 - .35, .52, 1.36);
  g.add(lamba);

  // Karaktere doğru eğimli klavye tablası ve klavye.
  const klavye = new THREE.Group();
  klavye.position.set(0, .84, .42);
  klavye.rotation.x = -.14;
  g.add(klavye);
  kutu(klavye, .8, .05, .3, RENK.panelGolge, 0, 0, 0, .02);
  const tuslar = kutu(klavye, .52, .026, .18, new THREE.MeshStandardMaterial({ map: klavyeDokusuAl(), roughness: .5, emissive: '#6fb7d6', emissiveMap: klavyeDokusuAl(), emissiveIntensity: .25 }), 0, .035, 0, .012);
  tuslar.castShadow = false;

  // Projektör çubuğu ve holo ekran (düz renk, saydam).
  kutu(g, .84, .035, .08, koyu, 0, .905, 1.06, .012).castShadow = false;
  // Her ekranın kendi malzemesi (opaklık ayrı); doku ortak.
  const holoMat = () => new THREE.MeshBasicMaterial({ color: '#62d6ff', map: holoDokusuAl(), transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false });
  const holoCerceve = (ekranMesh) => {
    if (!holoCerceveGeo) {
      holoCerceveGeo = new THREE.BufferGeometry().setFromPoints([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
    }
    ekranMesh.add(new THREE.LineLoop(holoCerceveGeo, holoCerceveMalzemesi(vurgu)));
  };
  const holo = new THREE.Mesh(BIRIM_DUZLEM, holoMat());
  holoCerceve(holo);
  holo.scale.set(.82, .45, 1);
  holo.position.set(0, 1.155, 1.05);
  holo.rotation.x = -.1;
  g.add(holo);
  if (ceo) {
    for (const yon of [-1, 1]) {
      const yan = new THREE.Mesh(BIRIM_DUZLEM, holoMat());
      holoCerceve(yan);
      yan.scale.set(.7, .42, 1);
      yan.position.set(yon * 1.0, 1.15, .98);
      yan.rotation.set(-.1, -yon * .5, 0);
      g.add(yan);
      // Yan kanat: tablaya bitişik, açılı konsol.
      const kanat = kutu(g, .95, .09, .6, panel, yon * 1.7, .815, .85, .04);
      kanat.rotation.y = -yon * .5;
      const ayakK = kutu(g, .8, .72, .45, koyu, yon * 1.7, .41, .85, .04);
      ayakK.rotation.y = -yon * .5;
    }
  }

  // Büyük durum ekranı: grafit çerçeve, ince cyan kenar, ekran düzlemi.
  // Ölçek verilirse duvar ekranı ters ölçekli alt gruba kurulur: dünya ölçüsünde ve duvarda kalır.
  let duvar = g;
  if (olcek !== 1) {
    duvar = new THREE.Group();
    duvar.scale.setScalar(1 / olcek);
    g.add(duvar);
  }
  // Ayaklı (arka sıra önünde) ekran: koltuk arkasında alçak, kompakt monitör; tepe ≈ 1.7'yi geçmez.
  const kompakt = ayak && !ceo;
  const ekY = kompakt ? 1.3 : 1.75;
  if (kompakt) {
    kutu(duvar, 1.36, .79, .05, koyu, 0, ekY, ez - .005, .02);
    kutu(duvar, 1.2, .016, .02, isikMat(vurgu, .9), 0, ekY - .385, ez + .025, .004).castShadow = false;
  } else {
    kutu(duvar, 1.92, 1.18, .1, koyu, 0, 1.75, ez - .01, .05);
    kutu(duvar, 1.7, .025, .02, isikMat(vurgu, .9), 0, 2.335, ez + .035, .004).castShadow = false;
  }
  const ekran = new THREE.Mesh(BIRIM_DUZLEM, new THREE.MeshBasicMaterial({ map: ekranDoku, toneMapped: false }));
  if (kompakt) ekran.scale.set(1.3, .75, 1);
  else ekran.scale.set(1.75, 1.01, 1);
  ekran.position.set(0, ekY, ez + (kompakt ? .024 : .042));
  duvar.add(ekran);
  if (kompakt) {
    // İnce tek direk ve küçük taban.
    kutu(duvar, .07, .8, .07, RENK.metal, 0, .53, ez - .06, .02);
    kutu(duvar, .5, .05, .3, RENK.grafit, 0, .135, ez - .02, .02);
  } else if (ayak) {
    kutu(duvar, .12, 1.05, .14, RENK.metal, 0, .68, ez - .1, .025);
    kutu(duvar, .8, .08, .45, RENK.grafit, 0, .18, ez, .04);
  }
  return { lamba, holo };
}

/* ---------- hafıza çekirdeği ---------- */

function kureDokusuUret() {
  // Cyan enlem-boylam çizgileri ve noktalı kıtalar.
  const G = 512;
  const Y = 256;
  const { x, doku } = tuvalYap(G, Y);
  x.fillStyle = '#103c54';
  x.fillRect(0, 0, G, Y);
  x.strokeStyle = '#8fe7ff';
  x.lineWidth = 1.4;
  x.globalAlpha = .7;
  for (let boylam = -180; boylam <= 180; boylam += 30) {
    const px = (boylam + 180) / 360 * G;
    x.beginPath();
    x.moveTo(px, 0);
    x.lineTo(px, Y);
    x.stroke();
  }
  for (let enlem = -60; enlem <= 60; enlem += 30) {
    const py = (90 - enlem) / 180 * Y;
    x.beginPath();
    x.moveTo(0, py);
    x.lineTo(G, py);
    x.stroke();
  }
  x.globalAlpha = 1;
  x.fillStyle = '#d6f8ff';
  for (let py = 3; py < Y; py += 5) {
    for (let px = 3; px < G; px += 5) {
      if (kitadaMi(px / G * 360 - 180, 90 - py / Y * 180)) x.fillRect(px, py, 2.4, 2.4);
    }
  }
  doku.needsUpdate = true;
  return doku;
}

export function cekirdekKur(scene, konum) {
  const g = new THREE.Group();
  g.name = 'Hologram çekirdeği';
  g.position.copy(konum);
  scene.add(g);
  const yigin = new Map();
  const zemin = ZEMIN_Y - konum.y;
  const disk = (r, h, y, malzeme, golge = false) => {
    const geo = BIRIM_SILINDIR.clone();
    geo.scale(r, h, r);
    geo.translate(0, y, 0);
    geometriTopla(yigin, geo, malzeme, golge);
  };
  // Kaide 1.4 yarıçaplı ayrılmış alanın içinde; genişleyen küre artık genel bakışta da okunur.
  disk(1.12, .16, zemin + .08, mat(RENK.grafit), true);
  disk(.91, .34, zemin + .33, mat(RENK.panel), true);
  disk(.95, .055, zemin + .5275, mat(RENK.grafit));
  for (const r of [.34, .58, .84]) {
    const geo = BIRIM_HALKA.clone();
    geo.scale(r, r, .55);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, zemin + .565, 0);
    geometriTopla(yigin, geo, isikMat(RENK.cyan, .8));
  }
  birlesikleriEkle(g, birlestir(yigin));
  const koni = new THREE.Mesh(
    new THREE.CylinderGeometry(.28, .76, .54, 20, 1, true),
    new THREE.MeshBasicMaterial({ color:RENK.cyan, transparent:true, opacity:.065,
      depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide }),
  );
  koni.position.y = zemin + .83;
  g.add(koni);
  const doku = kureDokusuUret();
  const kristalMat = new THREE.MeshStandardMaterial({
    map:doku, color:'#c5f5ff', emissive:RENK.cyan, emissiveMap:doku, emissiveIntensity:.4,
    metalness:0, roughness:.38, transparent:true, opacity:.82, depthWrite:false,
  });
  const kristal = new THREE.Mesh(BIRIM_KURE, kristalMat);
  kristal.name = 'Holografik dünya';
  kristal.scale.setScalar(.92);
  kristal.rotation.z = .16;
  g.add(kristal);
  // İki yörünge çizgisi tek mesh; kristalle birlikte döner, kare başına geometri üretilmez.
  const halkalar = new Map();
  for (const aci of [-.6, .65]) {
    const geo = BIRIM_HALKA.clone();
    geo.scale(1.18, 1.18, .65);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(1.1, aci, .3)));
    geometriTopla(halkalar, geo, mat(RENK.cyan, { emissive:RENK.cyan, emissiveIntensity:.6,
      transparent:true, opacity:.65, depthWrite:false }), false, false);
  }
  birlesikleriEkle(kristal, birlestir(halkalar));
  const isik = tuvalYap(128, 128);
  const gradyan = isik.x.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradyan.addColorStop(0, 'rgba(98,214,255,.4)');
  gradyan.addColorStop(1, 'rgba(98,214,255,0)');
  isik.x.fillStyle = gradyan;
  isik.x.fillRect(0, 0, 128, 128);
  isik.doku.needsUpdate = true;
  const isilti = new THREE.Sprite(new THREE.SpriteMaterial({ map:isik.doku, transparent:true,
    depthWrite:false, opacity:.6, blending:THREE.AdditiveBlending }));
  isilti.scale.setScalar(3.2);
  g.add(isilti);
  // Mevcut tek nokta ışık korunur; index.html nabız animasyonu aynı alanları kullanır.
  const nokta = new THREE.PointLight('#62d6ff', 2, 7, 2);
  g.add(nokta);
  return { g, kristal, kristalMat, isilti, isik:nokta };
}
