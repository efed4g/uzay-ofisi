// Ajan Ofisi · panel avatarları: her ajanın kendi karakteri, sakin duruşta, üç çeyrek açıdan baş-omuz portre (256×256 JPEG)
// Açılışta bir kez ayrı küçük bir renderer'da üretilir; Map<ajanId, dataURL> döner.
import * as THREE from 'three';
import { karakterOlustur } from './karakter.js';

const BOYUT = 256;

// zemin: vurgu renginden türetilmiş koyu ton; ortası hafif aydınlık ki siyah siluet de ayrışsın
function zeminDokusu(renk, siyah) {
  const temel = new THREE.Color(renk || '#62d6ff');
  const hsl = {};
  temel.getHSL(hsl);
  const orta = new THREE.Color().setHSL(hsl.h, Math.min(.55, hsl.s * .75), siyah ? .4 : .3);
  const kenar = new THREE.Color().setHSL(hsl.h, Math.min(.5, hsl.s * .7), siyah ? .16 : .1);
  const tuval = document.createElement('canvas');
  tuval.width = BOYUT;
  tuval.height = BOYUT;
  const c = tuval.getContext('2d');
  const g = c.createRadialGradient(BOYUT * .5, BOYUT * .42, 10, BOYUT * .5, BOYUT * .5, BOYUT * .72);
  g.addColorStop(0, '#' + orta.getHexString());
  g.addColorStop(1, '#' + kenar.getHexString());
  c.fillStyle = g;
  c.fillRect(0, 0, BOYUT, BOYUT);
  const doku = new THREE.CanvasTexture(tuval);
  doku.colorSpace = THREE.SRGBColorSpace;
  return doku;
}

export function portreleriUret(ajanlar, { tur, renk }) {
  const sonuc = new Map();
  let r;
  try {
    r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch {
    return sonuc; // WebGL yoksa baş harf rozetleri kalır
  }
  r.setPixelRatio(1);
  r.setSize(BOYUT, BOYUT, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;

  const sahne = new THREE.Scene();
  sahne.add(new THREE.HemisphereLight('#cfe0ff', '#18223a', 1.0));
  const gunes = new THREE.DirectionalLight('#fff4e6', 2.6);
  gunes.position.set(-2, 3, 3);
  sahne.add(gunes);
  const dolgu = new THREE.DirectionalLight('#7fb8ff', .6);
  dolgu.position.set(3, 1.5, -2);
  sahne.add(dolgu);
  const kamera = new THREE.PerspectiveCamera(26, 1, .05, 20);
  const merkez = new THREE.Vector3();

  ajanlar.forEach(a => {
    const karakterTuru = tur(a);
    const k = karakterOlustur({ tur: karakterTuru, ajanId: a.id });
    sahne.add(k.group);
    k.setDurum('calisiyor');
    k.setPoz({ ad: 'sakin' }, { aninda: true });
    k.update(1 / 60);
    // baş-omuz çerçevesi: kask merkezinin biraz altı
    merkez.copy(k.basUstu);
    // Arayüzcü: uzun cam baş, yaka ve omuz düğmesi birlikte kadrajda.
    const arayuzcu = karakterTuru === 'arayuzcu';
    merkez.y -= karakterTuru === 'muhendis' ? .45 : arayuzcu ? .47 : .32;
    if (karakterTuru === 'muhendis') merkez.x -= .1;
    const aci = .55;
    const uzaklik = karakterTuru === 'muhendis' ? 2.1 : arayuzcu ? 2.35 : 1.9;
    kamera.position.set(merkez.x + Math.sin(aci) * uzaklik, merkez.y + .25, merkez.z + Math.cos(aci) * uzaklik);
    kamera.lookAt(merkez);
    const zemin = zeminDokusu(renk(a), karakterTuru === 'siyah');
    dolgu.intensity = karakterTuru === 'siyah' ? .85 : .6;
    sahne.background = zemin;
    r.render(sahne, kamera);
    sonuc.set(a.id, r.domElement.toDataURL('image/jpeg', .9));
    sahne.remove(k.group);
    zemin.dispose();
  });
  r.dispose();
  r.forceContextLoss();
  return sonuc;
}
