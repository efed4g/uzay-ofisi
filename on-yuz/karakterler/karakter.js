// Ajan Ofisi · prosedürel uzay istasyonu karakterleri (harici model/doku yok)
// karakterOlustur({ tur, kucuk, ajanId }) → { group, tur, kucuk, dugum, setDurum, setPoz, setKontur, update, durum, kayma, basUstu }
// Koordinat: kök = koltuk oturağının üstü (kucuk: zemin), karakter +z'ye bakar.
// Aileler: astronot (siyah, kirmizi, turuncu, pembe), robot, iskelet. Hepsi aynı poz verisini paylaşır:
// insansılarda kollar ve bacaklar iki kemikli ters kinematikle, robotta kol-kanatlar hedefe yönelerek çözülür.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const TURLER = ['siyah', 'kirmizi', 'turuncu', 'pembe', 'robot', 'iskelet', 'muhendis', 'arayuzcu'];

/* ---------- kimlik → tür ---------- */
const SABIT_TUR = {
  'ceo': 'siyah',
  'blog-yazari': 'pembe',
  'arastirmaci': 'pembe',
  'gelistirici': 'pembe',
  'editor': 'turuncu',
  'sosyal-yazar': 'turuncu',
  'posta': 'turuncu',
  'kod-inceleyici': 'kirmizi',
  'gun-sonu': 'kirmizi',
  'test-yazari': 'robot',
  'temizlikci': 'robot',
  'veri': 'robot',
  'tasarimci': 'iskelet',
  'bekci': 'iskelet',
};
const SIYAHSIZ_TURLER = ['kirmizi', 'turuncu', 'pembe', 'robot', 'iskelet'];
const SECILEBILIR_TURLER = [...SIYAHSIZ_TURLER, 'muhendis', 'arayuzcu'];

function fnv1a(metin) {
  let ozet = 0x811c9dc5;
  for (let i = 0; i < metin.length; i++) {
    ozet ^= metin.charCodeAt(i);
    ozet = Math.imul(ozet, 0x01000193) >>> 0;
  }
  return ozet >>> 0;
}

// 'ceo' → siyah; başka hiçbir kimlik siyah olmaz. ajanlar.json'daki isteğe bağlı `karakter_turu` (siyah dışı bir tür)
// önce gelir; yoksa sabit tablo, o da yoksa kimlik özetine göre sabit bir tür.
export function karakterTuru(ajanId, odaId, istenen) {
  const kimlik = String(ajanId || '');
  if (kimlik !== 'ceo' && SECILEBILIR_TURLER.includes(istenen)) return istenen;
  if (SABIT_TUR[kimlik]) return SABIT_TUR[kimlik];
  return SIYAHSIZ_TURLER[fnv1a(kimlik) % SIYAHSIZ_TURLER.length];
}

// uyurken hangi dinlenme biçimi: 'kestir' (koltukta) | 'suzul' (oturağın üstünde) | 'ceo' | 'robot'
export function dinlenmeBicimi(tur, ajanId = '') {
  if (tur === 'muhendis') return 'kestir';
  if (tur === 'arayuzcu') return 'kestir';
  if (tur === 'siyah') return 'ceo';
  if (tur === 'robot') return 'robot';
  if (tur === 'iskelet') return 'kestir';
  return fnv1a(String(ajanId) + '#dinlen') & 1 ? 'suzul' : 'kestir';
}

/* ---------- dekoratif hareket katsayısı ---------- */
let HAREKET = 1;
export function hareketAyarla(k) {
  const sayi = Number(k);
  HAREKET = Number.isFinite(sayi) ? Math.max(0, Math.min(1, sayi)) : 1;
}

/* ---------- güncellemede kullanılan hazır vektörler (update içinde nesne üretilmez) ---------- */
const YUKARI = new THREE.Vector3(0, 1, 0);
const ASAGI = new THREE.Vector3(0, -1, 0);
const _fark = new THREE.Vector3();
const _eksen = new THREE.Vector3();
const _dik = new THREE.Vector3();
const _yon = new THREE.Vector3();
const _ipucu = new THREE.Vector3();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const _omuz = new THREE.Vector3();
const _hedef = new THREE.Vector3();
const _dirsek = new THREE.Vector3();
const _uc = new THREE.Vector3();
const _matris = new THREE.Matrix4();
const _donus = new THREE.Quaternion();
const _elDonus = new THREE.Quaternion();
const _kokDonus = new THREE.Quaternion();
const _tersKok = new THREE.Matrix4();
const _temas = new THREE.Vector3();
const _avucKayma = new THREE.Vector3();
const _elYon = new THREE.Vector3();
const BILEK_EGIMI = -Math.PI / 9;
const YAZI_YONU = new THREE.Vector3(0, Math.sin(BILEK_EGIMI), Math.cos(BILEK_EGIMI));
// dirsek dışa-aşağı-geriye, diz öne-yukarı bakar
const KOL_KUTBU = [
  new THREE.Vector3(-1.4, -.16, -.22).normalize(),
  new THREE.Vector3(1.4, -.16, -.22).normalize(),
];
const BACAK_KUTBU = new THREE.Vector3(0, .5, 1).normalize();
const GEVSEK_DIZ_KUTBU = [
  new THREE.Vector3(-1, .2, -.1).normalize(),
  new THREE.Vector3(1, .2, -.1).normalize(),
];

// sabit uzunluklu iki kemik (kosinüs teoremi). Çıktı: dirsek ve uç noktası (uç, erişilemezse hedefe en yakın nokta).
function ikCoz(kok, hedef, ustBoy, altBoy, kutup, dirsekCikti, ucCikti) {
  _fark.subVectors(hedef, kok);
  const enKisa = Math.abs(ustBoy - altBoy) + .002;
  const enUzun = ustBoy + altBoy - .002;
  const mesafe = THREE.MathUtils.clamp(_fark.length(), enKisa, enUzun);
  _eksen.copy(_fark).normalize();
  if (_eksen.lengthSq() < .5) _eksen.set(0, -1, 0);
  const cosA = (ustBoy * ustBoy + mesafe * mesafe - altBoy * altBoy) / (2 * ustBoy * mesafe);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _dik.copy(kutup).addScaledVector(_eksen, -kutup.dot(_eksen));
  if (_dik.lengthSq() < 1e-6) _dik.set(0, 0, -1);
  _dik.normalize();
  dirsekCikti.copy(kok);
  dirsekCikti.addScaledVector(_eksen, ustBoy * cosA);
  dirsekCikti.addScaledVector(_dik, ustBoy * sinA);
  ucCikti.copy(kok).addScaledVector(_eksen, mesafe);
}

// +Y boyunca modellenmiş kemiği bas → son doğrultusuna yerleştirir; _yon doğrultuyu taşır
function kemikKoy(mesh, bas, son) {
  mesh.position.copy(bas);
  _yon.subVectors(son, bas).normalize();
  mesh.quaternion.setFromUnitVectors(YUKARI, _yon);
}

// el: yerel +Y önkol doğrultusu, yerel +Z elin sırtı. Aşağıdaki el avucu aşağı, kalkık el avucu öne verir.
function elYonlendir(el, yon, donus, taraf) {
  const kalkik = THREE.MathUtils.smoothstep(yon.y, .3, .85);
  _ipucu.set(0, 1 - kalkik, -kalkik);
  _z.copy(_ipucu).addScaledVector(yon, -_ipucu.dot(yon));
  if (_z.lengthSq() < 1e-5) _z.set(0, 0, -1);
  _z.normalize();
  _x.crossVectors(yon, _z);
  _matris.makeBasis(_x, yon, _z);
  el.quaternion.setFromRotationMatrix(_matris);
  if (donus !== 0) {
    _donus.setFromAxisAngle(YUKARI, donus * taraf);
    el.quaternion.multiply(_donus);
  }
}

/* ---------- geometri yardımcıları ---------- */
const GEO = {};
function geo(ad, yap) {
  if (!GEO[ad]) GEO[ad] = yap();
  return GEO[ad];
}

// profil: [[yarıçap, y], ...] aşağıdan yukarıya
function torna(profil, bolum = 28) {
  const noktalar = profil.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(noktalar, bolum);
}

// tabanı orijinde, +Y boyunca uzanan kapsül (uçları eklemlerle örtüşür)
function kapsul(yaricap, boy, cevre = 14) {
  const g = new THREE.CapsuleGeometry(yaricap, boy, 5, cevre);
  g.translate(0, boy / 2, 0);
  return g;
}

// ekseni Y olan halka (boyun, kemer, manşet)
function halka(yaricap, kalinlik, cevre = 28) {
  const g = new THREE.TorusGeometry(yaricap, kalinlik, 10, cevre);
  g.rotateX(Math.PI / 2);
  return g;
}

function kure(yaricap, gen = 20, yuk = 14) {
  return new THREE.SphereGeometry(yaricap, gen, yuk);
}

// +Z'ye bakan küresel kapak; duzlemUV ile doku önden düz izdüşümle oturur
function kureKapak(yaricap, aci, duzlemUV = false, gen = 26, yuk = 10) {
  const g = new THREE.SphereGeometry(yaricap, gen, yuk, 0, Math.PI * 2, 0, aci);
  g.rotateX(Math.PI / 2);
  if (duzlemUV) {
    const yayilim = yaricap * Math.sin(aci);
    const konum = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < konum.count; i++) {
      uv.setXY(i, konum.getX(i) / (2 * yayilim) + .5, konum.getY(i) / (2 * yayilim) + .5);
    }
  }
  return g;
}

// pahlı, köşeleri yuvarlatılmış kutu (göğüs paneli, sırt ünitesi); +Z yüzü öne bakar, merkezde
function yuvarlakKutu(gen, yuk, der, yaricap) {
  const pah = Math.min(.014, der * .3);
  const yg = gen / 2 - pah;
  const yy = yuk / 2 - pah;
  const r = Math.min(yaricap, yg, yy);
  const kx = yg - r;
  const ky = yy - r;
  const sekil = new THREE.Shape();
  sekil.moveTo(-kx, -yy);
  sekil.lineTo(kx, -yy);
  sekil.quadraticCurveTo(yg, -yy, yg, -ky);
  sekil.lineTo(yg, ky);
  sekil.quadraticCurveTo(yg, yy, kx, yy);
  sekil.lineTo(-kx, yy);
  sekil.quadraticCurveTo(-yg, yy, -yg, ky);
  sekil.lineTo(-yg, -ky);
  sekil.quadraticCurveTo(-yg, -yy, -kx, -yy);
  const derinlik = Math.max(.002, der - 2 * pah);
  const g = new THREE.ExtrudeGeometry(sekil, {
    depth: derinlik,
    bevelEnabled: true,
    bevelThickness: pah,
    bevelSize: pah,
    bevelSegments: 2,
    curveSegments: 5,
  });
  g.translate(0, 0, -derinlik / 2);
  return g;
}

// birleştirilecek parçayı yerinde dönüştürür
function yerlestir(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  g.scale(sx, sy, sz);
  g.rotateX(rx);
  g.rotateY(ry);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

// Sabit renkli küçük parçaları aynı çizim çağrısında tutar; malzeme bütün örneklerde ortaktır.
function renkliBirlestir(parcalar) {
  const geometriler = parcalar.map(([kaynak, renk]) => {
    const g = kaynak.index ? kaynak.toNonIndexed() : kaynak.clone();
    const r = new THREE.Color(renk);
    const renkler = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < renkler.length; i += 3) {
      renkler[i] = r.r;
      renkler[i + 1] = r.g;
      renkler[i + 2] = r.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(renkler, 3));
    return g;
  });
  const sonuc = mergeGeometries(geometriler);
  geometriler.forEach(g => g.dispose());
  return sonuc;
}

/* ---------- ortam dokusu: tuvalden eşdikdörtgen yansıma (portre renderer'ında da çalışır) ---------- */
const ORTAMLAR = new Map();
function ortamDokusu(donus = 0) {
  if (ORTAMLAR.has(donus)) return ORTAMLAR.get(donus);
  const tuval = document.createElement('canvas');
  tuval.width = 512;
  tuval.height = 256;
  const c = tuval.getContext('2d');
  const zemin = c.createLinearGradient(0, 0, 0, 256);
  zemin.addColorStop(0, '#2c3a58');
  zemin.addColorStop(.45, '#121a2e');
  zemin.addColorStop(1, '#04060b');
  c.fillStyle = zemin;
  c.fillRect(0, 0, 512, 256);
  // Enlemi tamamen saran şerit yok: iki sınırlı, yumuşak stüdyo penceresi.
  const pencere = (x, y, gen, yuk, renk) => {
    c.save();
    c.translate(x + donus * 11, y);
    c.scale(gen / 2, yuk / 2);
    const leke = c.createRadialGradient(0, 0, .2, 0, 0, 1);
    leke.addColorStop(0, renk);
    leke.addColorStop(.65, renk);
    leke.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = leke;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  pencere(150, 60, 110, 55, 'rgba(255,248,237,.95)');
  pencere(350, 110, 45, 90, 'rgba(150,220,255,.65)');
  const doku = new THREE.CanvasTexture(tuval);
  doku.mapping = THREE.EquirectangularReflectionMapping;
  doku.colorSpace = THREE.SRGBColorSpace;
  ORTAMLAR.set(donus, doku);
  return doku;
}

/* ---------- malzemeler (örnekler arasında paylaşılır; kucuk için yarı saydam kopyalar) ---------- */
const MALZEME = new Map();
function malzeme(anahtar, yap, saydam) {
  const tam = saydam ? anahtar + '|saydam' : anahtar;
  if (!MALZEME.has(tam)) {
    const m = yap();
    if (saydam) {
      m.transparent = true;
      m.opacity *= .9;
      if (m.emissive && m.color && m.color.getHex() !== 0x141017) {
        m.emissive.lerp(m.color, .16);
        m.emissiveIntensity = Math.max(m.emissiveIntensity, .28);
      }
    }
    MALZEME.set(tam, m);
  }
  return MALZEME.get(tam);
}

function parlak(renk, ek = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: renk,
    roughness: .3,
    metalness: 0,
    clearcoat: .7,
    clearcoatRoughness: .14,
    envMap: ortamDokusu(),
    envMapIntensity: .55,
    ...ek,
  });
}

function kumas(renk, ek = {}) {
  return new THREE.MeshStandardMaterial({
    color: renk,
    roughness: .66,
    metalness: 0,
    envMap: ortamDokusu(),
    envMapIntensity: .3,
    ...ek,
  });
}

function kaplama(renk, ek = {}) {
  return new THREE.MeshStandardMaterial({
    color: renk,
    roughness: .38,
    metalness: .05,
    envMap: ortamDokusu(),
    envMapIntensity: .45,
    ...ek,
  });
}

function isikMalzemesi(renk, guc = 1.8) {
  return new THREE.MeshStandardMaterial({
    color: renk,
    emissive: renk,
    emissiveIntensity: guc,
    roughness: .35,
  });
}

// siyah yüzeylerde silueti ayıran fresnel kenar ışığı (karakter başına ışık yok)
function kenarIsigiEkle(m, renk, guc, us) {
  m.onBeforeCompile = (golgelendirici) => {
    golgelendirici.uniforms.kenarRenk = { value: new THREE.Color(renk) };
    golgelendirici.uniforms.kenarGuc = { value: guc };
    golgelendirici.fragmentShader = 'uniform vec3 kenarRenk;\nuniform float kenarGuc;\n' + golgelendirici.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float kenarF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), ${us.toFixed(2)});
      totalEmissiveRadiance += kenarRenk * kenarF * kenarGuc;`,
    );
  };
  m.customProgramCacheKey = () => 'kenar-' + us.toFixed(2);
  return m;
}

function obsidyen(donus = 0) {
  const m = parlak('#0a0c11', {
    roughness: .2,
    clearcoat: 1,
    clearcoatRoughness: .05,
    envMap: ortamDokusu(donus),
    envMapIntensity: 1.0,
  });
  return kenarIsigiEkle(m, '#cfeaff', .45, 5);
}

// ters yüzlü, normal boyunca şişirilmiş kontur malzemesi (karakter başına bir tane, setKontur'da üretilir)
function konturMalzemesi(renk) {
  const m = new THREE.MeshBasicMaterial({ color: renk, side: THREE.BackSide, transparent: true, opacity: .92 });
  m.onBeforeCompile = (golgelendirici) => {
    golgelendirici.vertexShader = golgelendirici.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  transformed += normal * 0.018;',
    );
  };
  m.customProgramCacheKey = () => 'kontur';
  return m;
}

/* ---------- robot yüz ekranı dokuları ---------- */
const GOZ_DURUMLARI = ['acik', 'odakli', 'dusunen', 'kapali', 'mutlu'];
function yuzDokusu(durum) {
  const tuval = document.createElement('canvas');
  tuval.width = 256;
  tuval.height = 256;
  const c = tuval.getContext('2d');
  // siyah ekran: yuvarlatılmış dikdörtgen, dışı saydam
  c.fillStyle = '#04060b';
  c.beginPath();
  c.roundRect(20, 58, 216, 142, 64);
  c.fill();
  c.fillStyle = '#5cc2ff';
  c.strokeStyle = '#5cc2ff';
  c.shadowColor = '#2f8fff';
  c.shadowBlur = 16;
  c.lineCap = 'round';
  const hap = (x, y, g, h) => {
    c.beginPath();
    c.roundRect(x - g / 2, y - h / 2, g, h, Math.min(g, h) / 2);
    c.fill();
  };
  const yay = (x, y, bas, son) => {
    c.lineWidth = 11;
    c.beginPath();
    c.arc(x, y, 20, bas, son);
    c.stroke();
  };
  if (durum === 'acik') {
    hap(94, 128, 32, 50);
    hap(162, 128, 32, 50);
  } else if (durum === 'odakli') {
    hap(94, 134, 40, 20);
    hap(162, 134, 40, 20);
  } else if (durum === 'dusunen') {
    hap(102, 114, 26, 34);
    hap(170, 108, 30, 44);
  } else if (durum === 'kapali') {
    yay(94, 120, Math.PI * .15, Math.PI * .85);
    yay(162, 120, Math.PI * .15, Math.PI * .85);
  } else {
    yay(94, 142, Math.PI * 1.15, Math.PI * 1.85);
    yay(162, 142, Math.PI * 1.15, Math.PI * 1.85);
  }
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.anisotropy = 4;
  return doku;
}

function yuzMalzemesi(durum, saydam) {
  return malzeme('robot:yuz:' + durum, () => {
    const doku = yuzDokusu(durum);
    return new THREE.MeshStandardMaterial({
      map: doku,
      emissiveMap: doku,
      emissive: '#ffffff',
      emissiveIntensity: 1.25,
      roughness: .12,
      envMap: ortamDokusu(),
      envMapIntensity: 1.1,
      alphaTest: .5,
    });
  }, saydam);
}

/* ---------- astronot ---------- */
const ASTRONOT_RENK = {
  siyah: { tulum: '#0a0c11', kask: '#0a0c11', cerceve: '#303844', bot: '#0a0c11', eldiven: '#0a0c11', vurgu: '#0a0c11', sade: true },
  kirmizi: { tulum: '#d63a2f', kask: '#f3f4f6', cerceve: '#2b313b', sirt: '#eef0f3', bot: '#f1f2f4', eldiven: '#d63a2f', omuz: '#d63a2f', manset: '#f1f2f4', diz: '#2b313b', kemer: '#2b313b', panel: '#e8ecf1', turRengi: '#d63a2f' },
  turuncu: { tulum: '#eef0f3', kask: '#f6f7f9', cerceve: '#f1c66b', altinCerceve: true, sirt: '#e6eaef', bot: '#eceef1', eldiven: '#e2e6ea', omuz: '#ff8a3d', manset: '#ff8a3d', diz: '#ff8a3d', kemer: '#ff8a3d', panel: '#d9dee5', turRengi: '#ff8a3d' },
  pembe: { tulum: '#f2f1f5', kask: '#f7f6fa', cerceve: '#c9cfd8', sirt: '#ebe8f0', bot: '#efedf2', eldiven: '#f2f1f5', omuz: '#e79cc2', manset: '#b79be0', diz: '#e79cc2', kemer: '#b79be0', panel: '#e3dcec', turRengi: '#e79cc2' },
};
const KASK_R = .34;
const VIZOR_ACI = 1.0;

function astronotGeometrileri() {
  return geo('astronot', () => {
    const g = {};
    g.govde = torna([[0, 0], [.12, 0], [.18, .02], [.205, .07], [.21, .14], [.2, .22], [.196, .28], [.205, .35], [.2, .41], [.17, .46], [.12, .49], [0, .5]]);
    g.govde.scale(1, 1, .86);
    g.kemer = halka(.205, .014);
    g.kemer.scale(1, 1, .86);
    g.boyun = halka(.145, .036);
    g.panel = yuvarlakKutu(.23, .18, .03, .035);
    g.dugmeler = mergeGeometries([
      yerlestir(new THREE.CylinderGeometry(.013, .013, .012, 12), -.045, .015, 0, Math.PI / 2),
      yerlestir(new THREE.CylinderGeometry(.013, .013, .012, 12), 0, .015, 0, Math.PI / 2),
      yerlestir(new THREE.CylinderGeometry(.013, .013, .012, 12), .045, .015, 0, Math.PI / 2),
    ]);
    g.durumIsigi = yerlestir(new THREE.CylinderGeometry(.016, .016, .012, 14), 0, 0, 0, Math.PI / 2);
    g.sirt = yuvarlakKutu(.3, .32, .13, .06);
    g.omuz = kure(.068, 20, 14);
    g.omuz.scale(1, .75, 1);
    g.sirtSerit = yuvarlakKutu(.24, .06, .135, .018);
    const kaskProfil = [];
    for (let i = 0; i <= 14; i++) {
      const aci = 2.66 * (1 - i / 14);
      kaskProfil.push([KASK_R * Math.sin(aci), KASK_R * Math.cos(aci)]);
    }
    kaskProfil[0] = [kaskProfil[0][0] - .012, kaskProfil[0][1] + .004];
    g.kask = torna(kaskProfil);
    g.vizor = kureKapak(KASK_R + .006, VIZOR_ACI);
    const cerceveR = (KASK_R + .006) * Math.sin(VIZOR_ACI);
    const cerceveZ = (KASK_R + .006) * Math.cos(VIZOR_ACI);
    g.cerceve = new THREE.TorusGeometry(cerceveR, .021, 8, 28);
    g.cerceve.translate(0, 0, cerceveZ);
    g.kulak = mergeGeometries([
      yerlestir(new THREE.CylinderGeometry(.07, .075, .05, 20), -KASK_R + .006, 0, 0, 0, 0, Math.PI / 2),
      yerlestir(new THREE.CylinderGeometry(.07, .075, .05, 20), KASK_R - .006, 0, 0, 0, 0, Math.PI / 2),
    ]);
    // Beyaz kabuk üzerinde yalnız tepe–ense yayı; ön yarımküreye ve vizöre uzanmaz.
    g.tepeSeridi = new THREE.CylinderGeometry(KASK_R + .003, KASK_R + .003, .035, 28, 1, true, Math.PI / 2, Math.PI / 2 + .4);
    g.tepeSeridi.rotateZ(Math.PI / 2);
    g.ustKol = kapsul(.064, .2);
    g.altKol = kapsul(.047, .2);
    g.manset = mergeGeometries([
      yerlestir(halka(.048, .014, 20), 0, .19, 0),
      yerlestir(new THREE.CylinderGeometry(.052, .052, .05, 20), 0, .174, 0),
    ]);
    g.eldiven = [-1, 1].map(taraf => mergeGeometries([
      yerlestir(kure(.058, 16, 12), 0, .052, 0, 0, 0, 0, 1, 1.12, .62),
      yerlestir(kapsul(.02, .03, 10), taraf * .045, .03, .008, 0, 0, -taraf * .7),
    ]));
    g.parmak = kapsul(.016, .05, 10);
    g.bilekPanel = yuvarlakKutu(.07, .05, .024, .012);
    g.uyluk = kapsul(.074, .2);
    g.baldir = kapsul(.066, .2);
    g.diz = yerlestir(kure(.074, 18, 12), 0, 0, 0, 0, 0, 0, 1, .9, .85);
    g.bot = torna([[0, -.1], [.07, -.1], [.088, -.088], [.095, -.06], [.09, -.025], [.078, .005], [.066, .025], [0, .03]]);
    g.bot.scale(1, 1, 1.3);
    g.bot.translate(0, 0, .022);
    g.botBandi = yerlestir(halka(.079, .016, 20), 0, -.005, .022, 0, 0, 0, 1, 1.5, 1.25);
    return g;
  });
}

function astronotRenkliGeometrileri(tur) {
  return geo('astronot:renkli:' + tur, () => {
    const g = astronotGeometrileri();
    const r = ASTRONOT_RENK[tur];
    const pembe = tur === 'pembe';
    return {
      kaskDetay: renkliBirlestir([
        [g.kulak.clone().scale(1, 1.25, 1.25), r.turRengi],
        [g.tepeSeridi, r.turRengi],
      ]),
      vurgu: renkliBirlestir([
        [yerlestir(g.omuz.clone(), -.2, .41, .01, 0, 0, 0, pembe ? 1.16 : 1, pembe ? 1.25 : 1, pembe ? 1.12 : 1), r.omuz],
        [yerlestir(g.omuz.clone(), .2, .41, .01, 0, 0, 0, pembe ? 1.16 : 1, pembe ? 1.25 : 1, pembe ? 1.12 : 1), r.omuz],
        [yerlestir(g.kemer.clone(), 0, .13, 0), r.kemer],
        [yerlestir(g.sirtSerit.clone(), 0, .3, -.205), r.manset],
        [yerlestir(yuvarlakKutu(.29, .035, .135, .014), 0, .45, -.205), r.turRengi],
      ]),
      altKol: renkliBirlestir([
        [g.altKol, r.tulum],
        [g.manset, r.manset],
        ...(pembe ? [[yerlestir(new THREE.CylinderGeometry(.05, .05, .065, 20), 0, .015, 0), r.manset]] : []),
      ]),
      baldir: renkliBirlestir([[g.baldir, r.tulum], [g.diz.clone().scale(1, pembe ? 1.35 : 1, pembe ? 1.08 : 1), r.diz]]),
      bot: renkliBirlestir([[g.bot, r.bot], [g.botBandi, r.manset]]),
    };
  });
}

function astronotKur(y, tur) {
  const r = ASTRONOT_RENK[tur] || ASTRONOT_RENK.kirmizi;
  const g = astronotGeometrileri();
  const M = (ad, yap) => malzeme('astronot:' + tur + ':' + ad + (ad === 'kask' || ad === 'vizor' || ad === 'obsidyen' ? ':' + y.yansima : ''), yap, y.saydam);
  const sade = !!r.sade;
  const renkli = sade ? null : astronotRenkliGeometrileri(tur);
  const yansima = ortamDokusu(y.yansima);
  const m = {};
  if (sade) {
    const obs = M('obsidyen', () => obsidyen(y.yansima));
    m.tulum = obs;
    m.kask = obs;
    m.uzuv = M('uzuv', () => kenarIsigiEkle(kaplama(r.tulum, { roughness: .22, envMapIntensity: 1 }), '#cfeaff', .45, 5));
    m.bot = m.uzuv;
    m.eldiven = m.uzuv;
    m.cerceve = M('cerceve', () => kaplama(r.cerceve, { roughness: .3, metalness: .3 }));
    m.vizor = M('vizor', () => kenarIsigiEkle(parlak('#020305', { roughness: .07, metalness: .3, clearcoat: 1, clearcoatRoughness: .03, envMap: yansima, envMapIntensity: 1 }), '#bfe4ff', .25, 5));
  } else {
    m.tulum = M('tulum', () => kumas(r.tulum));
    m.uzuv = m.tulum;
    m.ustKol = M('ust-kol', () => kumas(r.omuz));
    m.kask = M('kask', () => parlak(r.kask, { roughness: .24, envMap: yansima }));
    m.renkli = malzeme('ortak:renkli-kaplama', () => kaplama('#ffffff', { vertexColors: true, roughness: .46 }), y.saydam);
    m.bot = m.renkli;
    m.eldiven = M('eldiven', () => kaplama(r.eldiven, { roughness: .5 }));
    m.sirt = M('sirt', () => kaplama(r.sirt, { roughness: .36 }));
    m.panel = M('panel', () => kaplama(r.panel, { roughness: .35 }));
    m.kaskDetay = M('kask-detay', () => kaplama(r.kask));
    m.cerceve = r.altinCerceve
      ? M('cerceve', () => kaplama(r.cerceve, { roughness: .22, metalness: .6, envMapIntensity: .8 }))
      : M('cerceve', () => kaplama(r.cerceve, { roughness: .3, metalness: .2 }));
    m.vizor = malzeme('astronot:vizor:' + y.yansima, () => parlak('#070a12', { roughness: .07, metalness: .4, clearcoat: 1, clearcoatRoughness: .03, envMap: yansima, envMapIntensity: 1.2 }), y.saydam);
  }
  const isik = malzeme('ortak:isik-cyan', () => isikMalzemesi('#62d6ff', 2.2), y.saydam);

  // gövde
  y.ekle(y.govde, g.govde, m.tulum);
  y.ekle(y.govde, g.boyun, sade ? m.cerceve : m.kaskDetay, 0, .49, 0);
  if (sade) {
    y.ekle(y.govde, g.durumIsigi, isik, 0, .33, .17, -.1, 0, 0, false);
  } else {
    y.ekle(y.govde, renkli.vurgu, m.renkli);
    const panel = y.ekle(y.govde, g.panel, m.panel, 0, .31, .168, -.1);
    y.ekle(panel, g.dugmeler, isik, 0, -.02, .018, 0, 0, 0, false);
    y.ekle(y.govde, g.sirt, m.sirt, 0, .3, -.205);
  }

  // Kask yansıması yalnız ortamdan gelir; yapay C yayı yoktur.
  const kaskGrup = new THREE.Group();
  kaskGrup.position.set(0, .35, .02);
  y.bas.add(kaskGrup);
  y.ekle(kaskGrup, g.kask, m.kask);
  const vizorGrup = new THREE.Group();
  vizorGrup.rotation.x = .16;
  kaskGrup.add(vizorGrup);
  y.ekle(vizorGrup, g.vizor, m.vizor);
  y.ekle(vizorGrup, g.cerceve, m.cerceve);
  if (!sade) y.ekle(kaskGrup, renkli.kaskDetay, m.renkli, 0, 0, 0, 0, 0, 0, false);

  // kollar ve bacaklar (ters kinematikle her karede yerleşir)
  const kollar = [0, 1].map(i => {
    const taraf = i ? 1 : -1;
    const ust = y.ekle(y.kok, g.ustKol, sade ? m.uzuv : m.ustKol);
    const alt = y.ekle(y.kok, sade ? g.altKol : renkli.altKol, sade ? m.uzuv : m.renkli);
    const el = new THREE.Group();
    y.kok.add(el);
    const avuc = new THREE.Group();
    avuc.position.set(0, .052, 0);
    el.add(avuc);
    // -20° bilek ve -8° tabla için eldivenin yüzeye teğet noktası.
    const temas = new THREE.Group();
    temas.position.set(0, .0971, -.026);
    el.add(temas);
    y.ekle(el, g.eldiven[i], m.eldiven, 0, 0, 0, 0, 0, 0, false);
    if (i === 0 && !sade) y.ekle(el, g.bilekPanel, m.panel, 0, -.045, .062, 0, 0, 0, false);
    const parmak = i === 1 ? y.ekle(el, g.parmak, m.eldiven, 0, .09, .0, 0, 0, 0, false) : null;
    if (parmak) parmak.visible = false;
    return { ust, alt, el, avuc, temas, parmak, taraf, top: null };
  });
  const bacaklar = [0, 1].map(i => {
    const ust = y.ekle(y.kok, g.uyluk, m.uzuv);
    const alt = y.ekle(y.kok, sade ? g.baldir : renkli.baldir, sade ? m.uzuv : m.renkli);
    const ayak = y.ekle(y.kok, sade ? g.bot : renkli.bot, m.bot);
    return { ust, alt, diz: null, ayak };
  });

  return {
    aile: 'insansi',
    basPivot: [0, .47, 0],
    tepe: new THREE.Vector3(0, .35 + KASK_R, .02),
    omuz: [new THREE.Vector3(-.215, .4, .02), new THREE.Vector3(.215, .4, .02)],
    kalca: [new THREE.Vector3(-.1, .09, 0), new THREE.Vector3(.1, .09, 0)],
    kolBoy: [.2, .2],
    bacakBoy: [.2, .2],
    kollar,
    bacaklar,
  };
}

/* ---------- iskelet ---------- */
function iskeletGeometrileri() {
  return geo('iskelet', () => {
    const g = {};
    g.kafatasi = torna([[0, -.24], [.1, -.235], [.17, -.21], [.22, -.17], [.27, -.1], [.31, -.02], [.33, .06], [.33, .13], [.31, .2], [.27, .26], [.2, .31], [.11, .335], [0, .34]]);
    g.kafatasi.scale(1, 1, .96);
    g.oyuklar = mergeGeometries([
      yerlestir(kure(.096, 18, 14), -.125, .0, .25, 0, 0, 0, 1, 1.08, .55),
      yerlestir(kure(.096, 18, 14), .125, .0, .25, 0, 0, 0, 1, 1.08, .55),
      yerlestir(new THREE.ConeGeometry(.034, .055, 12), 0, -.105, .292, 0, 0, Math.PI, 1, 1, .5),
    ]);
    const dislar = [];
    for (let i = 0; i < 6; i++) {
      const aci = -.62 + i * .248;
      dislar.push(yerlestir(kapsul(.021, .022, 10), .165 * Math.sin(aci), -.03, .085 + .17 * Math.cos(aci)));
    }
    g.cene = mergeGeometries([
      yerlestir(kure(1, 22, 14), 0, -.06, .11, 0, 0, 0, .2, .08, .165),
      ...dislar,
    ]);
    const parcalar = [
      yerlestir(kapsul(.03, .52, 12), 0, .05, -.03),
      yerlestir(new THREE.CylinderGeometry(.046, .046, .03, 16), 0, .14, -.03),
      yerlestir(new THREE.CylinderGeometry(.046, .046, .03, 16), 0, .2, -.03),
      yerlestir(new THREE.CylinderGeometry(.04, .04, .025, 16), 0, .52, -.03),
      yerlestir(kapsul(.03, .18, 12), 0, .22, .13),
      yerlestir(new THREE.TorusGeometry(.1, .036, 10, 24), 0, .055, -.01, Math.PI / 2, 0, 0, 1.28, 1, .82),
      yerlestir(kure(.056, 16, 12), -.17, .42, -.01),
      yerlestir(kure(.056, 16, 12), .17, .42, -.01),
    ];
    [[.155, .38], [.145, .31], [.125, .24]].forEach(([yr, yy]) => {
      for (const taraf of [-1, 1]) {
        const kaburga = new THREE.TorusGeometry(yr, .03, 10, 22, 2.2);
        kaburga.rotateZ(-.63);
        kaburga.rotateX(Math.PI / 2);
        kaburga.scale(taraf, .8, .72);
        // Aynalama, üçgenlerin ön yüzünü ters çevirmemeli.
        if (taraf < 0) {
          const indis = kaburga.index;
          for (let i = 0; i < indis.count; i += 3) {
            const ilk = indis.getX(i);
            indis.setX(i, indis.getX(i + 2));
            indis.setX(i + 2, ilk);
          }
        }
        kaburga.translate(0, yy, .02);
        parcalar.push(kaburga);
      }
    });
    g.govde = mergeGeometries(parcalar);
    g.ustKol = kapsul(.034, .2, 12);
    g.altKol = kapsul(.031, .19, 12);
    g.eklem = kure(.048, 16, 12);
    g.el = [-1, 1].map(taraf => mergeGeometries([
      yerlestir(kure(.054, 16, 12), 0, .045, 0, 0, 0, 0, 1, .95, .72),
      yerlestir(kapsul(.017, .035, 10), -.03, .08, .004, 0, 0, .12),
      yerlestir(kapsul(.017, .04, 10), 0, .085, .004),
      yerlestir(kapsul(.017, .035, 10), .03, .08, .004, 0, 0, -.12),
      yerlestir(kapsul(.018, .03, 10), taraf * .05, .03, .01, 0, 0, -taraf * .8),
    ]));
    g.parmak = kapsul(.016, .05, 10);
    g.uyluk = kapsul(.038, .19, 12);
    g.baldir = kapsul(.036, .19, 12);
    g.diz = kure(.05, 16, 12);
    g.ayak = mergeGeometries([
      yerlestir(kure(.07, 18, 12), 0, -.035, .035, 0, 0, 0, 1, .7, 1.45),
      yerlestir(kure(.03, 12, 10), -.034, -.045, .125),
      yerlestir(kure(.03, 12, 10), 0, -.045, .135),
      yerlestir(kure(.03, 12, 10), .034, -.045, .125),
    ]);
    return g;
  });
}

function iskeletKur(y) {
  const g = iskeletGeometrileri();
  const kemik = malzeme('iskelet:kemik', () => new THREE.MeshStandardMaterial({
    color: '#ebe2cb',
    roughness: .62,
    envMap: ortamDokusu(),
    envMapIntensity: .25,
  }), y.saydam);
  const oyuk = malzeme('iskelet:oyuk', () => new THREE.MeshStandardMaterial({ color: '#141017', roughness: .85 }), y.saydam);

  y.ekle(y.govde, g.govde, kemik);
  const kafa = new THREE.Group();
  kafa.position.set(0, .37, .01);
  y.bas.add(kafa);
  y.ekle(kafa, g.kafatasi, kemik);
  y.ekle(kafa, g.oyuklar, oyuk);
  const ceneGrup = new THREE.Group();
  ceneGrup.position.set(0, -.17, -.02);
  kafa.add(ceneGrup);
  y.ekle(ceneGrup, g.cene, kemik);

  const kollar = [0, 1].map(i => {
    const taraf = i ? 1 : -1;
    const ust = y.ekle(y.kok, g.ustKol, kemik);
    const alt = y.ekle(y.kok, g.altKol, kemik);
    const top = y.ekle(y.kok, g.eklem, kemik);
    const el = new THREE.Group();
    y.kok.add(el);
    const avuc = new THREE.Group();
    avuc.position.set(0, .045, 0);
    el.add(avuc);
    const temas = new THREE.Group();
    temas.position.set(0, .133, -.011);
    el.add(temas);
    y.ekle(el, g.el[i], kemik, 0, 0, 0, 0, 0, 0, false);
    const parmak = i === 1 ? y.ekle(el, g.parmak, kemik, 0, .09, 0, 0, 0, 0, false) : null;
    if (parmak) parmak.visible = false;
    return { ust, alt, el, avuc, temas, parmak, taraf, top };
  });
  const bacaklar = [0, 1].map(() => {
    const ust = y.ekle(y.kok, g.uyluk, kemik);
    const alt = y.ekle(y.kok, g.baldir, kemik);
    const diz = y.ekle(y.kok, g.diz, kemik);
    const ayak = y.ekle(y.kok, g.ayak, kemik);
    return { ust, alt, diz, ayak };
  });

  return {
    aile: 'insansi',
    basPivot: [0, .44, 0],
    tepe: new THREE.Vector3(0, .37 + .34, .01),
    omuz: [new THREE.Vector3(-.17, .42, -.01), new THREE.Vector3(.17, .42, -.01)],
    kalca: [new THREE.Vector3(-.088, .055, 0), new THREE.Vector3(.088, .055, 0)],
    kolBoy: [.2, .19],
    bacakBoy: [.19, .19],
    ceneGrup,
    kollar,
    bacaklar,
  };
}

/* ---------- robot ---------- */
function robotGeometrileri() {
  return geo('robot', () => {
    const g = {};
    g.govde = torna([[0, -.07], [.05, -.062], [.1, -.035], [.15, .03], [.195, .13], [.228, .25], [.24, .34], [.236, .42], [.216, .48], [.178, .52], [.12, .54], [0, .545]]);
    g.govde.scale(1, 1, .9);
    g.yaka = halka(.13, .022);
    g.bas = kure(.25, 28, 20);
    g.yuz = kureKapak(.2525, .98, true);
    g.diskler = mergeGeometries([
      yerlestir(new THREE.CylinderGeometry(.062, .066, .03, 22), -.244, 0, 0, 0, 0, Math.PI / 2),
      yerlestir(new THREE.CylinderGeometry(.062, .066, .03, 22), .244, 0, 0, 0, 0, Math.PI / 2),
    ]);
    g.kanat = torna([[0, -.41], [.016, -.405], [.038, -.35], [.055, -.24], [.058, -.13], [.046, -.045], [.027, -.009], [0, 0]], 20);
    g.halka = halka(.105, .017);
    g.gogusIsigi = yuvarlakKutu(.07, .018, .012, .009);
    return g;
  });
}

function robotKur(y) {
  const g = robotGeometrileri();
  const beyaz = malzeme('robot:beyaz', () => kaplama('#f4f6f9', { roughness: .24, envMapIntensity: .65 }), y.saydam);
  const cyan = malzeme('ortak:isik-cyan', () => isikMalzemesi('#62d6ff', 2.2), y.saydam);
  const turuncu = malzeme('robot:disk', () => kaplama('#ff8a3d', { roughness: .35, emissive: '#ff8a3d', emissiveIntensity: .35 }), y.saydam);
  const suzulme = malzeme('robot:suzulme', () => new THREE.MeshBasicMaterial({ color: '#62d6ff', transparent: true, opacity: .8, depthWrite: false }), y.saydam);

  y.ekle(y.govde, g.govde, beyaz);
  y.ekle(y.govde, g.yaka, cyan, 0, .555, 0, 0, 0, 0, false);
  y.ekle(y.govde, g.gogusIsigi, cyan, 0, .36, .218, -.05, 0, 0, false);
  y.ekle(y.govde, g.halka, suzulme, 0, -.17, 0, 0, 0, 0, false, true);
  const kafa = new THREE.Group();
  kafa.position.set(0, .22, 0);
  kafa.scale.set(1, .9, 1);
  y.bas.add(kafa);
  y.ekle(kafa, g.bas, beyaz);
  const yuzGrup = new THREE.Group();
  yuzGrup.rotation.x = .1;
  kafa.add(yuzGrup);
  const yuz = y.ekle(yuzGrup, g.yuz, yuzMalzemesi('acik', y.saydam), 0, 0, 0, 0, 0, 0, false, true);
  y.ekle(kafa, g.diskler, turuncu);
  const gozMalzeme = {};
  GOZ_DURUMLARI.forEach(d => {
    gozMalzeme[d] = yuzMalzemesi(d, y.saydam);
  });

  const kollar = [0, 1].map(i => {
    const taraf = i ? 1 : -1;
    const kanat = y.ekle(y.kok, g.kanat, beyaz);
    const el = new THREE.Group();
    el.position.set(0, -.405, 0);
    kanat.add(el);
    return { kanat, el, avuc: el, temas: el, taraf };
  });

  return {
    aile: 'robot',
    basPivot: [0, .58, 0],
    tepe: new THREE.Vector3(0, .22 + .225, 0),
    omuz: [new THREE.Vector3(-.33, .45, 0), new THREE.Vector3(.33, .45, 0)],
    kollar,
    bacaklar: [],
    yuz,
    gozMalzeme,
  };
}

/* ---------- pozlar ---------- */
// her poz sabit sıralı bir Float32Array; karışım ve eklemeler bu dizi üzerinde yapılır
const ANAHTARLAR = ['kx', 'ky', 'kz', 'krx', 'kry', 'krz', 'grx', 'grz', 'brx', 'bry', 'brz',
  'eLx', 'eLy', 'eLz', 'eRx', 'eRy', 'eRz', 'eLd', 'eRd', 'aLx', 'aLy', 'aLz', 'aRx', 'aRy', 'aRz', 'cene', 'temas',
  'gevsek', 'kavus', 'bpy', 'bpz', 'gpz'];
const I = Object.fromEntries(ANAHTARLAR.map((a, i) => [a, i]));
const UCLULER = { eL: 'eL', eR: 'eR', aL: 'aL', aR: 'aR' };

function derle(nesne) {
  const dizi = new Float32Array(ANAHTARLAR.length);
  Object.entries(nesne).forEach(([ad, deger]) => {
    if (UCLULER[ad]) {
      dizi[I[ad + 'x']] = deger[0];
      dizi[I[ad + 'y']] = deger[1];
      dizi[I[ad + 'z']] = deger[2];
    } else if (ad in I) {
      dizi[I[ad]] = deger;
    }
  });
  return dizi;
}

const INSANSI_TEMEL = {
  kx: 0, ky: 0, kz: 0, krx: 0, kry: 0, krz: 0,
  grx: .20, grz: 0,
  brx: .06, bry: 0, brz: 0,
  eL: [-.12, .33, .42], eR: [.12, .33, .42], eLd: 0, eRd: 0,
  aL: [-.12, -.17, .25], aR: [.12, -.17, .25],
  cene: 0, temas: 1,
};
const ROBOT_TEMEL = {
  ...INSANSI_TEMEL,
  kz: 0,
  grx: .04,
  brx: .1,
  eL: [-.17, .33, .37],
  eR: [.17, .33, .37],
};
const AYAKTA_AYAK = { aL: [-.1, -.33, .03], aR: [.1, -.33, .03] };
const KUCUK_Y = { insansi: .42, robot: .32 };

// jestler: aile temeline uygulanan farklar
const JEST_FARK = {
  calis: {},
  sakin: { grx: .02, brx: -.03, bry: .06, eL: [-.15, .21, .2], eR: [.15, .21, .21] },
  selam: { grx: 0, brx: -.04, brz: -.05, eR: [.29, .74, .21], eRd: -.4, eL: [-.14, .39, .24] },
  telsiz: { grx: .02, bry: .18, brz: -.1, eL: [-.26, .6, .27], eLd: .5, eR: [.15, .39, .24] },
  'el-salla': { grx: 0, brz: .08, eR: [.36, .76, .15], eL: [-.14, .39, .24] },
  isaret: { grx: .18, bry: .08, eR: [.12, .5, .44], eL: [-.14, .39, .24] },
  dur: { grx: 0, brx: -.06, eL: [-.15, .56, .38], eR: [.15, .56, .38] },
  'omuz-silk': { grx: -.02, brx: -.08, brz: .14, eL: [-.34, .49, .19], eR: [.34, .49, .19], eLd: 1.5, eRd: -1.5 },
  tasi: { grx: .1, brx: .22, eL: [-.25, .41, .3], eR: [.25, .41, .3], eLd: -.8, eRd: -.8 },
  'yan-bak': { grx: .18, gpz: -.18, bry: -.6, brz: -.08, temas: 1 },
  'hizli-yaz': { grx: .24, gpz: -.18, brx: .24, bry: -.04, temas: 1 },
  'ufka-bak': { grx: .04, brx: -.13, bry: .3, eR: [.20, .84, .28], eL: [-.26, .20, .03] },
  liste: { grx: .12, brx: .26, bry: -.18, eL: [-.16, .41, .34], eR: [.04, .44, .38], eLd: 1.4 },
  yaslan: { grx: -.08, gpz: -.12, brx: -.12, brz: -.08, eL: [-.28, .17, -.03], eR: [.28, .17, -.03] },
  'kafa-kasi': { grx: .02, brx: .14, brz: -.16, eR: [.29, .79, .12], eL: [-.23, .18, .03] },
};

// Kanat uçları için erişilebilir ve birbirinden ayrılan jest karşılıkları.
const ROBOT_JEST = {
  'yan-bak': { grx: .04, gpz: 0 },
  'hizli-yaz': { grx: .07, gpz: 0 },
  selam: { eR: [.48, .79, .12] },
  telsiz: { eL: [-.27, .76, .22] },
  'el-salla': { eR: [.49, .78, .1] },
  isaret: { eR: [.22, .48, .39] },
  dur: { eL: [-.32, .61, .32], eR: [.32, .61, .32] },
  'omuz-silk': { eL: [-.59, .64, .17], eR: [.59, .64, .17] },
  tasi: { eL: [-.23, .39, .36], eR: [.23, .39, .36] },
  'ufka-bak': { eR: [.23, .78, .20] },
  liste: { eL: [-.18, .39, .33], eR: [.11, .48, .33] },
  yaslan: { grx: -.07, gpz: 0, eL: [-.48, .13, .10], eR: [.48, .13, .10] },
  'kafa-kasi': { eR: [.28, .77, .08] },
};

function jestAdi(ad) {
  if (JEST_FARK[ad]) return ad;
  return 'selam';
}

const POZ_ONBELLEK = new Map();
function pozSeti(aile, tur, kucuk, dinlenme) {
  const anahtar = [aile, tur, kucuk ? 'k' : 'b', dinlenme].join('|');
  if (POZ_ONBELLEK.has(anahtar)) return POZ_ONBELLEK.get(anahtar);
  const robot = aile === 'robot';
  const iskelet = tur === 'iskelet';
  const T = { ...(robot ? ROBOT_TEMEL : INSANSI_TEMEL), temas: 0 };
  const ayakta = (n) => kucuk ? { ...n, ...AYAKTA_AYAK, ky: (n.ky || 0) + KUCUK_Y[aile], kz: 0, krx: 0, gpz: 0 } : n;
  const set = { jest: {} };

  // çalışma ve düşünme
  if (kucuk && robot) {
    set.calis = { ...T, kz: 0, brx: .25, eL: [-.13, .35, .3], eR: [.1, .38, .3] };
  } else if (kucuk) {
    set.calis = { ...T, grx: 0, brx: .28, eL: [-.07, .3, .25], eR: [.02, .35, .25] };
  } else {
    set.calis = { ...T, temas: 1 };
  }
  if (robot) {
    set.dusun = { ...T, kz: .02, brx: .04, bry: -.15, brz: .25, eR: [.2, .55, .35], eL: [-.3, .2, .15] };
  } else if (iskelet) {
    set.dusun = { ...T, grx: .04, brx: .1, brz: .1, bry: -.08, eR: [.07, .44, .3], eRd: .4 };
  } else {
    set.dusun = { ...T, grx: .02, brx: .15, bry: -.12, brz: .12, eR: [.08, .48, .3], eRd: .6 };
  }
  if (kucuk) set.dusun = { ...set.calis, brx: .12, brz: .12 };

  // dinlenme
  if (robot) {
    set.dinlen = { ...T, ky: -.14, kz: 0, grx: .1, brx: .22, eL: [-.36, .0, .05], eR: [.36, .0, .05] };
  } else if (dinlenme === 'ceo') {
    // Büyük kask geriye dönerken boyuna oturur, arkalığın önünde kalır.
    set.dinlen = {
      ...T,
      kz: .08,
      grx: -.18,
      brx: -.12,
      brz: .18,
      bpy: -.035,
      bpz: .17,
      kavus: 1,
      eL: [-.045, .22, .13],
      eR: [.045, .23, .13],
      aL: [-.11, -.19, .22],
      aR: [.11, -.19, .22],
    };
  } else if (dinlenme === 'suzul') {
    // Eller kök-yereldir: yükselmenin altında, kalçadan ayrı ve gevşek durur.
    set.dinlen = {
      ...T,
      ky: .28,
      kz: .14,
      grx: -.28,
      grz: .08,
      brx: -.25,
      brz: .20,
      gevsek: 1,
      eL: [-.30, -.03, -.04],
      eR: [.30, -.03, -.04],
      aL: [-.16, -.135, .08],
      aR: [.16, -.115, .10],
    };
  } else if (iskelet) {
    set.dinlen = { ...T, kz: .02, grx: .08, brx: .16, brz: .45, cene: .6, eL: [-.11, .2, .2], eR: [.12, .2, .22], aL: [-.12, -.2, .2], aR: [.12, -.19, .23] };
  } else {
    set.dinlen = { ...T, kz: .02, grx: .1, brx: .4, bry: .1, brz: .24, eL: [-.10, .12, .18], eR: [.10, .12, .18], aL: [-.13, -.2, .2], aR: [.13, -.19, .23] };
  }
  if (kucuk && robot) {
    set.dinlen = { ...T, ky: -.06, kz: 0, grx: .1, brx: .25, eL: [-.36, .05, .05], eR: [.36, .05, .05] };
  } else if (kucuk) {
    set.dinlen = { ...T, ky: .06, grx: .05, brx: .32, eL: [-.24, .12, .05], eR: [.24, .12, .05] };
  }

  // gerinme (uyanma, bitti kutlaması)
  set.gerin = robot
    ? { ...T, ky: .06, brx: -.2, eL: [-.42, .95, 0], eR: [.42, .95, 0] }
    : { ...T, grx: -.1, brx: -.25, eL: [-.25, .84, .06], eR: [.25, .84, .06] };
  if (!robot && !iskelet && !kucuk) {
    set.gerin = { ...set.gerin, kz: .06, bpy: -.035, bpz: .17 };
  }

  Object.entries(JEST_FARK).forEach(([ad, fark]) => {
    // Jestte oturağın önüne kay: baldır ve bot minderin önünden aşağı sarksın.
    // Dinlenme, çalışma ve küçük yardımcıların ayakta duruşu kendi temellerini korur.
    const oturus = !robot && !kucuk && ad !== 'calis' && ad !== 'sakin'
      ? { ky: .015, kz: .18, gpz: -.16, bpz: .14, aL: [-.12, -.12, .31], aR: [.12, -.12, .31] }
      : null;
    set.jest[ad] = derle(ayakta({ ...T, ...oturus, ...fark, ...(robot ? ROBOT_JEST[ad] : null), temas: kucuk ? 0 : (ad === 'calis' ? 1 : fark.temas || 0) }));
  });
  set.calis = derle(kucuk ? ayakta(set.calis) : set.calis);
  set.dusun = derle(kucuk ? ayakta(set.dusun) : set.dusun);
  set.dinlen = derle(kucuk ? ayakta(set.dinlen) : set.dinlen);
  set.gerin = derle(ayakta(set.gerin));
  POZ_ONBELLEK.set(anahtar, set);
  return set;
}

/* ---------- Ofis Mühendisi: kubbe kask, körüklü kollar ve kristal ---------- */
// Yatay kesitler hem kaskın tornasını hem de yüzeye oturan camı tarif eder.
const MUHENDIS_KESIT = [
  [.342, 0], [.384, .028], [.395, .09], [.398, .16], [.393, .23],
  [.38, .30], [.36, .36], [.329, .415], [.286, .462], [.234, .50],
  [.175, .525], [.105, .542], [.045, .548], [0, .55],
];

function muhendisYuzeyi(aci, y, pay) {
  let i = 1;
  while (i < MUHENDIS_KESIT.length - 1 && MUHENDIS_KESIT[i][1] < y) i++;
  const [r0, y0] = MUHENDIS_KESIT[i - 1];
  const [r1, y1] = MUHENDIS_KESIT[i];
  const r = THREE.MathUtils.lerp(r0, r1, (y - y0) / (y1 - y0)) + pay;
  return [r * Math.sin(aci), y, .83 * r * Math.cos(aci)];
}

// Düz bir oval yerine kubbeyi saran, köşeleri yuvarlatılmış geniş bir pencere.
function muhendisPencere(alt, ust, yariAci, pay) {
  const konum = [];
  const uv = [];
  const indis = [];
  const sutun = 32;
  const satir = 28;
  for (let j = 0; j <= satir; j++) {
    const oran = (1 - Math.cos(Math.PI * j / satir)) / 2;
    const y = alt + oran * (ust - alt);
    const kenar = Math.max(0, 1 - Math.min(y - alt, ust - y) / .073);
    const aci = yariAci - .24 * (1 - Math.sqrt(1 - kenar * kenar));
    for (let i = 0; i <= sutun; i++) {
      konum.push(...muhendisYuzeyi(aci * (2 * i / sutun - 1), y, pay));
      uv.push(i / sutun, oran);
      if (i === sutun || j === satir) continue;
      const a = j * (sutun + 1) + i;
      indis.push(a, a + 1, a + sutun + 1, a + 1, a + sutun + 2, a + sutun + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indis);
  g.setAttribute('position', new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Renkler camın kendi yüzeyinde karışır. Şerit kubbeyle döner ve küçük portrede de okunur.
function muhendisCamRengi(cam) {
  const uv = cam.attributes.uv;
  const renkler = [];
  const dip = new THREE.Color('#170e13');
  const kehribar = new THREE.Color('#59301d');
  const serit = new THREE.Color('#e9aacb');
  const tavan = new THREE.Color('#64647f');
  const renk = new THREE.Color();
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const kenar = Math.min(1, Math.hypot((u - .5) * 1.85, (v - .51) * 1.45));
    renk.copy(dip).lerp(kehribar, kenar ** 2 * .76);
    const eksen = .11 + .18 * v ** 2;
    const sol = ((u - eksen) / .074) ** 2 + ((v - .64) / .39) ** 4;
    const ust = ((u - .66) / .34) ** 4 + ((v - .91 + .075 * u) / .083) ** 2;
    renk.lerp(serit, .77 * Math.exp(-sol));
    renk.lerp(tavan, .52 * Math.exp(-ust));
    renkler.push(renk.r, renk.g, renk.b);
  }
  cam.setAttribute('color', new THREE.Float32BufferAttribute(renkler, 3));
}

// Aynı iki yarım daireyi dolaşan kesitler dış pahı, gömük oluğu ve paneli oluşturur.
function muhendisKulagi(x, mercan) {
  const kesit = [
    [0, -.0445, mercan], [.072, -.0445, mercan], [.079, -.042, mercan],
    [.082, -.035, mercan], [.082, .034, mercan], [.080, .040, mercan],
    [.077, .044, mercan], [.073, .0445, mercan], [.070, .0445, mercan],
    [.068, .041, '#a93850'], [.066, .039, '#92334c'], [.064, .042, '#d95065'],
    [.062, .043, '#e65469'], [0, .043, '#e65469'],
  ];
  const konum = [];
  const ton = [];
  const indis = [];
  const adim = 20;
  const cevre = (adim + 1) * 2;
  for (const [r, z, boya] of kesit) {
    const renk = new THREE.Color(boya);
    for (let j = 0; j < cevre; j++) {
      const ust = j <= adim;
      const aci = ust ? j * Math.PI / adim : Math.PI + (j - adim - 1) * Math.PI / adim;
      konum.push(x + r * Math.cos(aci), .625 + (ust ? .089 : -.089) + r * Math.sin(aci), -.028 + z);
      ton.push(renk.r, renk.g, renk.b);
    }
  }
  for (let s = 0; s < kesit.length - 1; s++) {
    for (let j = 0; j < cevre; j++) {
      const a = s * cevre + j;
      const b = s * cevre + (j + 1) % cevre;
      indis.push(a, b, a + cevre, b, b + cevre, a + cevre);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indis);
  g.setAttribute('position', new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(ton, 3));
  g.computeVertexNormals();
  return g;
}

// Tek plakanın deliklerinden tulumun kırmızısı görünür.
function muhendisRozeti() {
  const sekil = new THREE.Shape();
  const kenar = [[-.074, .039], [.039, .039], [.039, .060], [.074, .060],
    [.074, -.045], [.043, -.055], [.016, -.041], [-.015, -.054], [-.062, -.046]];
  sekil.setFromPoints(kenar.map(([x, y]) => new THREE.Vector2(x, y)));
  sekil.closePath();
  for (const x of [-.032, .037]) {
    const delik = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const aci = Math.PI / 2 + i * Math.PI / 3;
      const px = x + .021 * Math.cos(aci);
      const py = -.005 + .024 * Math.sin(aci);
      if (i === 0) delik.moveTo(px, py);
      else delik.lineTo(px, py);
    }
    delik.closePath();
    sekil.holes.push(delik);
  }
  return new THREE.ExtrudeGeometry(sekil, {
    depth: .009, bevelThickness: .002, bevelSize: .0018, bevelSegments: 2,
  });
}

// Göz ve çevresindeki saydam hale aynı yüzeyde birlikte kırpılır.
function muhendisGozDokusu() {
  return geo('muhendis:goz-dokusu', () => {
    const tuval = document.createElement('canvas');
    tuval.width = tuval.height = 128;
    const c = tuval.getContext('2d');
    const hale = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    hale.addColorStop(0, '#fff79a');
    hale.addColorStop(.40, '#ffe63c');
    hale.addColorStop(.45, '#ffdc25');
    hale.addColorStop(.48, 'rgba(255,188,27,.34)');
    hale.addColorStop(.64, 'rgba(255,165,21,.14)');
    hale.addColorStop(1, 'rgba(255,158,16,0)');
    c.fillStyle = hale;
    c.fillRect(0, 0, 128, 128);
    const doku = new THREE.CanvasTexture(tuval);
    doku.colorSpace = THREE.SRGBColorSpace;
    return doku;
  });
}

// Sabit tohumlu, kenarda kümelenen boya çentikleri. Her leke yüzeyin kendi
// koordinatında kesilir; ince düzlem, kavisli kasktan dışarı taşmaz.
function muhendisAsinma(kumeler) {
  let tohum = 1711;
  const rastgele = () => {
    tohum = (Math.imul(tohum, 1664525) + 1013904223) >>> 0;
    return tohum / 4294967296;
  };
  const konum = [];
  const renkler = [];
  const tonlar = ['#365385', '#486a9a', '#69899b', '#85415c'].map(ton => new THREE.Color(ton));
  for (const [adet, u, v, gen, yuk, boy, izdusus] of kumeler) {
    for (let i = 0; i < adet; i++) {
      const x = u + (rastgele() + rastgele() - 1) * gen;
      const y = v + (rastgele() + rastgele() - 1) * yuk;
      const r = boy * (.22 + rastgele() ** 2);
      const renk = tonlar[Math.floor(rastgele() * tonlar.length)];
      for (const [dx, dy] of [[-1, -.25], [.65, -.52], [1, .18], [-1, -.25], [1, .18], [-.3, .75]]) {
        konum.push(...izdusus(x + dx * r, y + dy * r));
        renkler.push(renk.r, renk.g, renk.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(konum, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(renkler, 3));
  g.computeVertexNormals();
  return g;
}

function muhendisGeometrileri() {
  return geo('muhendis:geometri', () => {
    const g = {};
    const kutu = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r);
    const mercan = '#e75469';
    const nar = '#aa233e';
    const eklem = '#334e73';
    const maviMetal = '#66879a';
    const parca = (geometri, renk, x, y, z, ...donus) => [yerlestir(geometri, x, y, z, ...donus), renk];
    const disk = (r, h) => new THREE.CylinderGeometry(r, r, h, 32);
    const tulum = [
      parca(kutu(.636, .482, .446, .07), mercan, 0, .2665, .004),
      parca(kutu(.59, .113, .412, .047), '#b52d48', 0, .086, .003),
      parca(kutu(.33, .286, .103, .034), '#984055', 0, .263, -.208),
      parca(kutu(.275, .20, .036, .023), eklem, 0, .262, -.26),
    ];
    tulum.push(parca(muhendisRozeti(), '#c7cdd2', 0, .255, .228));
    for (const yon of [-1, 1]) {
      tulum.push(parca(disk(.061, .045), nar, yon * .318, .277, -.075, 0, 0, Math.PI / 2));
      tulum.push(parca(disk(.046, .027), eklem, yon * .343, .277, -.075, 0, 0, Math.PI / 2));
      tulum.push(parca(kure(.010, 8, 6), maviMetal, yon * .228, .094, .214));
    }
    g.tulum = renkliBirlestir(tulum);
    g.kask = torna(MUHENDIS_KESIT, 64).scale(1, 1, .83);
    g.fitil = muhendisPencere(.042, .461, 1.035, .0045);
    g.cam = muhendisPencere(.052, .448, 1.013, .009);
    muhendisCamRengi(g.cam);
    const donanim = [
      parca(torna([[.37, -.035], [.418, -.035], [.435, -.025], [.435, .035], [.427, .048], [.38, .05]], 64),
        '#cd3c50', 0, .018, 0, 0, 0, 0, 1, 1, .84),
      parca(kutu(.091, .080, .033, .013), '#ac3547', .012, .016, .365),
      parca(kutu(.062, .060, .014, .008), '#242431', .012, .016, .386),
      parca(kutu(.010, .051, .008, .003), '#435568', .031, .016, .395),
    ];
    for (const aci of [-.48, -.40]) {
      donanim.push(parca(kutu(.010, .033, .008, .003), '#842d42',
        .435 * Math.sin(aci), .019, .366 * Math.cos(aci), 0, aci));
    }
    const portAci = .61;
    const portX = .436 * Math.sin(portAci);
    const portZ = .367 * Math.cos(portAci);
    donanim.push(parca(disk(.025, .009), '#597690', portX, .017, portZ, Math.PI / 2, portAci));
    donanim.push(parca(disk(.016, .009), '#392e43', portX + .004, .017, portZ + .004, Math.PI / 2, portAci));
    // Yan diskin arkasındaki iki kısa mavi ray kubbenin eğimini izler.
    for (const aci of [1.95, 2.08]) {
      const yol = [.08, .18, .28, .36, .423].map(y => new THREE.Vector3(...muhendisYuzeyi(aci, y, .003)));
      donanim.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(yol), 14, .010, 8, false), '#41719a']);
    }
    const kulaklar = [];
    const gozler = [];
    for (const yon of [-1, 1]) {
      kulaklar.push(muhendisKulagi(yon * .158, mercan));
      donanim.push(parca(disk(.104, .074), yon > 0 ? '#197ba7' : '#364c82', yon * .385, .215, -.002, 0, 0, Math.PI / 2));
      donanim.push(parca(disk(.090, .02), yon > 0 ? '#228fb6' : '#48639a', yon * .43, .215, -.002, 0, 0, Math.PI / 2));
      const goz = new THREE.PlaneGeometry(2, 2, 10, 10);
      const konum = goz.attributes.position;
      for (let i = 0; i < konum.count; i++) {
        const aci = yon * .348 + konum.getX(i) * .205;
        const y = .224 + konum.getY(i) * .095;
        // Üst yarının payı, göz kapanırken haleyi kubbenin önünde tutar.
        const [x, , z] = muhendisYuzeyi(aci, Math.min(y, .224), .014);
        konum.setXYZ(i, x, y, z);
      }
      gozler.push(goz);
    }
    for (let i = 0; i < 6; i++) {
      const aci = i * Math.PI / 3;
      donanim.push(parca(new THREE.CylinderGeometry(.0045, .005, .003, 6),
        '#7193ac', .441, .215 + .076 * Math.cos(aci), -.002 + .076 * Math.sin(aci), 0, 0, Math.PI / 2));
    }
    g.donanim = renkliBirlestir(donanim);
    g.kulak = mergeGeometries(kulaklar);
    g.goz = mergeGeometries(gozler);
    g.lamba = yerlestir(disk(.058, .008), .443, .215, -.002, 0, 0, Math.PI / 2);
    const kulakOn = (x, y) => [x, y, .0154];
    const kulakKenar = (yay, r) => {
      const aci = 1.30 - yay / .073;
      return [.158 + r * Math.cos(aci), .714 + r * Math.sin(aci), .0168];
    };
    g.kulakIzi = muhendisAsinma([
      [37, .188, .700, .022, .050, .0062, kulakOn],
      [17, .145, .745, .020, .013, .0048, kulakOn],
      [15, .127, .608, .021, .034, .0036, kulakOn],
      [15, -.14, .736, .022, .021, .0042, kulakOn],
      [12, -.203, .619, .010, .044, .0037, kulakOn],
      [24, 0, .073, .075, .0015, .0025, kulakKenar],
    ]);
    const kaskYan = (x, y) => muhendisYuzeyi(1.04 + x / .34, y, .0018);
    const yakaOn = (x, y) => [.436 * Math.sin(x / .436), y, .3665 * Math.cos(x / .436)];
    g.kaskIzi = muhendisAsinma([
      [52, .041, .383, .039, .024, .007, kaskYan],
      [40, .32, .042, .13, .008, .0045, (x, y) => yakaOn(x, .042 + (y - .042) * .42)],
      [23, -.24, -.003, .09, .008, .004, yakaOn],
    ]);
    g.govdeIzi = muhendisAsinma([
      [26, -.196, .12, .049, .021, .006, (x, y) => [x, y, .2278]],
    ]);
    const profil = [[.022, -.63], [.029, -.54], [.035, -.36], [.035, .22], [.032, .38], [.026, .48], [.022, .63]];
    g.bogum = torna(profil, 16);
    const boya = [];
    const konum = g.bogum.attributes.position;
    for (let i = 0; i < konum.count; i++) {
      const oyuk = Math.abs(konum.getY(i)) > .40;
      const renk = new THREE.Color(oyuk ? '#25384e' : '#627f9e');
      boya.push(renk.r, renk.g, renk.b);
    }
    g.bogum.setAttribute('color', new THREE.Float32BufferAttribute(boya, 3));
    g.el = [-1, 1].map(yon => renkliBirlestir([
      parca(kutu(.112, .111, .072, .027), mercan, 0, -.003, 0),
      parca(disk(.049, .026), nar, 0, -.053, 0),
      parca(kutu(.039, .071, .047, .017), eklem, -.026, .052, .0045, .19),
      parca(kutu(.039, .065, .047, .018), maviMetal, .023, .05, .004, .20),
      parca(kutu(.039, .069, .045, .017), '#426680', -yon * .050, .015, -.016, -.3, 0, -yon * .38),
    ]));
    g.parmak = yerlestir(kapsul(.015, .057, 12), .024, .07, -.005);
    g.bacak = renkliBirlestir([
      parca(disk(.050, .115), eklem, 0, 0, 0),
      parca(disk(.053, .018), '#527494', 0, .028, 0),
      parca(disk(.052, .017), '#263956', 0, -.036, 0),
    ]);
    g.uyluk = kutu(.119, .098, .248, .043);
    g.bot = renkliBirlestir([
      parca(kutu(.164, .085, .194, .031), '#e33556', 0, -.027, .024),
      parca(kutu(.156, .023, .184, .011), '#a62347', 0, -.063, .024),
    ]);
    const kristal = new THREE.OctahedronGeometry(1);
    const yuzRenkleri = ['#5244ff', '#2036ee', '#3731dd', '#224eff', '#1d25c5', '#2520ac', '#2836e1', '#1535be'];
    const renkDizisi = [];
    yuzRenkleri.forEach(ton => {
      const renk = new THREE.Color(ton);
      for (let i = 0; i < 3; i++) renkDizisi.push(renk.r, renk.g, renk.b);
    });
    kristal.setAttribute('color', new THREE.Float32BufferAttribute(renkDizisi, 3));
    g.kristal = kristal.scale(.117, .181, .117);
    return g;
  });
}

// Eller avuç merkezinden hedeflenir. Bileğin eğimi (+X etrafında) ve kısa
// bacakların oturuşu bu gövdeye özgüdür; karakterlerin ortak jest adları korunur.
// Kask ve yaka klavyeye ile arkalığa değmesin diye baş, oturuştan bağımsız yukarı ve öne alınır.
const MUHENDIS_BAS_YUKSEK = .05;
const MUHENDIS_BAS_ONDE = .03;
const MUHENDIS_YAZ = {
  grx: .035, brx: .06, eL: [-.122, .387, .412], eR: [.122, .387, .412],
  eLd: 1.84, eRd: 1.84, temas: 1,
};
const MUHENDIS_SAKIN = {
  grx: .015, brx: -.025, eL: [-.51, .44, .176], eR: [.37, .134, .12], eLd: 1.15, eRd: 1.95,
};
const MUHENDIS_JEST = {
  sakin: {},
  selam: { brz: -.035, eR: [.488, .79, .152], eRd: .12 },
  telsiz: { bry: -.16, brz: .08, eL: [-.475, .685, .125], eLd: -.23, eR: [.31, .32, .12] },
  'omuz-silk': { brx: -.09, brz: .11, eL: [-.53, .57, .16], eR: [.53, .57, .16], eLd: .93, eRd: .93 },
  tasi: { grx: .06, brx: .16, eL: [-.245, .446, .397], eR: [.245, .446, .397], eLd: .97, eRd: .97 },
  'el-salla': { brz: -.07, eR: [.565, .78, .122], eRd: .06 },
  'yan-bak': { ...MUHENDIS_YAZ, bry: -.49, brz: -.055 },
  'hizli-yaz': { ...MUHENDIS_YAZ, grx: .066, brx: .11 },
  isaret: { grx: .045, bry: .13, eR: [.205, .49, .473], eRd: 1.42 },
  'ufka-bak': { brx: -.11, bry: .19, eR: [.24, .877, .322], eRd: .86 },
  liste: { brx: .14, bry: -.18, eL: [-.22, .47, .319], eR: [.018, .51, .388], eLd: 1.09, eRd: 1.82 },
  yaslan: { grx: -.079, bpz: .056, brx: -.078, eL: [-.45, .18, .085], eR: [.45, .18, .085] },
  'kafa-kasi': { brz: -.095, brx: .08, eR: [.405, .91, .125], eRd: -.32 },
  dur: { grx: -.018, eL: [-.265, .62, .382], eR: [.265, .62, .382], eLd: .04, eRd: .04 },
};
const MUHENDIS_POZ = {
  uyuyor: derle({ ...MUHENDIS_SAKIN, grx: .042, brx: .15, brz: .135,
    eL: [-.445, .278, .108], eR: [.33, .139, .10] }),
  dusunuyor: derle({ ...MUHENDIS_SAKIN, bry: -.16, brz: .057, eR: [.34, .204, .113] }),
  calisiyor: derle(MUHENDIS_YAZ),
  yardimci: derle({ ...MUHENDIS_SAKIN, brx: .17, eL: [-.226, .354, .237], eR: [.015, .38, .285] }),
  kutlama: derle({ ...MUHENDIS_SAKIN, grx: -.036, brx: -.095, bpz: .027,
    eL: [-.523, .68, .14], eR: [.502, .77, .15], eLd: .98, eRd: .11 }),
  jest: Object.fromEntries(Object.entries(MUHENDIS_JEST).map(([ad, fark]) => [ad, derle({ ...MUHENDIS_SAKIN, ...fark })])),
};

// Bir hortum tek çizim çağrısıdır. İç içe geçen metal boğumlar sırt yanındaki
// soketten çıkar ve bileğe teğet girer. Her örnek aynı torna geometrisini kullanır.
function muhendisHortumu(ebeveyn, geometri, malz, yon) {
  const adet = 22;
  const orgu = new THREE.InstancedMesh(geometri, malz, adet);
  orgu.name = yon < 0 ? 'hortumL' : 'hortumR';
  orgu.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  orgu.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .5, .14), 1.1);
  orgu.castShadow = true;
  orgu.receiveShadow = true;
  ebeveyn.add(orgu);
  const yay = new THREE.CubicBezierCurve3();
  const once = new THREE.Vector3();
  const sonra = new THREE.Vector3();
  const yonelim = new THREE.Vector3();
  const parca = new THREE.Object3D();
  return (govde, avuc) => {
    yay.v0.set(yon * .351, .277, -.075).applyMatrix4(govde.matrix);
    yay.v1.copy(yay.v0);
    yay.v1.x += yon * .223;
    yay.v1.z += .027;
    yay.v3.set(0, -.060, 0).applyQuaternion(avuc.quaternion).add(avuc.position);
    yay.v2.set(0, -.183, -.032).applyQuaternion(avuc.quaternion).add(avuc.position);
    yay.v2.x += yon * .075;
    once.copy(yay.v0);
    for (let i = 0; i < adet; i++) {
      yay.getPoint((i + 1) / adet, sonra);
      yonelim.subVectors(sonra, once);
      parca.position.copy(once).lerp(sonra, .5);
      parca.scale.y = yonelim.length();
      parca.quaternion.setFromUnitVectors(YUKARI, yonelim.normalize());
      parca.updateMatrix();
      orgu.setMatrixAt(i, parca.matrix);
      once.copy(sonra);
    }
    orgu.instanceMatrix.needsUpdate = true;
  };
}

function muhendisKur(kucuk) {
  const g = muhendisGeometrileri();
  const M = (ad, yap) => malzeme('muhendis:' + ad, yap, kucuk);
  const boya = M('boya', () => kaplama('#ffffff', { vertexColors: true, roughness: .46, metalness: .19 }));
  const mine = M('mine', () => kaplama('#eb566b', { roughness: .43, metalness: .13 }));
  const fitil = M('fitil', () => kaplama('#366d97', { roughness: .47 }));
  const isik = (ad, renk, koseli = false) => M(ad, () => new THREE.MeshBasicMaterial({
    color: renk, vertexColors: koseli, toneMapped: true,
  }));
  const group = new THREE.Group();
  group.name = 'karakter-muhendis';
  const grup = ebeveyn => {
    const grup = new THREE.Group();
    ebeveyn.add(grup);
    return grup;
  };
  const kok = grup(group);
  const govde = grup(kok);
  const bas = grup(govde);
  const anaParcalar = [];
  const ekle = (ebeveyn, ad, geo, mat, ana = false) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = ad;
    mesh.castShadow = !mat.isMeshBasicMaterial;
    mesh.receiveShadow = mesh.castShadow;
    ebeveyn.add(mesh);
    if (ana) anaParcalar.push(mesh);
    return mesh;
  };
  ekle(govde, 'tulum', g.tulum, boya, true);
  ekle(govde, 'tulum-izi', g.govdeIzi, boya);
  ekle(bas, 'kask', g.kask, mine, true);
  ekle(bas, 'vizor-fitili', g.fitil, fitil);
  ekle(bas, 'vizor', g.cam, isik('cam', '#ffffff', true));
  ekle(bas, 'yaka-ve-diskler', g.donanim, boya);
  ekle(bas, 'kulak', g.kulak, boya, true);
  ekle(bas, 'kulak-izi', g.kulakIzi, boya);
  ekle(bas, 'kask-izi', g.kaskIzi, boya);
  ekle(bas, 'cyan-disk', g.lamba, isik('cyan', new THREE.Color('#08edff').multiplyScalar(1.45)));
  const goz = ekle(bas, 'goz', g.goz, M('sari', () => new THREE.MeshBasicMaterial({
    map: muhendisGozDokusu(), transparent: true, depthWrite: false, toneMapped: true,
  })));
  goz.renderOrder = 1;
  const kristal = ekle(kok, 'kristal', g.kristal, isik('kristal', '#ffffff', true), true);
  const kollar = [-1, 1].map((yon, i) => {
    const avuc = grup(kok);
    const el = ekle(avuc, i ? 'elR' : 'elL', g.el[i], boya, true);
    const temas = grup(avuc);
    temas.position.set(-.026, .0758, .0298);
    const parmak = i ? ekle(el, 'isaret-parmagi', g.parmak, fitil) : null;
    const hortum = muhendisHortumu(kok, g.bogum, boya, yon);
    return { avuc, temas, parmak, hortum };
  });
  for (const yon of [-1, 1]) {
    const x = yon * .164;
    const uyluk = ekle(kok, 'uyluk', g.uyluk, mine);
    uyluk.position.set(x, kucuk ? -.009 : .060, kucuk ? .056 : .238);
    uyluk.rotation.x = kucuk ? 1.48 : .04;
    const bacak = ekle(kok, 'bacak', g.bacak, boya);
    bacak.position.set(x, kucuk ? -.159 : -.016, kucuk ? .066 : .364);
    const bot = ekle(kok, 'bot', g.bot, boya);
    bot.position.set(x, bacak.position.y - .068, bacak.position.z + .003);
  }
  const dugum = { kok, govde, bas, elL: kollar[0].avuc, elR: kollar[1].avuc,
    temasL: kollar[0].temas, temasR: kollar[1].temas };
  const kayma = new THREE.Vector3();
  const basUstu = new THREE.Vector3();
  const matris = new THREE.Matrix4();
  const anlik = MUHENDIS_POZ.uyuyor.slice();
  const son = anlik.slice();
  let durum = 'uyuyor';
  let disDurum = durum;
  let poz = null;
  let zaman = 0;
  let uyanma = -2;
  let kutlama = -2;
  let hemen = false;
  let park = 0;
  let uyku = 1;
  let kontur = null;
  function setDurum(ad) {
    if (ad === 'uyku' || ad === 'bekliyor') ad = 'uyuyor';
    if (ad === disDurum) return;
    if (durum === 'uyuyor' && ad !== 'uyuyor') uyanma = zaman;
    disDurum = ad;
    durum = ad;
    if (ad === 'bitti') kutlama = zaman;
  }
  function setPoz(spec, { aninda = false } = {}) {
    poz = spec || null;
    hemen = aninda;
    if (poz && durum === 'uyuyor') uyanma = aninda ? -2 : zaman;
    if (aninda) uyanma = -2;
    kollar[1].parmak.visible = poz?.ad === 'isaret';
  }
  function setKontur(renk) {
    if (!kontur && renk) {
      kontur = konturMalzemesi(renk);
      for (const parca of anaParcalar) {
        const dis = new THREE.Mesh(parca.geometry, kontur);
        dis.userData.kontur = true;
        parca.add(dis);
      }
    }
    if (kontur) {
      kontur.visible = !!renk;
      if (renk) kontur.color.set(renk);
    }
  }
  function update(dt) {
    zaman += dt;
    const sure = zaman - kutlama;
    if (durum === 'bitti' && sure > 1.7 && !poz) durum = 'uyuyor';
    const u = (zaman - uyanma) / 1.1;
    const uyaniyor = u >= 0 && u < 1;
    const etkin = uyaniyor && durum === 'uyuyor' ? null : poz;
    const yaziyor = etkin ? (etkin.yaz || etkin.ad === 'calis' || etkin.ad === 'hizli-yaz' || etkin.ad === 'yan-bak') : durum === 'calisiyor';
    const tebrik = !poz && durum === 'bitti';
    const sakin = !etkin && durum === 'uyuyor' && !uyaniyor;
    const temel = kucuk && yaziyor ? MUHENDIS_POZ.yardimci : MUHENDIS_POZ.calisiyor;
    let hedef = MUHENDIS_POZ.dusunuyor;
    if (sakin) hedef = MUHENDIS_POZ.uyuyor;
    else if (etkin && etkin.ad !== 'calis') hedef = MUHENDIS_POZ.jest[jestAdi(etkin.ad)] || hedef;
    else if (yaziyor || uyaniyor) hedef = temel;
    const k = hemen ? 1 : 1 - Math.exp(-dt * 6);
    park += ((durum === 'calisiyor' || yaziyor ? 1 : 0) - park) * k;
    uyku += ((sakin ? 1 : 0) - uyku) * k;
    const gerin = tebrik ? Math.sin(Math.PI * Math.min(sure / 1.65, 1))
      : uyaniyor ? .48 * Math.sin(Math.PI * u) : 0;
    for (let j = 0; j < anlik.length; j++) {
      const elYaz = yaziyor && j >= I.eLx && j <= I.eRd;
      anlik[j] += ((elYaz ? temel[j] : hedef[j]) - anlik[j]) * k;
      son[j] = THREE.MathUtils.lerp(anlik[j], MUHENDIS_POZ.kutlama[j], gerin);
    }
    hemen = false;
    const salinim = Math.sin(zaman * 1.7) * HAREKET;
    kayma.y = gerin * .025 + (kucuk ? salinim * .013 : 0);
    kok.position.y = kayma.y + (kucuk ? .313 : 0);
    govde.position.z = .042;
    govde.rotation.x = son[I.grx] + salinim * .01;
    bas.position.set(0, .438 + MUHENDIS_BAS_YUKSEK, .052 + son[I.bpz] + MUHENDIS_BAS_ONDE);
    bas.rotation.set(son[I.brx] + salinim * .012 + (etkin?.konus ? Math.sin(9 * zaman) * .024 * HAREKET : 0),
      son[I.bry], son[I.brz]);
    kok.updateMatrix();
    govde.updateMatrix();
    bas.updateMatrix();
    // Gözler aynı yerde kapanır; camın üzerinde kaymazlar.
    goz.scale.y = 1 - uyku * .84;
    goz.position.y = .224 * (1 - goz.scale.y);
    for (let i = 0; i < 2; i++) {
      const o = i ? I.eRx : I.eLx;
      const kol = kollar[i];
      const avuc = kol.avuc;
      avuc.position.fromArray(son, o);
      avuc.rotation.set(son[i ? I.eRd : I.eLd], 0, 0);
      if (yaziyor) {
        const hiz = etkin?.yazHiz || (etkin?.ad === 'hizli-yaz' ? 17 : 11);
        avuc.position.y += Math.max(0, Math.sin(zaman * hiz + i * Math.PI)) * .010;
        avuc.position.x += Math.sin(zaman * hiz * .29 + i) * .010;
      }
      if (i && etkin?.ad === 'el-salla') avuc.rotation.z = Math.sin(7 * zaman) * .35 * HAREKET;
      if (i && etkin?.ad === 'kafa-kasi') avuc.position.z += Math.sin(7 * zaman) * .017 * HAREKET;
      // Parmağın tabla dudağı üzerinden geçtiği ara karede bileği kaldır.
      const dudagaYakinlik = THREE.MathUtils.smoothstep(avuc.position.z, .128, .181);
      avuc.position.y = Math.max(avuc.position.y, .385 * dudagaYakinlik);
      kol.hortum(govde, avuc);
    }
    const el = kollar[0].avuc;
    kristal.position.set(el.position.x - .008, el.position.y + .224, el.position.z + .027);
    kristal.position.x += (-.54 - kristal.position.x) * park;
    kristal.position.y += (.68 + salinim * .012 - kristal.position.y) * park;
    kristal.position.z += (.19 - kristal.position.z) * park;
    kristal.rotation.y = .30 + salinim * .10;
    matris.multiplyMatrices(kok.matrix, govde.matrix).multiply(bas.matrix);
    basUstu.set(0, .798, -.028).applyMatrix4(matris);
    basUstu.y += .246 * Math.abs(matris.elements[1]) + .05 * Math.abs(matris.elements[9]) + .014;
  }
  kollar[1].parmak.visible = false;
  update(0);
  return { group, tur: 'muhendis', kucuk, dugum, dinlenme: 'kestir', kayma, basUstu,
    setDurum, setPoz, setKontur, update, get durum() { return durum; } };
}

/* ---------- Arayüz Tasarımcısı: cam kapsül baş, şişme ceket, ince mavi uzuvlar ---------- */
// Referanstaki gibi: yarı saydam turkuaz-yeşil kapsül baş (tepe parlaması, iki nokta göz), pembe yaka ve
// yeşil düğme, omuzda pembe yuvarlak düğme, krem şişme ceket (pembe patlet, etek, manşet, göğüs düğmesi),
// mavi eldivenler ve ince mavi bacaklar. Kök oturağın üstüdür, +z öndür; baş yakanın ortasındaki pivottan döner.
const AY_KAFA_R = .247;
const AY_KAFA_UST = .79;
const AY_KAFA_ALT = -.045;
const AY_KUBBE = .2;
const AY_PIVOT_Y = .475;
const AY_PIVOT_Z = .04;
const AY_GOZ_Y = .215;
const AY_CEKET_Z = .035;
const AY_CEKET_US = 3;
// Ceket halkaları [yarı genişlik, yarı derinlik, y]; ardışık kabarık bantlar yastık dilimlerini verir.
// Üstü yakanın altında biter: cam başın hacmine hiçbir opak parça girmez.
const AY_CEKET = [
  [.13, .11, .012], [.196, .174, .02], [.222, .195, .04], [.231, .203, .07], [.235, .207, .105],
  [.225, .198, .145], [.236, .208, .19], [.226, .195, .235], [.236, .203, .28], [.227, .196, .325],
  [.232, .204, .36], [.222, .195, .39], [.2, .177, .41], [.16, .14, .424],
];
// İç duvarın dikey renkleri (baş-yerel y): yakada koyu, ortada parlak yeşil, tepede mavimsi.
const AY_IC_RENK = [[-.05, '#0e4d55'], [.06, '#13706f'], [.18, '#1ca184'], [.33, '#2ccf8d'], [.5, '#20ad97'], [.8, '#1381a3']];
const AY_OMUZ = [new THREE.Vector3(-.232, .338, .04), new THREE.Vector3(.232, .338, .04)];
const AY_KALCA = [new THREE.Vector3(-.085, .07, .03), new THREE.Vector3(.085, .07, .03)];
const AY_KOL = [.17, .18];
const AY_BACAK = { b: [.32, .2], k: [.2, .21] };
// Yazarken eldiven -35° eğik iner; manşet halkası tuşların üstünde kalır.
const AY_YAZI_YONU = new THREE.Vector3(0, Math.sin(-.61), Math.cos(-.61));
const AY_KUCUK_Y = .385;

// Süper elips kesitli kapalı gövde. Halkalar aşağıdan yukarıya; alt ve üst kutup tek noktadır.
function yastikGovde(profil, us, altY, ustY, cevre = 40) {
  const konum = [0, altY, 0];
  const indis = [];
  for (const [a, b, y] of profil) {
    for (let i = 0; i < cevre; i++) {
      const aci = i / cevre * Math.PI * 2;
      const s = Math.sin(aci);
      const c = Math.cos(aci);
      konum.push(a * Math.sign(s) * Math.abs(s) ** (2 / us), y, b * Math.sign(c) * Math.abs(c) ** (2 / us));
    }
  }
  konum.push(0, ustY, 0);
  const tepe = konum.length / 3 - 1;
  const son = profil.length - 1;
  const v = (j, i) => 1 + j * cevre + (i % cevre);
  for (let i = 0; i < cevre; i++) {
    indis.push(0, v(0, i + 1), v(0, i));
    for (let j = 0; j < son; j++) {
      indis.push(v(j, i), v(j, i + 1), v(j + 1, i + 1));
      indis.push(v(j, i), v(j + 1, i + 1), v(j + 1, i));
    }
    indis.push(v(son, i), v(son, i + 1), tepe);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indis);
  g.setAttribute('position', new THREE.Float32BufferAttribute(konum, 3));
  g.computeVertexNormals();
  return g;
}

// Ceketin y yüksekliğindeki kesiti [yarı genişlik, yarı derinlik] (halkalar arası doğrusal).
function ayCeketKesit(y) {
  let i = 1;
  while (i < AY_CEKET.length - 1 && AY_CEKET[i][2] < y) i++;
  const [a0, b0, y0] = AY_CEKET[i - 1];
  const [a1, b1, y1] = AY_CEKET[i];
  const t = THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1);
  return [THREE.MathUtils.lerp(a0, a1, t), THREE.MathUtils.lerp(b0, b1, t)];
}

// Ceketin ön yüzünün (x, y) noktasındaki z'si; pay kadar dışarıda.
function ayCeketOn(x, y, pay) {
  const [a, b] = ayCeketKesit(y);
  const oran = Math.min(1, Math.abs(x) / (a + pay));
  return AY_CEKET_Z + (b + pay) * (1 - oran ** AY_CEKET_US) ** (1 / AY_CEKET_US);
}

// Kapsül kesiti: yakanın içinde kalan yuvarlak alt, düz yanlar, hafif basık süper elips tepe.
function ayKafaProfili() {
  const yanAlt = AY_KAFA_ALT + .03;
  const yanUst = AY_KAFA_UST - AY_KUBBE;
  const profil = [[0, AY_KAFA_ALT], [.2, AY_KAFA_ALT], [.236, AY_KAFA_ALT + .008], [AY_KAFA_R, yanAlt]];
  for (let k = 1; k <= 8; k++) profil.push([AY_KAFA_R, yanAlt + (yanUst - yanAlt) * k / 8]);
  for (let k = 1; k <= 16; k++) {
    const aci = k / 16 * Math.PI / 2;
    profil.push([AY_KAFA_R * Math.cos(aci) ** (2 / 2.3), yanUst + AY_KUBBE * Math.sin(aci) ** (2 / 2.3)]);
  }
  return profil;
}

function arayuzcuGeometrileri(kucuk) {
  return geo('arayuzcu:' + (kucuk ? 'kucuk' : 'buyuk'), () => {
    const g = {};
    const parca = (geometri, renk, x, y, z, ...donus) => [yerlestir(geometri, x, y, z, ...donus), renk];
    const krem = '#ffe2a6';
    const pembe = '#f6787f';
    const acikPembe = '#fa959a';
    g.ceket = renkliBirlestir([[yastikGovde(AY_CEKET, AY_CEKET_US, .004, .428).translate(0, 0, AY_CEKET_Z), krem]]);

    // Pembe süsler tek çizim çağrısı: yaka, yeşil düğme, patlet, etek, göğüs ve omuz düğmesi.
    // Yakanın iç yüzü camdan ~.009 açıkta: baş eğilince cama girmez.
    const yaka = torna([[.258, .438], [.268, .43], [.279, .437], [.285, .456], [.286, .478], [.284, .5],
      [.277, .518], [.266, .526], [.257, .52], [.255, .478], [.258, .438]], 56);
    // Yakanın içini kapatan koyu turkuaz taban: camın dibi kapalı jöle gibi okunur, altındaki
    // ceket ve kol omuzları camdan görünmez.
    const taban = new THREE.CircleGeometry(.256, 56).rotateX(-Math.PI / 2);
    const susler = [
      parca(yaka, pembe, 0, 0, AY_PIVOT_Z),
      parca(kure(1, 18, 12), '#93c873', 0, .479, AY_PIVOT_Z + .286, 0, 0, 0, .025, .025, .014),
      parca(taban, '#13695f', 0, .515, AY_PIVOT_Z),
    ];
    const patlet = [];
    for (let k = 0; k <= 12; k++) {
      const y = .428 - k * (.428 - .05) / 12;
      patlet.push(new THREE.Vector3(-.066, y, ayCeketOn(-.066, y, .002)));
    }
    susler.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(patlet), 48, .015, 8, false), pembe]);
    const etek = [];
    const [etekA, etekB] = ayCeketKesit(.05);
    for (let i = 0; i < 64; i++) {
      const aci = i / 64 * Math.PI * 2;
      const s = Math.sin(aci);
      const c = Math.cos(aci);
      const x = (etekA + .008) * Math.sign(s) * Math.abs(s) ** (2 / AY_CEKET_US);
      const z = AY_CEKET_Z + (etekB + .008) * Math.sign(c) * Math.abs(c) ** (2 / AY_CEKET_US);
      etek.push(new THREE.Vector3(x, .05, z));
    }
    susler.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(etek, true), 128, .019, 8, true), pembe]);
    // Göğüs düğmesi tabla dudağının üstünde kalır (öne eğilen jestlerde de).
    const gogusZ = ayCeketOn(.1, .34, 0);
    susler.push(parca(kure(1, 20, 14), '#f06a74', .1, .34, gogusZ + .004, 0, 0, 0, .043, .043, .02));
    susler.push(parca(new THREE.TorusGeometry(.043, .008, 8, 28), acikPembe, .1, .34, gogusZ + .004));
    const omuzAci = -.3;
    const omuz = new THREE.Vector3(-.35, .44, .11);
    susler.push(parca(new THREE.TorusGeometry(.05, .018, 10, 28), acikPembe, omuz.x, omuz.y, omuz.z, 0, omuzAci, 0));
    susler.push(parca(kure(1, 20, 14), '#f2707a', omuz.x, omuz.y, omuz.z + .004, 0, omuzAci, 0, .054, .054, .022));
    // Yakanın sol yanından düğme halkasının üstüne ince pembe tel.
    const sapBas = new THREE.Vector3(-.276, .49, .113);
    const sapYon = new THREE.Vector3(-.324, .494, .122).sub(sapBas);
    const sapBoy = sapYon.length();
    const sap = new THREE.CylinderGeometry(.0065, .0065, sapBoy, 8).translate(0, sapBoy / 2, 0);
    sap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(YUKARI, sapYon.normalize()));
    susler.push([sap.translate(sapBas.x, sapBas.y, sapBas.z), pembe]);
    g.susler = renkliBirlestir(susler);

    // Kapsül baş; renk özniteliğini yalnız arkadaki iç duvar kullanır.
    g.kafa = torna(ayKafaProfili(), 56);
    const konum = g.kafa.attributes.position;
    const renkler = new Float32Array(konum.count * 3);
    const duraklar = AY_IC_RENK.map(([y, ton]) => [y, new THREE.Color(ton)]);
    const renk = new THREE.Color();
    for (let i = 0; i < konum.count; i++) {
      const y = konum.getY(i);
      let k = 1;
      while (k < duraklar.length - 1 && duraklar[k][0] < y) k++;
      const [y0, r0] = duraklar[k - 1];
      const [y1, r1] = duraklar[k];
      renk.copy(r0).lerp(r1, THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1));
      renkler[i * 3] = renk.r;
      renkler[i * 3 + 1] = renk.g;
      renkler[i * 3 + 2] = renk.b;
    }
    g.kafa.setAttribute('color', new THREE.BufferAttribute(renkler, 3));

    // Nokta gözler camın yüzeyine gömülü; küçük beyaz ışık beneği sol üstte.
    const gozler = [];
    for (const yon of [-1, 1]) {
      const aci = yon * Math.asin(.125 / AY_KAFA_R);
      const x = .243 * Math.sin(aci);
      const z = .243 * Math.cos(aci);
      gozler.push(parca(kure(1, 20, 14), '#192745', x, 0, z, 0, aci, 0, .037, .041, .014));
      const benek = kure(1, 10, 8).scale(.0085, .0085, .004).translate(-.011, .014, .0118);
      gozler.push([benek.rotateY(aci).translate(x, 0, z), '#ffffff']);
    }
    g.gozler = renkliBirlestir(gozler);

    // Kabarık kollar: iki yastık dilimi; dirsekte birbirine geçer. Alt kolun ucunda pembe manşet.
    g.ustKol = renkliBirlestir([[torna([[0, -.06], [.047, -.056], [.071, -.042], [.087, -.018], [.096, .012],
      [.103, .046], [.1, .076], [.093, .098], [.1, .121], [.106, .152], [.105, .182], [.096, .207],
      [.078, .229], [.046, .244], [0, .25]], 24), krem]]);
    g.altKol = renkliBirlestir([
      [torna([[0, -.05], [.052, -.046], [.079, -.03], [.095, -.004], [.102, .03], [.1, .064], [.09, .088],
        [.092, .112], [.09, .138], [.082, .158], [.07, .172], [0, .178]], 24), krem],
      parca(new THREE.CylinderGeometry(.071, .074, .03, 28), pembe, 0, .158, 0),
      parca(halka(.071, .021, 28), pembe, 0, .171, 0),
    ]);
    // Eldiven: yerel +Y parmak yönü, +Z elin sırtı; başparmak gövdeye bakan yanda.
    g.el = [-1, 1].map(taraf => mergeGeometries([
      yerlestir(kure(1, 18, 14), 0, .072, -.002, 0, 0, 0, .043, .07, .027),
      yerlestir(kapsul(.017, .034, 10), taraf * .034, .028, -.01, -.25, 0, -taraf * .8),
      yerlestir(new THREE.CylinderGeometry(.03, .034, .05, 16), 0, -.004, 0),
    ]));
    g.parmak = yerlestir(kapsul(.013, .046, 10), 0, .128, -.006);
    // Bacaklar: oturuşta uyluk oturağın ön kenarına uzanır; küçük sürüm referanstaki gibi kısa ve düzdür.
    const [uylukBoy, baldirBoy] = kucuk ? AY_BACAK.k : AY_BACAK.b;
    g.uyluk = kapsul(.036, uylukBoy, 14);
    g.baldir = [-1, 1].map(taraf => mergeGeometries([
      torna([[0, -.032], [.025, -.028], [.033, -.01], [.033, .02], [.029, baldirBoy * .55], [.025, baldirBoy],
        [.02, baldirBoy + .016], [0, baldirBoy + .02]], 16),
      // Referanstaki gibi uzun, uçları dışa dönük yumuşak ayak.
      yerlestir(kure(1, 20, 14), -taraf * .02, baldirBoy + .016, .05, 0, -taraf * .42, 0, .044, .03, .1),
    ]));
    return g;
  });
}

// Cam kabuk: dikey renk geçişi, kenarda koyulaşıp opaklaşan fresnel, ortada yeşil iç parıltı, sol kenarda
// ince ışık şeridi ve kameraya göre sağ üstte sabit parlak leke. Tek yarı saydam yüzey; derinlik yazar.
function arayuzcuCamMalzemesi() {
  const m = new THREE.MeshStandardMaterial({
    color: '#3cc6a6',
    roughness: .12,
    metalness: 0,
    transparent: true,
    envMap: ortamDokusu(),
    envMapIntensity: .35,
  });
  const alt = (.05).toFixed(3);
  const boy = (AY_KAFA_UST - .05).toFixed(3);
  m.onBeforeCompile = (golgelendirici) => {
    const u = golgelendirici.uniforms;
    u.camAlt = { value: new THREE.Color('#178a86') };
    u.camOrta = { value: new THREE.Color('#27d98f') };
    u.camUst = { value: new THREE.Color('#1f93b0') };
    u.camKenar = { value: new THREE.Color('#16658f') };
    u.camParilti = { value: new THREE.Color('#1ee68a') };
    golgelendirici.vertexShader = 'varying float vCamY;\n' + golgelendirici.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vCamY = position.y;',
    );
    golgelendirici.fragmentShader = 'uniform vec3 camAlt;\nuniform vec3 camOrta;\nuniform vec3 camUst;\n'
      + 'uniform vec3 camKenar;\nuniform vec3 camParilti;\nvarying float vCamY;\n'
      + golgelendirici.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float camT = clamp((vCamY - ${alt}) / ${boy}, 0.0, 1.0);
      vec3 camRenk = mix(camAlt, camOrta, smoothstep(0.08, 0.42, camT));
      camRenk = mix(camRenk, camUst, smoothstep(0.5, 0.95, camT));
      vec3 camBakis = normalize(vViewPosition);
      float camF = pow(1.0 - clamp(dot(normal, camBakis), 0.0, 1.0), 2.0);
      diffuseColor.rgb = mix(camRenk, camKenar, camF * 0.65);
      diffuseColor.a *= mix(0.5, 0.96, camF);
      totalEmissiveRadiance += camParilti * (1.0 - camF) * 0.44 * (1.0 - smoothstep(0.55, 1.0, camT));
      vec3 camYansi = reflect(-camBakis, normal);
      float camLeke = smoothstep(0.935, 0.972, dot(camYansi, normalize(vec3(0.45, 0.85, 0.3))));
      totalEmissiveRadiance += vec3(camLeke * 1.8);
      diffuseColor.a = max(diffuseColor.a, camLeke * opacity);
      float camSerit = smoothstep(0.25, 0.8, camF) * smoothstep(0.5, 0.9, dot(normal, normalize(vec3(-1.0, 0.1, 0.3))));
      totalEmissiveRadiance += vec3(0.4, 0.9, 1.0) * camSerit * 1.2;`);
  };
  m.customProgramCacheKey = () => 'arayuzcu-cam';
  return m;
}

// Pozlar: el hedefleri avuç merkezidir (temas = 1 iken tuşa değen eldiven ucu), kök-yerel.
const AY_SAKIN = { brx: -.02, eL: [-.44, .03, .09], eR: [.44, .03, .09], eLd: .25, eRd: .25 };
// Uzun baş yüzünden yazarken öne eğilme sınırlı.
const AY_YAZ = { grx: .015, brx: .03, eL: [-.125, .3335, .44], eR: [.125, .3335, .44], eLd: 0, eRd: 0, temas: 1 };
const AY_YARDIMCI = { grx: .02, brx: .14, eL: [-.13, .3, .3], eR: [.05, .33, .32], eLd: 1.2, eRd: .3 };
const AY_DUSUN = { grx: .01, brx: -.05, bry: -.14, brz: .08, eR: [.3, .57, .2], eRd: 1.2 };
// Kestirirken eller oturağın üstünde, gövdenin iki yanında: tablanın altına girmez.
const AY_UYKU = { grx: -.015, brx: .11, bry: .05, brz: .13, eL: [-.29, .05, .15], eR: [.29, .05, .15], eLd: 0, eRd: 0 };
const AY_KUTLAMA = { grx: -.012, brx: -.08, eL: [-.48, .76, .08], eR: [.48, .76, .08], eLd: .3, eRd: .3 };
const AY_OTUR = { aL: [-.095, -.13, .37], aR: [.095, -.13, .37] };
// Ayakta (küçük sürüm): bacaklar düz, kollar referanstaki gibi yanlarda dik sarkar.
const AY_AYAKTA = { aL: [-.095, -.335, .03], aR: [.095, -.335, .03] };
const AY_AYAKTA_SAKIN = { eL: [-.37, -.03, .08], eR: [.37, -.03, .08], eLd: .25, eRd: .25 };
const AY_JEST = {
  sakin: {},
  selam: { brz: -.05, bry: .05, eR: [.4, .76, .22], eRd: -.4 },
  telsiz: { bry: .16, brz: -.07, eL: [-.3, .62, .28], eLd: .5 },
  'omuz-silk': { grx: -.01, brz: .1, bpy: .012, eL: [-.45, .4, .22], eR: [.45, .4, .22], eLd: 1.5, eRd: -1.5 },
  tasi: { grx: .015, brx: .1, eL: [-.2, .44, .36], eR: [.2, .44, .36], eLd: -.8, eRd: -.8 },
  'el-salla': { brz: .07, eR: [.48, .8, .16] },
  'yan-bak': { ...AY_YAZ, bry: -.5, brz: -.05 },
  'hizli-yaz': { ...AY_YAZ, brx: .07 },
  isaret: { grx: .02, bry: .1, eR: [.18, .52, .5], eRd: 0 },
  'ufka-bak': { brx: -.1, bry: .25, eR: [.3, .72, .3], eRd: .9 },
  liste: { grx: .015, brx: .12, bry: -.15, eL: [-.14, .44, .37], eLd: 1.4, eR: [.06, .47, .4] },
  yaslan: { grx: -.03, brx: -.08, brz: -.06, eL: [-.44, .1, -.02], eR: [.44, .1, -.02] },
  'kafa-kasi': { brz: -.1, brx: .05, eR: [.34, .74, .14], eRd: -.3 },
  dur: { grx: -.02, eL: [-.26, .64, .36], eR: [.26, .64, .36], eLd: .04, eRd: .04 },
};
const AY_POZ_ONBELLEK = new Map();
function arayuzcuPozlari(kucuk) {
  if (AY_POZ_ONBELLEK.has(kucuk)) return AY_POZ_ONBELLEK.get(kucuk);
  const bacak = kucuk ? AY_AYAKTA : AY_OTUR;
  const sakin = kucuk ? { ...AY_SAKIN, ...AY_AYAKTA_SAKIN } : AY_SAKIN;
  const poz = fark => derle({ ...sakin, ...fark, ...bacak });
  const set = {
    uyuyor: poz(AY_UYKU),
    dusunuyor: poz(AY_DUSUN),
    calisiyor: poz(AY_YAZ),
    yardimci: poz(AY_YARDIMCI),
    kutlama: poz(AY_KUTLAMA),
    jest: Object.fromEntries(Object.entries(AY_JEST).map(([ad, fark]) => [ad, poz(fark)])),
  };
  AY_POZ_ONBELLEK.set(kucuk, set);
  return set;
}

// Baldırın yerel +Z'si hep öne bakar: ayak, bacak hangi yöne eğilirse eğilsin ileri uzanır.
function ayakliKemik(mesh, bas, son) {
  mesh.position.copy(bas);
  _yon.subVectors(son, bas).normalize();
  _z.set(0, 0, 1).addScaledVector(_yon, -_yon.z);
  if (_z.lengthSq() < 1e-5) _z.set(0, 1, 0);
  _z.normalize();
  _x.crossVectors(_yon, _z);
  _matris.makeBasis(_x, _yon, _z);
  mesh.quaternion.setFromRotationMatrix(_matris);
}

function arayuzcuKur(kucuk) {
  const g = arayuzcuGeometrileri(kucuk);
  const P = arayuzcuPozlari(kucuk);
  const M = (ad, yap, saydam = kucuk) => malzeme('arayuzcu:' + ad, yap, saydam);
  // Şişme kumaş: gölgede de sıcak kalsın diye çok hafif krem öz ışık (yeni ışık değil).
  const kumasM = M('kumas', () => kumas('#ffffff', { vertexColors: true, roughness: .7, envMapIntensity: .26, emissive: '#3a2c12' }));
  const susM = M('sus', () => kaplama('#ffffff', { vertexColors: true, roughness: .24, envMapIntensity: .6 }));
  const maviM = M('mavi', () => kaplama('#3a96bb', { roughness: .4, envMapIntensity: .4 }));
  // İç duvar ve gözler camın ardında opak kalır: saydam sıralamasına girmezler.
  const gozM = M('goz', () => new THREE.MeshBasicMaterial({ vertexColors: true }), false);
  const icM = M('ic', () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }), false);
  const camM = M('cam', arayuzcuCamMalzemesi);
  const group = new THREE.Group();
  group.name = 'karakter-arayuzcu';
  const grup = ebeveyn => {
    const yeni = new THREE.Group();
    ebeveyn.add(yeni);
    return yeni;
  };
  const kok = grup(group);
  const govde = grup(kok);
  const bas = grup(govde);
  const anaParcalar = [];
  const ekle = (ebeveyn, ad, geometri, malz, ana = false, golge = true) => {
    const mesh = new THREE.Mesh(geometri, malz);
    mesh.name = ad;
    mesh.castShadow = golge;
    mesh.receiveShadow = golge;
    ebeveyn.add(mesh);
    if (ana) anaParcalar.push(mesh);
    return mesh;
  };
  ekle(govde, 'ceket', g.ceket, kumasM, true);
  ekle(govde, 'susler', g.susler, susM, true);
  // Sıra önemli: iç duvar ve gözler önce, cam kabuk en son çizilir.
  // İç duvar gözlerin arka yüzünü örter: karşı taraftaki göz camdan görünmez.
  const ic = ekle(bas, 'kafa-ic', g.kafa, icM, false, false);
  ic.scale.set(.9, .975, .9);
  const gozGrup = grup(bas);
  gozGrup.position.y = AY_GOZ_Y;
  ekle(gozGrup, 'gozler', g.gozler, gozM, false, false);
  ekle(bas, 'kafa', g.kafa, camM, true);
  const kollar = [0, 1].map(i => {
    const taraf = i ? 1 : -1;
    const ust = ekle(kok, i ? 'ustKolR' : 'ustKolL', g.ustKol, kumasM, true);
    const alt = ekle(kok, i ? 'altKolR' : 'altKolL', g.altKol, kumasM, true);
    const el = grup(kok);
    const avuc = grup(el);
    avuc.position.set(0, .072, 0);
    // -35° eğik eldivenin tuşa değen en alt noktası.
    const temas = grup(el);
    temas.position.set(0, .133, -.015);
    ekle(el, i ? 'elR' : 'elL', g.el[i], maviM, true);
    const parmak = i ? ekle(el, 'isaret-parmagi', g.parmak, maviM) : null;
    return { ust, alt, el, avuc, temas, parmak, taraf };
  });
  const bacakBoy = kucuk ? AY_BACAK.k : AY_BACAK.b;
  const bacaklar = [0, 1].map(i => ({
    ust: ekle(kok, i ? 'uylukR' : 'uylukL', g.uyluk, maviM, true),
    alt: ekle(kok, i ? 'baldirR' : 'baldirL', g.baldir[i], maviM, true),
  }));
  const dugum = { kok, govde, bas, elL: kollar[0].avuc, elR: kollar[1].avuc,
    temasL: kollar[0].temas, temasR: kollar[1].temas };
  const kayma = new THREE.Vector3();
  const basUstu = new THREE.Vector3();
  const matris = new THREE.Matrix4();
  const anlik = P.uyuyor.slice();
  const son = anlik.slice();
  let durum = 'uyuyor';
  let disDurum = durum;
  let poz = null;
  let zaman = 0;
  let uyanma = -2;
  let kutlama = -2;
  let hemen = false;
  let uyku = 1;
  let yazAgirlik = 0;
  let kirpT = 2 + Math.random() * 3;
  let kirp = 0;
  let kontur = null;
  function setDurum(ad) {
    if (ad === 'uyku' || ad === 'bekliyor') ad = 'uyuyor';
    if (ad === disDurum) return;
    if (durum === 'uyuyor' && ad !== 'uyuyor') uyanma = zaman;
    disDurum = ad;
    durum = ad;
    if (ad === 'bitti') kutlama = zaman;
  }
  function setPoz(spec, { aninda = false } = {}) {
    poz = spec || null;
    hemen = aninda;
    if (poz && durum === 'uyuyor') uyanma = aninda ? -2 : zaman;
    if (aninda) uyanma = -2;
    kollar[1].parmak.visible = !!poz && jestAdi(poz.ad) === 'isaret';
  }
  function setKontur(renk) {
    if (!kontur && renk) {
      kontur = konturMalzemesi(renk);
      for (const parca of anaParcalar) {
        const dis = new THREE.Mesh(parca.geometry, kontur);
        dis.userData.kontur = true;
        dis.raycast = () => {};
        parca.add(dis);
      }
    }
    if (kontur) {
      kontur.visible = !!renk;
      if (renk) kontur.color.set(renk);
    }
  }
  function update(dt) {
    zaman += dt;
    const sure = zaman - kutlama;
    if (durum === 'bitti' && sure > 1.7 && !poz) durum = 'uyuyor';
    const u = (zaman - uyanma) / 1.1;
    const uyaniyor = u >= 0 && u < 1;
    const etkin = uyaniyor && durum === 'uyuyor' ? null : poz;
    const ad = etkin ? jestAdi(etkin.ad) : '';
    const yaziyor = etkin ? !!etkin.yaz || ad === 'calis' || ad === 'hizli-yaz' || ad === 'yan-bak' : durum === 'calisiyor';
    const tebrik = !poz && durum === 'bitti';
    const sakin = !etkin && durum === 'uyuyor' && !uyaniyor;
    const temel = kucuk ? P.yardimci : P.calisiyor;
    let hedef = P.dusunuyor;
    if (sakin) hedef = P.uyuyor;
    else if (etkin && ad !== 'calis') hedef = P.jest[ad] || P.jest.selam;
    else if (yaziyor || uyaniyor) hedef = temel;
    const k = hemen ? 1 : 1 - Math.exp(-dt * 6);
    uyku += ((sakin ? 1 : 0) - uyku) * k;
    yazAgirlik += ((yaziyor && !kucuk ? 1 : 0) - yazAgirlik) * k;
    const gerin = tebrik ? Math.sin(Math.PI * Math.min(sure / 1.65, 1))
      : uyaniyor ? .48 * Math.sin(Math.PI * u) : 0;
    for (let j = 0; j < anlik.length; j++) {
      const elYaz = yaziyor && (j >= I.eLx && j <= I.eRd || j === I.temas);
      anlik[j] += ((elYaz ? temel[j] : hedef[j]) - anlik[j]) * k;
      son[j] = THREE.MathUtils.lerp(anlik[j], P.kutlama[j], gerin);
    }
    hemen = false;
    const h = HAREKET;
    const salinim = Math.sin(zaman * 1.7) * h;
    // Klavye: eller sırayla iner kalkar (hareket azaltılsa da kalır).
    if (yazAgirlik > .01) {
      const hiz = etkin?.yazHiz || (ad === 'hizli-yaz' ? 17 : 11);
      son[I.eLy] += Math.max(0, Math.sin(zaman * hiz)) * .011 * yazAgirlik;
      son[I.eRy] += Math.max(0, Math.sin(zaman * hiz + Math.PI)) * .011 * yazAgirlik;
      son[I.eLx] += Math.sin(zaman * hiz * .31) * .012 * yazAgirlik;
      son[I.eRx] += Math.sin(zaman * hiz * .27 + 1) * .012 * yazAgirlik;
    }
    if (kucuk && yaziyor) son[I.eRy] += Math.max(0, Math.sin(zaman * 5)) * .02;
    if (ad === 'el-salla') {
      son[I.eRx] += Math.sin(7 * zaman) * .06 * h;
      son[I.eRd] += Math.sin(7 * zaman) * .3 * h;
    }
    if (ad === 'kafa-kasi') {
      son[I.eRy] += Math.sin(7 * zaman) * .014 * h;
      son[I.eRz] += Math.cos(7 * zaman) * .012 * h;
    }
    if (ad === 'liste') {
      son[I.eRx] += Math.sin(3 * zaman) * .025 * h;
      son[I.brx] += Math.sin(3 * zaman) * .02 * h;
    }
    if (etkin?.konus) son[I.brx] += Math.sin(9 * zaman) * .024 * h;
    // Nefes; uyurken baş da yavaşça iner kalkar.
    son[I.grx] += Math.sin(zaman * 1.6) * .008 * h;
    son[I.brx] += Math.sin(zaman * 1.6 - .6) * .02 * h * uyku;
    kayma.y = gerin * .025 + (kucuk ? salinim * .013 : 0);
    kok.position.set(0, kayma.y + (kucuk ? AY_KUCUK_Y : 0), 0);
    govde.position.set(0, 0, son[I.gpz]);
    govde.rotation.set(son[I.grx], 0, son[I.grz]);
    bas.position.set(0, AY_PIVOT_Y + son[I.bpy], AY_PIVOT_Z + son[I.bpz]);
    bas.rotation.set(son[I.brx], son[I.bry], son[I.brz]);
    kok.updateMatrix();
    govde.updateMatrix();
    bas.updateMatrix();
    // Gözler yerinde kapanır: uykuda ince çizgi, uyanıkken arada bir kırpma.
    if (!sakin) {
      kirpT -= dt;
      if (kirpT < 0) {
        kirp = .12;
        kirpT = 2.4 + Math.random() * 3;
      }
    }
    kirp = Math.max(0, kirp - dt);
    gozGrup.scale.y = 1 - .86 * Math.max(uyku, kirp > 0 ? 1 : 0);
    for (let i = 0; i < 2; i++) {
      const kol = kollar[i];
      const o = i ? I.eRx : I.eLx;
      const temasAgirlik = son[I.temas];
      _omuz.copy(AY_OMUZ[i]).applyMatrix4(govde.matrix);
      _hedef.fromArray(son, o);
      // Kucaktan klavyeye geçerken el önce yükselir; tabla dudağını kesmez.
      const yay = Math.sin(Math.PI * temasAgirlik);
      _hedef.y += yay * .14;
      _hedef.z -= yay * .1;
      _elYon.subVectors(_hedef, _omuz).normalize();
      for (let adim = 0; adim < 3; adim++) {
        elYonlendir(kol.el, _elYon, son[i ? I.eRd : I.eLd], kol.taraf);
        _elDonus.copy(kol.el.quaternion);
        elYonlendir(kol.el, AY_YAZI_YONU, 0, kol.taraf);
        _elDonus.slerp(kol.el.quaternion, temasAgirlik);
        kol.el.quaternion.copy(_elDonus);
        _avucKayma.copy(kol.avuc.position).lerp(kol.temas.position, temasAgirlik);
        _avucKayma.applyQuaternion(kol.el.quaternion);
        _temas.copy(_hedef).sub(_avucKayma);
        ikCoz(_omuz, _temas, AY_KOL[0], AY_KOL[1], KOL_KUTBU[i], _dirsek, _uc);
        _elYon.subVectors(_uc, _dirsek).normalize();
      }
      kemikKoy(kol.ust, _omuz, _dirsek);
      kemikKoy(kol.alt, _dirsek, _uc);
      kol.el.position.copy(_uc);
    }
    for (let i = 0; i < 2; i++) {
      const bacak = bacaklar[i];
      _hedef.fromArray(son, i ? I.aRx : I.aLx);
      ikCoz(AY_KALCA[i], _hedef, bacakBoy[0], bacakBoy[1], BACAK_KUTBU, _dirsek, _uc);
      kemikKoy(bacak.ust, AY_KALCA[i], _dirsek);
      ayakliKemik(bacak.alt, _dirsek, _uc);
    }
    // Etiket ve Zzz için kapsül tepesi; eğikken kubbenin yükselen kenarı da hesaba katılır.
    matris.multiplyMatrices(kok.matrix, govde.matrix).multiply(bas.matrix);
    basUstu.set(0, AY_KAFA_UST, 0).applyMatrix4(matris);
    basUstu.y += AY_KAFA_R * (Math.abs(matris.elements[1]) + Math.abs(matris.elements[9])) + .012;
  }
  kollar[1].parmak.visible = false;
  update(0);
  return { group, tur: 'arayuzcu', kucuk, dugum, dinlenme: 'kestir', kayma, basUstu,
    setDurum, setPoz, setKontur, update, get durum() { return durum; } };
}

/* ---------- karakter ---------- */
export function karakterOlustur({ tur = 'kirmizi', kucuk = false, ajanId = '' } = {}) {
  if (tur === 'muhendis') return muhendisKur(kucuk);
  if (tur === 'arayuzcu') return arayuzcuKur(kucuk);
  if (!TURLER.includes(tur)) tur = 'kirmizi';
  const group = new THREE.Group();
  group.name = 'karakter-' + tur;
  const kok = new THREE.Group();
  const govde = new THREE.Group();
  const bas = new THREE.Group();
  group.add(kok);
  kok.add(govde);
  govde.add(bas);
  const parcalar = [];

  const yapi = {
    kok, govde, bas,
    saydam: kucuk,
    yansima: fnv1a(String(ajanId)) % 5 - 2,
    // parent'a mesh ekler; golge=false gölge almaz/atmaz; konturDisi=true konturda yer almaz
    ekle(ebeveyn, geometri, malz, x = 0, yy = 0, z = 0, rx = 0, ry = 0, rz = 0, golge = true, konturDisi = false) {
      const mesh = new THREE.Mesh(geometri, malz);
      mesh.position.set(x, yy, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = golge;
      mesh.receiveShadow = golge;
      ebeveyn.add(mesh);
      if (!konturDisi) parcalar.push(mesh);
      return mesh;
    },
  };

  let yap;
  if (tur === 'robot') yap = robotKur(yapi);
  else if (tur === 'iskelet') yap = iskeletKur(yapi);
  else yap = astronotKur(yapi, tur);
  bas.position.set(...yap.basPivot);

  const robot = yap.aile === 'robot';
  const dinlenme = dinlenmeBicimi(tur, ajanId);
  const P = pozSeti(yap.aile, tur, kucuk, dinlenme);
  const kokRef = new THREE.Vector3(0, kucuk ? KUCUK_Y[yap.aile] : 0, 0);

  const dugum = {
    kok, govde, bas,
    elL: yap.kollar[0].avuc,
    elR: yap.kollar[1].avuc,
    temasL: yap.kollar[0].temas,
    temasR: yap.kollar[1].temas,
  };
  const kayma = new THREE.Vector3();
  const basUstu = new THREE.Vector3();

  // durum makinesi
  const n = ANAHTARLAR.length;
  const hedef = new Float32Array(n);
  const simdi = new Float32Array(n);
  const son = new Float32Array(n);
  simdi.set(P.dinlen);
  const agirlik = { yaz: 0, uyku: 1, suzul: dinlenme === 'suzul' ? 1 : 0, konus: 0, salla: 0 };
  let durum = 'uyuyor';
  let dis = 'uyuyor';
  let t = Math.random() * 10;
  let bittiT = -1;
  let uyanT = -1;
  let gerinT = -1;
  let poz = null;
  let jest = null;
  let aninda = false;
  let kirpT = 2 + Math.random() * 3;
  let kirp = 0;
  let sonGoz = 'acik';

  function setDurum(yeni) {
    if (yeni === 'uyku' || yeni === 'bekliyor') yeni = 'uyuyor';
    if (yeni === dis) return;
    dis = yeni;
    if (durum === 'uyuyor' && yeni !== 'uyuyor') gerinT = t;
    durum = yeni;
    if (yeni === 'bitti') bittiT = t;
  }

  function setPoz(spec, { aninda: hemen = false } = {}) {
    poz = spec || null;
    jest = poz ? P.jest[jestAdi(poz.ad)] : null;
    uyanT = poz && durum === 'uyuyor' && !hemen ? t : -1;
    if (hemen) aninda = true;
    const parmak = yap.kollar[1].parmak;
    if (parmak) parmak.visible = !!poz && jestAdi(poz.ad) === 'isaret';
  }

  const uyaniyor = () => uyanT >= 0 && t - uyanT < 1.1;

  function hedefDoldur(uyan) {
    if (poz && !uyan) hedef.set(jest);
    else if (durum === 'uyuyor' && !poz) hedef.set(P.dinlen);
    else if (durum === 'dusunuyor' && !poz) hedef.set(P.dusun);
    else hedef.set(P.calis);
    if (poz && poz.yaz && !uyan) {
      for (let i = I.eLx; i <= I.eRz; i++) hedef[i] = P.calis[i];
      hedef[I.temas] = kucuk ? 0 : 1;
    }
  }

  function karistir(kaynak, e) {
    for (let i = 0; i < n; i++) son[i] += (kaynak[i] - son[i]) * e;
  }

  function yumusat(ad, hedefDeger, k) {
    agirlik[ad] += (hedefDeger - agirlik[ad]) * k;
  }

  function uygula() {
    kok.position.set(son[I.kx], son[I.ky], son[I.kz]);
    kok.rotation.set(son[I.krx], son[I.kry], son[I.krz]);
    govde.rotation.set(son[I.grx], 0, son[I.grz]);
    govde.position.z = son[I.gpz];
    bas.position.set(yap.basPivot[0], yap.basPivot[1] + son[I.bpy], yap.basPivot[2] + son[I.bpz]);
    bas.rotation.set(son[I.brx], son[I.bry], son[I.brz]);
    if (yap.ceneGrup) yap.ceneGrup.rotation.x = son[I.cene] * .32;
    kok.updateMatrix();
    govde.updateMatrix();
    bas.updateMatrix();
    _tersKok.copy(kok.matrix).invert();
    _kokDonus.copy(kok.quaternion).invert();

    for (let i = 0; i < 2; i++) {
      const kol = yap.kollar[i];
      const o = i === 0 ? I.eLx : I.eRx;
      _omuz.copy(yap.omuz[i]).applyMatrix4(govde.matrix);
      _hedef.set(son[o], son[o + 1], son[o + 2]);
      // Çalışma hedefi karakter-yereldir: kök süzülse bile avuç tuşların üzerinde kalır.
      _temas.copy(_hedef).applyMatrix4(_tersKok);
      _hedef.lerp(_temas, son[I.temas]);
      if (!robot && tur !== 'iskelet') {
        // Kucaktan klavyeye geçerken el önce yükselir; tabla kenarını kesmez.
        const yay = Math.sin(Math.PI * son[I.temas]);
        _hedef.y += yay * .18;
        _hedef.z -= yay * .12;
      }
      if (robot) {
        _yon.subVectors(_hedef, _omuz);
        const erisim = _yon.length();
        _yon.normalize();
        kol.kanat.position.copy(_omuz);
        kol.kanat.quaternion.setFromUnitVectors(ASAGI, _yon);
        // Az miktarda teleskopik uzama, yalnız yönü değil gerçek kanat ucunu da hedefler.
        kol.kanat.scale.y = THREE.MathUtils.clamp(erisim / .405, .82, 1.08);
        continue;
      }
      _elYon.subVectors(_hedef, _omuz).normalize();
      for (let adim = 0; adim < 3; adim++) {
        elYonlendir(kol.el, _elYon, son[i === 0 ? I.eLd : I.eRd], kol.taraf);
        _elDonus.copy(kol.el.quaternion);
        // Süzülürken avuçlar aşağı; CEO'da parmaklar karnın üzerinde birbirine dönük.
        if (son[I.gevsek] > 0) {
          _elYon.set(kol.taraf * .35, -.55, .76).normalize();
          elYonlendir(kol.el, _elYon, 0, kol.taraf);
          _elDonus.slerp(kol.el.quaternion, son[I.gevsek]);
        }
        if (son[I.kavus] > 0) {
          _elYon.set(-kol.taraf, -.15, .12).normalize();
          elYonlendir(kol.el, _elYon, 0, kol.taraf);
          _elDonus.slerp(kol.el.quaternion, son[I.kavus]);
        }
        _elYon.copy(YAZI_YONU).applyQuaternion(_kokDonus);
        elYonlendir(kol.el, _elYon, 0, kol.taraf);
        _elDonus.slerp(kol.el.quaternion, son[I.temas]);
        kol.el.quaternion.copy(_elDonus);
        // Tuş üstü y≈.328: el kalınlığı nedeniyle temas noktası avuç merkezinin altındadır.
        _avucKayma.copy(kol.avuc.position).lerp(kol.temas.position, son[I.temas]);
        _avucKayma.applyQuaternion(kol.el.quaternion);
        _temas.copy(_hedef).sub(_avucKayma);
        ikCoz(_omuz, _temas, yap.kolBoy[0], yap.kolBoy[1], KOL_KUTBU[i], _dirsek, _uc);
        _elYon.subVectors(_uc, _dirsek).normalize();
      }
      kemikKoy(kol.ust, _omuz, _dirsek);
      kemikKoy(kol.alt, _dirsek, _uc);
      if (kol.top) kol.top.position.copy(_dirsek);
      kol.el.position.copy(_uc);
    }

    for (let i = 0; i < yap.bacaklar.length; i++) {
      const bacak = yap.bacaklar[i];
      const o = i === 0 ? I.aLx : I.aRx;
      _hedef.set(son[o], son[o + 1], son[o + 2]);
      // Gevşek dizler hafif dışa açılır; yükselirken klavye tablasının gerisinde kalır.
      const gevsekDiz = THREE.MathUtils.smoothstep(son[I.gevsek], 0, .35);
      _ipucu.copy(BACAK_KUTBU).lerp(GEVSEK_DIZ_KUTBU[i], gevsekDiz).normalize();
      ikCoz(yap.kalca[i], _hedef, yap.bacakBoy[0], yap.bacakBoy[1], _ipucu, _dirsek, _uc);
      kemikKoy(bacak.ust, yap.kalca[i], _dirsek);
      kemikKoy(bacak.alt, _dirsek, _uc);
      if (bacak.diz) bacak.diz.position.copy(_dirsek);
      bacak.ayak.position.copy(_uc);
    }

    kayma.copy(kok.position).sub(kokRef);
    basUstu.copy(yap.tepe).applyMatrix4(bas.matrix).applyMatrix4(govde.matrix).applyMatrix4(kok.matrix);
  }

  function gozGuncelle(dt, uyur, uyan, kutluyor, yazar) {
    let goz = 'acik';
    if (uyur) goz = 'kapali';
    else if (uyan || kutluyor) goz = 'mutlu';
    else if (durum === 'dusunuyor' && !poz) goz = 'dusunen';
    else if (yazar) goz = 'odakli';
    if (goz === 'acik' || goz === 'odakli') {
      kirpT -= dt;
      if (kirpT < 0) {
        kirp = .13;
        kirpT = 2.5 + Math.random() * 3;
      }
      kirp = Math.max(0, kirp - dt);
      if (kirp > 0) goz = 'kapali';
    }
    if (goz !== sonGoz) {
      yap.yuz.material = yap.gozMalzeme[goz];
      sonGoz = goz;
    }
  }

  function update(dt) {
    t += dt;
    if (durum === 'bitti' && bittiT >= 0 && t - bittiT > 1.7 && !poz) {
      durum = 'uyuyor';
      bittiT = -1;
    }
    const uyan = uyaniyor();
    hedefDoldur(uyan);
    const uyur = durum === 'uyuyor' && !poz;
    const yazar = poz ? (!!poz.yaz || poz.ad === 'hizli-yaz') && !uyan : durum === 'calisiyor' && !kucuk;
    const konusur = !!poz && !!poz.konus && !uyan;
    const sallar = !!poz && !uyan && jestAdi(poz.ad) === 'el-salla';
    const k = aninda ? 1 : 1 - Math.exp(-dt * 5);
    const ka = aninda ? 1 : 1 - Math.exp(-dt * 6);
    aninda = false;
    for (let i = 0; i < n; i++) simdi[i] += (hedef[i] - simdi[i]) * k;
    yumusat('yaz', yazar ? 1 : 0, ka);
    yumusat('uyku', uyur ? 1 : 0, ka);
    yumusat('suzul', uyur && dinlenme === 'suzul' && !kucuk ? 1 : 0, ka);
    yumusat('konus', konusur ? 1 : 0, ka);
    yumusat('salla', sallar ? 1 : 0, ka);
    son.set(simdi);

    const h = HAREKET;
    // nefes
    son[I.grx] += Math.sin(t * 1.6) * .012 * h;
    son[I.brx] += Math.sin(t * 1.6 - .6) * .025 * h * agirlik.uyku;
    // dinlenirken süzülme: yavaş salınım
    const su = agirlik.suzul * h;
    son[I.ky] += Math.sin(t * Math.PI * .4) * .02 * su;
    son[I.kry] += Math.sin(t * .55) * .018 * su;
    son[I.krz] += Math.sin(t * .55) * .012 * su;
    son[I.krx] += Math.sin(t * .7) * .012 * su;
    son[I.eLy] += Math.sin(t * .8) * .006 * su;
    son[I.eRy] += Math.sin(t * .8 + 1) * .006 * su;
    // robot hep süzülür; uyurken daha yavaş
    if (robot || kucuk) {
      const hiz = uyur ? .9 : 1.7;
      son[I.ky] += Math.sin(t * hiz) * .022 * h;
      son[I.krz] += Math.sin(t * .7) * .025 * h;
    }
    // klavye: eller sırayla iner kalkar (hareket azaltılsa da kalır)
    if (agirlik.yaz > .01) {
      const hiz = (poz && (poz.yazHiz || (poz.ad === 'hizli-yaz' ? 17 : 0))) || 11;
      const w = agirlik.yaz;
      son[I.eLy] += Math.max(0, Math.sin(t * hiz)) * .012 * w;
      son[I.eRy] += Math.max(0, Math.sin(t * hiz + Math.PI)) * .012 * w;
      son[I.eLx] += Math.sin(t * hiz * .31) * .018 * w;
      son[I.eRx] += Math.sin(t * hiz * .27 + 1) * .018 * w;
      son[I.brx] += Math.sin(t * 2.3) * .02 * w * h;
      if (robot) son[I.bry] += Math.sin(t * 1.2) * .14 * w * h;
    }
    // küçük yardımcı: bileğindeki panele dokunur
    if (kucuk && !uyur && !poz) son[I.eRy] += Math.max(0, Math.sin(t * 5)) * .02;
    // konuşma: baş sallanır, iskelette çene açılır
    son[I.brx] += Math.sin(t * 9) * .025 * agirlik.konus;
    son[I.cene] += Math.abs(Math.sin(t * 9)) * .6 * agirlik.konus;
    // el sallama
    son[I.eRx] += Math.sin(t * 7) * .07 * agirlik.salla;
    son[I.eRd] += Math.sin(t * 7) * .3 * agirlik.salla;
    if (poz && !uyan && poz.ad === 'kafa-kasi') {
      son[I.eRy] += Math.sin(t * 7) * .014 * h;
      son[I.eRz] += Math.cos(t * 7) * .012 * h;
    }
    if (poz && !uyan && poz.ad === 'liste') {
      son[I.eRx] += Math.sin(t * 3) * .025 * h;
      son[I.brx] += Math.sin(t * 3) * .025 * h;
    }
    // bitti kutlaması / uyanma gerinmesi
    let kutluyor = false;
    if (durum === 'bitti' && bittiT >= 0 && !poz) {
      const p = (t - bittiT) / 1.6;
      const e = Math.sin(Math.PI * Math.min(1, p));
      karistir(P.gerin, e);
      son[I.ky] += Math.abs(Math.sin((t - bittiT) * 6)) * .06 * Math.max(0, 1 - p);
      kutluyor = p < 1;
    } else if (uyan) {
      const p = (t - uyanT) / 1.1;
      karistir(P.gerin, Math.sin(Math.PI * p) * .85);
    } else if (gerinT >= 0 && t - gerinT < 1) {
      const p = t - gerinT;
      karistir(P.gerin, Math.sin(Math.PI * p) * .45);
    }

    // Süzülmeye dönerken alt gövde tabla kenarından geçmeden yükselir.
    const suzulmeGecisi = Math.sin(Math.PI * son[I.gevsek]);
    son[I.kz] -= suzulmeGecisi * .04;
    son[I.grx] += suzulmeGecisi * .04;
    uygula();
    if (robot) gozGuncelle(dt, uyur, uyan, kutluyor, yazar);
  }

  // kontur: normal boyunca şişirilmiş ters yüzlü kopyalar (ilk istekte üretilir)
  let kontur = null;
  function setKontur(renk) {
    if (!kontur && renk) {
      kontur = konturMalzemesi(renk);
      parcalar.forEach(p => {
        const kopya = new THREE.Mesh(p.geometry, kontur);
        kopya.userData.kontur = true;
        kopya.raycast = () => {};
        p.add(kopya);
      });
    }
    if (kontur) {
      kontur.visible = !!renk;
      if (renk) kontur.color.set(renk);
    }
  }

  update(0);
  return {
    group,
    tur,
    kucuk,
    dugum,
    dinlenme,
    kayma,
    basUstu,
    setDurum,
    setPoz,
    setKontur,
    update,
    get durum() { return durum; },
  };
}
