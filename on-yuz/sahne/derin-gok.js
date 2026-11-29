// Derin gök: Dünya'ya ve yıldız alanına (uzayKur) dokunmadan, aralarına ve önlerine derinlik katmanları.
// Sıra (opak liste, renderOrder): yıldızlar −20 → parlak yıldızlar −16 → Samanyolu bandı −15 → arka ışık −14 → Dünya −10 → istasyon.
// Gök katmanları transparent:false + eklemeli harmanlama: Dünya'nın üstüne binmez, istasyonun üstünde parlamaz.
// Dünyaya sabit iki katman (paralaks tozu, uzak işaret ışıkları) saydam listede, derinlik denetimiyle çizilir.
// ?hafif=1: tek bant, yarı toz. Azaltılmış hareket: titreşim ve çakarlar durur.
import * as THREE from 'three';

const UZAK = 260;
// Varsayılan bakış ekseni (istasyon.js ile aynı): ekran-sağ ve ekran-yukarı yönleri.
const BAKIS = new THREE.Vector3(-35.9, -52.5, -62.1).normalize();
const YUKARI = new THREE.Vector3(0, 1, 0).addScaledVector(BAKIS, -BAKIS.y).normalize();
const SAG = new THREE.Vector3().crossVectors(BAKIS, YUKARI).normalize();
// Ekrandaki yer (tanjant birimi) → gök yönü. 26° dikey görüşte üst kenar ≈ +.23, sağ kenar ≈ +.41.
const gokYonu = (sag, yukari) => BAKIS.clone().addScaledVector(SAG, sag).addScaledVector(YUKARI, yukari).normalize();

function tohum(baslangic) {
  let n = baslangic >>> 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

function rgba(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

// Tuval degradesinin titreşimi (dithering) büyütülünce ızgara gibi görünür: bulanıklık geçişiyle yumuşatılır.
function yumusakDoku(tuval, piksel) {
  const temiz = document.createElement('canvas');
  temiz.width = tuval.width;
  temiz.height = tuval.height;
  const x = temiz.getContext('2d');
  x.filter = `blur(${piksel}px)`;
  x.drawImage(tuval, 0, 0);
  const doku = new THREE.CanvasTexture(temiz);
  doku.colorSpace = THREE.SRGBColorSpace;
  return doku;
}

// Bulutsu bandı: band boyunca yumuşak lekeler, ince parlak omurga, koyu toz şeritleri; kenarlar elips maskeyle söner.
function bulutsuDokusu(tohumDeger, renkler) {
  const G = 1024;
  const Y = 384;
  const tuval = document.createElement('canvas');
  tuval.width = G;
  tuval.height = Y;
  const x = tuval.getContext('2d');
  const r = tohum(tohumDeger);
  const merkez = t => Y * (.5 + .12 * Math.sin(t * Math.PI * 1.6 + .4));
  const leke = (cx, cy, yaricap, renk) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, yaricap);
    g.addColorStop(0, renk);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(cx - yaricap, cy - yaricap, yaricap * 2, yaricap * 2);
  };
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 260; i++) {
    const t = r();
    const yayilma = Y * .32 * (1 - Math.abs(t - .5) * 1.1);
    leke(t * G, merkez(t) + (r() - .5) * yayilma, (22 + r() * 90) * (1.15 - Math.abs(t - .5)),
      rgba(renkler[Math.floor(r() * renkler.length)], .07 + r() * .09));
  }
  for (let i = 0; i < 90; i++) {
    const t = .08 + r() * .84;
    leke(t * G, merkez(t) + (r() - .5) * 14, 8 + r() * 26, 'rgba(210,225,255,.10)');
  }
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 70; i++) {
    const t = r();
    leke(t * G, merkez(t) + (r() - .5) * Y * .16, 10 + r() * 40, 'rgba(0,0,0,.35)');
  }
  x.globalCompositeOperation = 'destination-in';
  x.save();
  x.translate(G / 2, Y / 2);
  x.scale(1, Y / G);
  const maske = x.createRadialGradient(0, 0, G * .18, 0, 0, G * .5);
  maske.addColorStop(0, 'rgba(0,0,0,1)');
  maske.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = maske;
  x.fillRect(-G / 2, -G / 2, G, G);
  x.restore();
  return yumusakDoku(tuval, 3);
}

function yumusakDaire(renk, a) {
  const tuval = document.createElement('canvas');
  tuval.width = 256;
  tuval.height = 256;
  const x = tuval.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, rgba(renk, a));
  g.addColorStop(.45, rgba(renk, a * .45));
  g.addColorStop(1, rgba(renk, 0));
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  return yumusakDoku(tuval, 2);
}

function gokSprite(doku, opaklik, sira, dondur = 0) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map:doku, transparent:false, opacity:opaklik, blending:THREE.AdditiveBlending,
    depthTest:false, depthWrite:false, fog:false, rotation:dondur,
  }));
  s.renderOrder = sira;
  s.frustumCulled = false;
  return s;
}

const PARLAK_VERTEX = `
attribute float boy;
attribute float faz;
attribute float hiz;
attribute float taban;
uniform float zaman;
uniform float hareket;
uniform float pikselOrani;
varying float vParlak;
void main() {
  vParlak = taban + sin(zaman * hiz + faz) * .18 * hareket;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = boy * pikselOrani;
}`;

const PARLAK_FRAGMAN = `
varying float vParlak;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float a = exp(-r * 3.5) * vParlak;
  gl_FragColor = vec4(vec3(.86, .91, 1.0) * a, a);
}`;

export function derinlikKur(scene, { hafif = false, merkez = new THREE.Vector3(), pikselOrani = 1 } = {}) {
  const gok = new THREE.Group();
  gok.name = 'Derin gök';
  scene.add(gok);
  // A) Samanyolu bandı: kadrajı sol alttan sağ üste, Dünya'ya doğru çapraz keser (yönlendirici çizgi).
  const bant = gokSprite(bulutsuDokusu(4127, ['#33417e', '#25607a', '#463c7c', '#22395f']), .34, -15, .36);
  bant.position.copy(gokYonu(-.02, -.02)).multiplyScalar(UZAK);
  bant.scale.set(470, 176, 1);
  gok.add(bant);
  // B) Sol altta ikinci, daha sönük bulut (hafifte yok).
  if (!hafif) {
    const bulut = gokSprite(bulutsuDokusu(9031, ['#45386e', '#28497a', '#5a3f63']), .26, -15, -.5);
    bulut.position.copy(gokYonu(-.33, -.19)).multiplyScalar(UZAK);
    bulut.scale.set(250, 120, 1);
    gok.add(bulut);
  }
  // C) Arka ışık: istasyonun hemen arkasında soğuk, geniş hale (figür-zemin ayrımı).
  const hale = gokSprite(yumusakDaire('#2a4f94', .5), .32, -14);
  hale.position.copy(BAKIS).multiplyScalar(UZAK - 2);
  hale.scale.set(230, 230, 1);
  gok.add(hale);
  // D) Parlak yıldızlar: tek çizim çağrısı; her yıldız kendi hızında ve evresinde titreşir.
  const r = tohum(55117);
  const adet = hafif ? 14 : 28;
  const konum = new Float32Array(adet * 3);
  const boy = new Float32Array(adet);
  const faz = new Float32Array(adet);
  const hiz = new Float32Array(adet);
  const taban = new Float32Array(adet);
  for (let i = 0; i < adet; i++) {
    const p = gokYonu((r() - .5) * 1.0, (r() - .5) * .62).multiplyScalar(UZAK - 5);
    konum.set([p.x, p.y, p.z], i * 3);
    boy[i] = 4 + r() * 7;
    faz[i] = r() * Math.PI * 2;
    hiz[i] = .6 + r() * 1.2;
    taban[i] = .45 + r() * .4;
  }
  const parlakGeo = new THREE.BufferGeometry();
  parlakGeo.setAttribute('position', new THREE.BufferAttribute(konum, 3));
  parlakGeo.setAttribute('boy', new THREE.BufferAttribute(boy, 1));
  parlakGeo.setAttribute('faz', new THREE.BufferAttribute(faz, 1));
  parlakGeo.setAttribute('hiz', new THREE.BufferAttribute(hiz, 1));
  parlakGeo.setAttribute('taban', new THREE.BufferAttribute(taban, 1));
  const parlakMat = new THREE.ShaderMaterial({
    uniforms:{ zaman:{ value:0 }, hareket:{ value:1 }, pikselOrani:{ value:pikselOrani } },
    vertexShader:PARLAK_VERTEX, fragmentShader:PARLAK_FRAGMAN,
    transparent:false, blending:THREE.AdditiveBlending, depthTest:false, depthWrite:false,
  });
  const parlak = new THREE.Points(parlakGeo, parlakMat);
  parlak.renderOrder = -16;
  parlak.frustumCulled = false;
  gok.add(parlak);
  // E) Paralaks tozu: dünyaya sabit, istasyonun altında ve çevresinde; kamera dönünce gökle ayrışır.
  const tozSayisi = hafif ? 260 : 520;
  const tozKonum = new Float32Array(tozSayisi * 3);
  const rt = tohum(31337);
  for (let i = 0; i < tozSayisi; i++) {
    const aci = rt() * Math.PI * 2;
    const yaricap = 38 + rt() * 110;
    tozKonum.set([merkez.x + Math.cos(aci) * yaricap, -10 - rt() * 70, merkez.z + Math.sin(aci) * yaricap], i * 3);
  }
  const tozGeo = new THREE.BufferGeometry();
  tozGeo.setAttribute('position', new THREE.BufferAttribute(tozKonum, 3));
  const toz = new THREE.Points(tozGeo, new THREE.PointsMaterial({
    color:'#a9c2f0', size:1.6, sizeAttenuation:false, transparent:true, opacity:.55, depthWrite:false, fog:false,
  }));
  toz.name = 'Paralaks tozu';
  scene.add(toz);
  // F) Uzak işaret ışıkları: başka istasyonlar ya da uydular; kısa, seyrek çakarlar.
  const isaretler = [];
  for (const [ix, iy, iz, renk, periyot, evre] of [[-95, -38, 42, '#ff6b6b', 2.3, 0], [118, -52, -36, '#5fd8a2', 3.1, 1.2],
    [-46, -74, -128, '#e8f1ff', 1.7, 2.1], [70, -28, 102, '#ffb26b', 2.7, .4]]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([merkez.x + ix, iy, merkez.z + iz]), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({
      color:renk, size:3.2, sizeAttenuation:false, transparent:true, opacity:0, depthWrite:false, fog:false,
    }));
    p.userData = { periyot, evre };
    scene.add(p);
    isaretler.push(p);
  }
  return {
    // İstasyonun ekrandaki merkezine hizalı arka ışık: kadraj kurulduktan sonra bir kez.
    haleyiYerlestir(camera, hedef) {
      hale.position.copy(hedef).sub(camera.position).normalize().multiplyScalar(UZAK - 2);
    },
    guncelle(camera, t = 0, hareket = 1) {
      gok.position.copy(camera.position);
      parlakMat.uniforms.zaman.value = t;
      parlakMat.uniforms.hareket.value = hareket;
      for (const p of isaretler) {
        if (hareket < .5) {
          p.material.opacity = .45;
          continue;
        }
        const e = ((t + p.userData.evre) % p.userData.periyot) / p.userData.periyot;
        p.material.opacity = e < .07 ? 1 : e < .12 ? .25 : 0;
      }
    },
  };
}
