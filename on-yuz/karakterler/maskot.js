// Ofisin eski kedisi: cam kasklı küçük uzay kedisi. DEKOR MASKOTUDUR, ajan değil: ajanlar.json'a, CEO listesine,
// panele girmez; tıklanınca bir şey başlatmaz. Yalnız boşta davranışı vardır: oturur, ara sıra başını çevirip bakar,
// kuyruğu yavaşça kıpırdar, arada kestirir (göz kapanır, solunum yavaşlar, küçük "z" yükselir).
// Kendi tasarımı: duman grisi kedi, beyaz ağız/pati, halkalı kuyruk; ensesinde yaşam desteği sırt çantası,
// boynunda kask oturağı ve altın künye. Kask SABİT kalır (giysiye bağlı), baş camın içinde döner: cam hiç oynamaz, titremez.
// Bütçe: tam sürüm 10 mesh (gölge atan 2), hafif sürüm 6 mesh; tek yarı saydam yüzey (kask); yeni ışık yok;
// geometri ve malzeme modül düzeyinde bir kez üretilir; güncelleme kare başına nesne üretmez.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RENK, istasyonMat } from '../istasyon.js';

const P = RENK;
const KURK = '#7b8796';        // duman grisi
const KURK_KOYU = '#59646f';   // kuyruk halkaları
const KURK_ACIK = '#f1f0ea';   // ağız, göğüs, pati, kuyruk ucu
const BURUN = '#d98f9a';
const KULAK_ICI = '#c99aa3';
const GOZ = '#1a2230';
const YESIL = new THREE.Color(RENK.yesil);
const KAMERA_YAW = Math.atan2(.5005, .8657);   // dekor.js YON ile aynı: "z" harfi kameraya döner

/* ---------- geometri yardımcıları (yalnız kurulumda) ---------- */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _r = new THREE.Color();

// Parça: [kaynak geometri, renk, konum, dönüş, ölçek]. Hepsi köşe renkli tek geometriye birleşir.
function boyaliBirlestir(parcalar) {
  const liste = parcalar.map(([kaynak, renk, konum, donus = [0, 0, 0], olcek = [1, 1, 1]]) => {
    const g = kaynak.index ? kaynak.toNonIndexed() : kaynak.clone();
    _e.set(donus[0], donus[1], donus[2]);
    _q.setFromEuler(_e);
    g.applyMatrix4(_m.compose(_p.set(konum[0], konum[1], konum[2]), _q, _s.set(olcek[0], olcek[1], olcek[2])));
    for (const ad of Object.keys(g.attributes)) if (ad !== 'position' && ad !== 'normal') g.deleteAttribute(ad);
    _r.set(renk);
    const n = g.attributes.position.count;
    const dizi = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      dizi[i * 3] = _r.r;
      dizi[i * 3 + 1] = _r.g;
      dizi[i * 3 + 2] = _r.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(dizi, 3));
    return g;
  });
  const geo = mergeGeometries(liste, false);
  liste.forEach((g) => g.dispose());
  return geo;
}

const KURE = new THREE.SphereGeometry(1, 16, 12);
const KULAK = new THREE.ConeGeometry(1, 1, 10, 1);
const SILINDIR = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
const HALKA = new THREE.TorusGeometry(1, .16, 8, 28);
const kapsul = (r, boy) => new THREE.CapsuleGeometry(r, boy, 3, 10);
const kutuGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Kuyruk: üç eklem, her biri yerel -z boyunca uzanır. Son eklemde beyaz uç.
const KUYRUK_BOY = [.09, .09, .085];
const KUYRUK_R = [.022, .02, .017];
const KUYRUK_DINLEN = [[-.22, 1.0], [.17, .75], [.05, .75]];   // [eğim x, kıvrım y]: koltuğa yatar, arkadan yana kıvrılır
const KUYRUK_KOK = [0, .045, -.12];

function kuyrukParcasi(i) {
  const boy = KUYRUK_BOY[i];
  const r = KUYRUK_R[i];
  const parcalar = [
    [kapsul(r, boy), KURK, [0, 0, -boy / 2], [Math.PI / 2, 0, 0]],
    [SILINDIR, KURK_KOYU, [0, 0, -boy * .55], [Math.PI / 2, 0, 0], [r * 1.12, .022, r * 1.12]],
  ];
  if (i === 2) parcalar.push([KURE, KURK_ACIK, [0, 0, -boy - r * .2], [0, 0, 0], [r * 1.18, r * 1.18, r * 1.6]]);
  return parcalar;
}

/* ---------- paylaşılan plan (bir kez) ---------- */

let PLAN = null;
function plan() {
  if (PLAN) return PLAN;
  const govde = [
    // Oturan gövde (armut): dar göğüs, iki yanda dolgun toplanmış arka bacaklar.
    [KURE, KURK, [0, .12, -.04], [0, 0, 0], [.112, .13, .13]],
    [KURE, KURK, [-.075, .068, -.05], [0, 0, 0], [.07, .072, .105]],
    [KURE, KURK, [.075, .068, -.05], [0, 0, 0], [.07, .072, .105]],
    // Ön bacaklar birbirine yakın ve dik; beyaz patiler.
    [kapsul(.028, .085), KURK, [-.034, .075, .072]],
    [kapsul(.028, .085), KURK, [.034, .075, .072]],
    [KURE, KURK_ACIK, [-.035, .016, .094], [0, 0, 0], [.031, .018, .037]],
    [KURE, KURK_ACIK, [.035, .016, .094], [0, 0, 0], [.031, .018, .037]],
    // Giysi: omuzları saran kısa yelek, kask oturağı (boyun flanşı + metal halka), altın künye.
    [KURE, P.panel, [0, .222, -.035], [0, 0, 0], [.108, .066, .118]],
    [SILINDIR, P.panel, [0, .282, 0], [0, 0, 0], [.098, .05, .098]],
    [HALKA, P.metal, [0, .308, .005], [Math.PI / 2, 0, 0], [.113, .113, .09]],
    [SILINDIR, P.altin, [0, .276, .112], [Math.PI / 2, 0, 0], [.017, .006, .017]],
    // Yaşam desteği sırt çantası: açık gövde, grafit oyuk, iki yassı tüp.
    [kutuGeo(.13, .14, .065), P.panelGolge, [0, .21, -.165], [-.12, 0, 0]],
    [kutuGeo(.09, .035, .01), P.grafit, [0, .185, -.2], [-.12, 0, 0]],
    [SILINDIR, P.panel, [-.048, .29, -.155], [-.12, 0, 0], [.018, .06, .018]],
    [SILINDIR, P.panel, [.048, .29, -.155], [-.12, 0, 0], [.018, .06, .018]],
  ];
  const bas = [
    // Hafif geniş kafa, beyaz ağız, pembe burun; yassı, tabanı geniş kulaklar (sağ kulak ayrı: seğirir).
    [KURE, KURK, [0, .07, .01], [0, 0, 0], [.092, .08, .085]],
    [KURE, KURK_ACIK, [-.02, .042, .072], [0, 0, 0], [.03, .025, .025]],
    [KURE, KURK_ACIK, [.02, .042, .072], [0, 0, 0], [.03, .025, .025]],
    [KURE, BURUN, [0, .056, .092], [0, 0, 0], [.011, .008, .007]],
    [KULAK, KURK, [-.05, .14, 0], [-.1, 0, .32], [.036, .066, .018]],
    [KULAK, KULAK_ICI, [-.048, .134, .01], [-.1, 0, .32], [.021, .042, .008]],
  ];
  const kulak = [
    [KULAK, KURK, [0, .033, 0], [-.1, 0, 0], [.036, .066, .018]],
    [KULAK, KULAK_ICI, [0, .027, .01], [-.1, 0, 0], [.021, .042, .008]],
  ];
  // Badem gözler, yüze gömülü ve hafif eğik; kapanınca tek ince çizgi kalır.
  const gozler = [
    [KURE, GOZ, [-.034, 0, 0], [0, 0, -.22], [.0165, .0105, .008]],
    [KURE, GOZ, [.034, 0, 0], [0, 0, .22], [.0165, .0105, .008]],
  ];
  const kuyruk = [0, 1, 2].map((i) => boyaliBirlestir(kuyrukParcasi(i)));
  // Hafif sürüm: kuyruk dinlenme pozunda gövdeye birleşir.
  const kuyrukSabit = [];
  {
    const m = new THREE.Matrix4().makeTranslation(KUYRUK_KOK[0], KUYRUK_KOK[1], KUYRUK_KOK[2]);
    for (let i = 0; i < 3; i++) {
      m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(KUYRUK_DINLEN[i][0], KUYRUK_DINLEN[i][1], 0, 'YXZ')));
      const g = kuyruk[i].clone().applyMatrix4(m);
      kuyrukSabit.push(g);
      m.multiply(new THREE.Matrix4().makeTranslation(0, 0, -KUYRUK_BOY[i]));
    }
  }
  const govdeGeo = boyaliBirlestir(govde);
  const govdeHafif = mergeGeometries([govdeGeo, ...kuyrukSabit], false);
  kuyrukSabit.forEach((g) => g.dispose());
  // Kestirme işareti: soluk cyan "z", alfa kesmeli (yarı saydam değil: sıralama titremesi olmaz).
  const tuval = document.createElement('canvas');
  tuval.width = tuval.height = 64;
  const c = tuval.getContext('2d');
  c.strokeStyle = '#c8ecff';
  c.lineWidth = 9;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(16, 16);
  c.lineTo(48, 16);
  c.lineTo(16, 48);
  c.lineTo(48, 48);
  c.stroke();
  const zDoku = new THREE.CanvasTexture(tuval);
  zDoku.colorSpace = THREE.SRGBColorSpace;
  PLAN = {
    govde: govdeGeo,
    govdeHafif,
    bas: boyaliBirlestir(bas),
    kulak: boyaliBirlestir(kulak),
    gozler: boyaliBirlestir(gozler),
    kuyruk,
    kask: new THREE.SphereGeometry(.152, 28, 18, 0, Math.PI * 2, 0, Math.PI * .7),
    isik: new THREE.CircleGeometry(.011, 12),
    z: new THREE.PlaneGeometry(.07, .07),
    kurk: istasyonMat('#ffffff', { vertexColors: true, roughness: .82, metalness: 0 }),
    camMat: new THREE.MeshStandardMaterial({ color: '#d4f1ff', transparent: true, opacity: .2, roughness: .06,
      metalness: .1, depthWrite: false }),
    isikMat: new THREE.MeshBasicMaterial({ color: P.yesil, toneMapped: false }),
    zMat: new THREE.MeshBasicMaterial({ map: zDoku, alphaTest: .5, side: THREE.DoubleSide, toneMapped: false }),
  };
  return PLAN;
}

/* ---------- davranış zaman çizelgesi (deterministik) ---------- */

const DONGU = 52;            // sn: uyanık → uykuya dalış → kestirme → uyanış
const UYKU_BAS = 30;
const UYKU_SON = 48;
const BAKISLAR = [[0, 0], [.55, -.05], [.15, .12], [-.45, 0], [-.1, -.08], [.7, .1], [-.6, .06], [.25, 0]];
const BAKIS_SURE = 4.3;

const yumusak = (x) => x * x * (3 - 2 * x);
const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));
// 0 → 1 → 0 tepe: a'da başlar, b'de söner (geçiş genişliği w).
const pencere = (t, a, b, w) => sinirla(Math.min((t - a) / w, (b - t) / w), 0, 1);

/**
 * Cam kasklı uzay kedisi. Döner: THREE.Group (taban merkezi orijin, yüzü +z).
 * group.userData.guncelle(t, hareket) kare başına çağrılır (dekor.js: mobilyaGuncelle üzerinden).
 */
export function uzayKedisi({ hafif = false, faz = 0, yon = 0 } = {}) {
  const P0 = plan();
  const g = new THREE.Group();
  g.name = 'uzay kedisi';
  g.rotation.y = yon;
  const zYaw = KAMERA_YAW - yon;   // "z" harfleri varsayılan kameraya döner
  const mesh = (geo, malzeme, ebeveyn, golge = false) => {
    const m = new THREE.Mesh(geo, malzeme);
    m.castShadow = golge;
    m.receiveShadow = !malzeme.transparent;
    ebeveyn.add(m);
    return m;
  };
  const govde = mesh(hafif ? P0.govdeHafif : P0.govde, P0.kurk, g, true);
  govde.name = 'gövde';
  // Sırt çantasındaki yaşam ışığı: uyanıkken yeşil sabit, kestirmede yavaş "nefes".
  const isik = mesh(P0.isik, P0.isikMat, g);
  isik.position.set(0, .235, -.204);
  isik.rotation.set(Math.PI - .12, 0, 0);

  const bas = new THREE.Group();
  bas.position.set(0, .325, .005);
  g.add(bas);
  mesh(P0.bas, P0.kurk, bas, true);
  const kulak = new THREE.Group();
  kulak.position.set(.05, .107, 0);
  kulak.rotation.z = -.32;
  bas.add(kulak);
  mesh(P0.kulak, P0.kurk, kulak);
  const gozler = mesh(P0.gozler, P0.kurk, bas);
  gozler.position.set(0, .08, .086);

  const kask = mesh(P0.kask, P0.camMat, g);
  kask.position.set(0, .4, .01);
  kask.renderOrder = 2;

  const eklemler = [];
  const zler = [];
  if (!hafif) {
    let ebeveyn = g;
    for (let i = 0; i < 3; i++) {
      const e = new THREE.Group();
      e.rotation.order = 'YXZ';
      if (i === 0) e.position.set(KUYRUK_KOK[0], KUYRUK_KOK[1], KUYRUK_KOK[2]);
      else e.position.z = -KUYRUK_BOY[i - 1];
      ebeveyn.add(e);
      mesh(P0.kuyruk[i], P0.kurk, e);
      eklemler.push(e);
      ebeveyn = e;
    }
    for (let i = 0; i < 2; i++) {
      const z = mesh(P0.z, P0.zMat, g);
      z.visible = false;
      zler.push(z);
    }
  }

  let yaw = 0;
  let egim = 0;
  g.userData.guncelle = (t, hareket = 1) => {
    const canli = hareket > .5;
    const z = ((t + faz) % DONGU + DONGU) % DONGU;
    // Uyku derinliği: 0 uyanık, 1 kestiriyor (dalış 2.2 sn, uyanış 1.6 sn).
    const uyku = yumusak(sinirla(Math.min((z - UYKU_BAS) / 2.2, (UYKU_SON - z) / 1.6), 0, 1));

    // Bakış: sıradaki hedefe yumuşak geçiş; kestirmede baş öne-yana düşer.
    let hy = 0;
    let he = 0;
    if (canli) {
      const k = Math.floor((t + faz) / BAKIS_SURE);
      const f = yumusak(sinirla(((t + faz) % BAKIS_SURE) / .9, 0, 1));
      const [ay, ae] = BAKISLAR[((k - 1) % BAKISLAR.length + BAKISLAR.length) % BAKISLAR.length];
      const [by, be] = BAKISLAR[k % BAKISLAR.length];
      hy = ay + (by - ay) * f;
      he = ae + (be - ae) * f;
    }
    yaw = hy * (1 - uyku) + .18 * uyku;
    egim = he * (1 - uyku) + .32 * uyku;
    bas.rotation.set(egim, yaw, -.12 * uyku);

    // Göz kırpma (uyanıkken ~6 sn'de bir) ve kestirmede kapalı göz.
    const kirp = canli && uyku < .01 && ((t + faz) % 6.1) < .13 ? 1 : 0;
    gozler.scale.y = 1 - .88 * Math.max(uyku, kirp);

    // Kulak seğirmesi: ara sıra kısa bir titreme (uyurken de).
    const s = (t + faz * 1.7) % 7.3;
    kulak.rotation.x = canli && s < .28 ? Math.sin(s * 45) * .25 : 0;

    // Solunum: kestirmede yavaş ve derin.
    const nefes = canli ? Math.sin(t * (1.6 - .7 * uyku)) * (.008 + .012 * uyku) : 0;
    govde.scale.set(1, 1 + nefes, 1 + nefes * .6);
    P0.isikMat.color.copy(YESIL).multiplyScalar(uyku > .5 ? .55 + .45 * (Math.sin(t * .9) * .5 + .5) : 1);

    // Kuyruk: uyanıkken yavaş dalga, kestirmede patilere dolanır.
    for (let i = 0; i < eklemler.length; i++) {
      const [ex, ky] = KUYRUK_DINLEN[i];
      const dalga = canli ? Math.sin(t * .9 - i * .7 + faz) * (.14 - .11 * uyku) : 0;
      eklemler[i].rotation.set(ex, ky + .3 * uyku + dalga, 0);
    }

    // "z" harfleri: kestirmede başın üstünden sırayla yükselir; hareket azaltmada tek sabit harf.
    for (let i = 0; i < zler.length; i++) {
      const zi = zler[i];
      zi.rotation.y = zYaw;
      if (uyku < .9) {
        zi.visible = false;
        continue;
      }
      const f = canli ? ((t * .32 + i * .5) % 1) : (i === 0 ? .35 : -1);
      zi.visible = f >= 0;
      if (!zi.visible) continue;
      const boy = (.55 + .6 * f) * pencere(f, 0, 1, .15);
      zi.scale.setScalar(Math.max(.001, boy));
      zi.position.set(.1 + f * .08, .5 + f * .16, .02);
    }
  };
  g.userData.guncelle(0, 1);
  return g;
}
