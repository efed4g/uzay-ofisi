// Duvar sistemi: yüksek duvarlarda süpürgelik (mevcut) · çıtalı lambri · oda renginde ray · üst pano (mevcut) · renk kodlu taç.
// "Yayında" ışığı: odada çalışan ya da düşünen ajan varsa taç parlar ve yavaşça nefes alır; uyuyan odada sönük kalır.
// Yeni ışık yok, yeni gölge atan yok: oda başına en çok 3 birleşik mesh (lambri, ray, taç).
// Araştırma odası dokunulmaz alandır: bu katman ona hiç uygulanmaz. Hub'a lambri ve cyan ray gelir, taç gelmez (taç çerçevesi var).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KORUNAN_ODA = 'arastirma';
const ZEMIN_Y = .11;
const DUVAR_UST = ZEMIN_Y + 2.6;
const KALINLIK = .24;
const CITA_ARALIK = .12;

function kenarCercevesi(a, b) {
  const boy = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / boy;
  const tz = (b[1] - a[1]) / boy;
  return { a, b, boy, tx, tz, nx:tz, nz:-tx };
}

// Kenardaki kapı boşlukları dışında kalan aralıklar: [baş, son, başKöşede, sonKöşede].
function duvarAraliklari(oda, f) {
  const kapilar = (oda.kapilar ?? [])
    .map(k => ({ ...k, s:(k.x - f.a[0]) * f.tx + (k.z - f.a[1]) * f.tz }))
    .filter(k => Math.abs((k.x - f.a[0]) * f.nx + (k.z - f.a[1]) * f.nz) < 1e-5 && k.s > 0 && k.s < f.boy)
    .sort((p, q) => p.s - q.s);
  const sonuc = [];
  let imlec = 0;
  for (const k of kapilar) {
    const bas = Math.max(0, k.s - k.gen / 2 - .08);
    const son = Math.min(f.boy, k.s + k.gen / 2 + .08);
    if (bas > imlec + 1e-6) sonuc.push([imlec, bas, imlec < 1e-6, false]);
    imlec = Math.max(imlec, son);
  }
  if (imlec < f.boy - 1e-6) sonuc.push([imlec, f.boy, imlec < 1e-6, true]);
  return sonuc;
}

// Kenar boyunca kutu; u koordinatı dünya biriminde tekrar eder (çıta aralığı uzun duvarda da aynı).
function kenarKutusu(f, s, ic, y, boy, yuk, kal, uTekrar = 0) {
  const geo = new THREE.BoxGeometry(boy, yuk, kal);
  if (uTekrar) {
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * boy / uTekrar);
  }
  geo.rotateY(-Math.atan2(f.tz, f.tx));
  geo.translate(f.a[0] + f.tx * s + f.nx * ic, y, f.a[1] + f.tz * s + f.nz * ic);
  return geo;
}

let citaDokusu = null;
function citaDokusuAl() {
  if (citaDokusu) return citaDokusu;
  const tuval = document.createElement('canvas');
  tuval.width = 64;
  tuval.height = 64;
  const x = tuval.getContext('2d');
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 64, 64);
  // Akustik çıta: dar oluk + ince açık kenar.
  x.fillStyle = '#c9d1dc';
  x.fillRect(0, 0, 9, 64);
  x.fillStyle = '#dde3ea';
  x.fillRect(9, 0, 3, 64);
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  doku.wrapS = THREE.RepeatWrapping;
  doku.wrapT = THREE.ClampToEdgeWrapping;
  doku.anisotropy = 4;
  citaDokusu = doku;
  return doku;
}

function birlesikEkle(grup, liste, malzeme, ad) {
  if (!liste.length) return null;
  const geo = mergeGeometries(liste, false);
  liste.forEach(g => g.dispose());
  const mesh = new THREE.Mesh(geo, malzeme);
  mesh.name = ad;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  grup.add(mesh);
  return mesh;
}

export function duvarSistemiKur(ODALAR, AJANLAR, { hafif = false } = {}) {
  const lambriMat = new THREE.MeshStandardMaterial({ color:'#d3dae3', map:hafif ? null : citaDokusuAl(), roughness:.92, metalness:.02 });
  const taclar = [];
  for (const oda of ODALAR) {
    if (oda.id === KORUNAN_ODA || !oda.grup || !oda.duvarlar) continue;
    const lambri = [];
    const ray = [];
    const tac = [];
    const vurgu = new THREE.Color(oda.cam ? '#62d6ff' : (oda.vurgu ?? '#62d6ff'));
    for (const d of oda.duvarlar) {
      if (!d.yuksek) continue;
      const f = kenarCercevesi(d.a, d.b);
      // Taç duvarın üstünü baştan sona örter (kapı üstü dahil); odayı uzaktan rengiyle çizer.
      if (!oda.cam) tac.push(kenarKutusu(f, f.boy / 2, KALINLIK / 2, DUVAR_UST + .035, f.boy + .02, .07, KALINLIK + .03));
      for (const [bas, son, kose0, kose1] of duvarAraliklari(oda, f)) {
        // Köşede iç yüz kısalır: komşu duvara gömülmesin diye uç kırpılır.
        const b0 = bas + (kose0 ? .11 : .02);
        const b1 = son - (kose1 ? .11 : .02);
        if (b1 - b0 < .3) continue;
        const orta = (b0 + b1) / 2;
        // Lambri: süpürgeliğin üstünden 1,02'ye (≈ 69 cm, masa tablasıyla aynı hiza).
        lambri.push(kenarKutusu(f, orta, KALINLIK + .007, .62, b1 - b0, .8, .014, hafif ? 0 : CITA_ARALIK));
        // Ray: lambrinin üstünde oda renginde ince ışık çizgisi.
        ray.push(kenarKutusu(f, orta, KALINLIK + .016, 1.03, b1 - b0, .03, .008));
      }
    }
    birlesikEkle(oda.grup, lambri, lambriMat, 'Duvar sistemi: lambri');
    birlesikEkle(oda.grup, ray, new THREE.MeshStandardMaterial({ color:vurgu, emissive:vurgu, emissiveIntensity:.55, roughness:.5 }), 'Duvar sistemi: ray');
    const tacMat = new THREE.MeshStandardMaterial({ color:vurgu, emissive:vurgu, emissiveIntensity:.18, roughness:.55, metalness:.1 });
    if (birlesikEkle(oda.grup, tac, tacMat, 'Duvar sistemi: taç')) taclar.push({ oda, tacMat, deger:.18 });
  }
  return {
    // "Yayında" ışığı: hedef parlaklığa yumuşak geçiş; azaltılmış harekette nefes durur.
    guncelle(t, dt, hareket = 1) {
      for (const k of taclar) {
        const canli = AJANLAR.some(a => a.oda === k.oda.id && (a.durum === 'calisiyor' || a.durum === 'dusunuyor'));
        const hedef = canli ? 1.1 + Math.sin(t * 2.4) * .25 * hareket : .18;
        k.deger += (hedef - k.deger) * Math.min(1, dt * 4);
        k.tacMat.emissiveIntensity = k.deger;
      }
    },
  };
}
