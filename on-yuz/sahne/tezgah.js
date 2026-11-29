// Ekip tezgâhı: bitişik iki masanın ortak parçaları ve her masa/tezgâh için kablo omurgası.
// calismaIstasyonu `ic` seçeneğiyle kendi pedini ve iç ayağını atlar; ortak parçaları burada kurarız.
// Parçalar oda başına malzemeye göre tek mesh'te birleşir; oda.grup altında, oda-yerel koordinattadır.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RENK, istasyonMat } from '../istasyon.js';
import { IST_OLCEK } from '../yerlesim.js';

const ZEMIN = .1;                 // istasyon grubunun zemin kotu
const KORUNAN_ODA = 'arastirma';  // Araştırma odasına dokunulmaz

// Kutu geometrisi: köşe yuvarlağı kutu boyutuna göre kırpılır; konuma taşınmış olarak döner.
function kutuGeometri(w, h, d, r, x, y, z) {
  const yaricap = Math.max(.001, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001));
  const geo = new RoundedBoxGeometry(w, h, d, 2, yaricap);
  geo.translate(x, y, z);
  return geo;
}

export function tezgahlariKur(ODALAR, AJANLAR) {
  const sonuc = { tezgah: 0, kablo: 0, mesh: 0 };
  const grafit = istasyonMat(RENK.grafit, { roughness: .38, metalness: .4 });
  const derz = istasyonMat(RENK.panelGolge);
  const alt = istasyonMat('#596575');
  for (const oda of ODALAR) {
    if (oda.cam || oda.id === KORUNAN_ODA || !oda.grup) continue;
    const sira = AJANLAR.filter((a) => a.oda === oda.id && !a.ayak).sort((p, q) => p.x - q.x);
    if (!sira.length) continue;
    const vurgu = oda.vurgu;
    const ustPed = istasyonMat(vurgu, { emissive: vurgu, emissiveIntensity: .3 });
    const kapak = istasyonMat(vurgu, { emissive: vurgu, emissiveIntensity: .5 });
    const yigin = new Map();   // malzeme|gölge → { malzeme, golge, geo[] }
    const ekle = (malzeme, golge, geo) => {
      const anahtar = malzeme.uuid + '|' + golge;
      if (!yigin.has(anahtar)) yigin.set(anahtar, { malzeme, golge, geo: [] });
      yigin.get(anahtar).geo.push(geo);
    };
    const duvarZ = -oda.d / 2 + .24 + .035;
    // Tezgâh = soldaki üyenin iç yanı 'sag', sağdakinin 'sol' (yerlesim.js tezgahKomsulari).
    const tezgahlar = [];
    for (let i = 0; i < sira.length; i++) {
      const a = sira[i];
      const b = sira[i + 1];
      if (a.tezgahYan === 'sag' && b?.tezgahYan === 'sol') {
        tezgahlar.push([a, b]);
        i++;
      } else tezgahlar.push([a]);
    }
    for (const tez of tezgahlar) {
      const ikili = tez.length === 2;
      const lz = tez[0].lz ?? -oda.d / 2 + 2.15;   // elle yerleşen masanın kendi sırası olabilir
      const masaZ = lz + .9 * IST_OLCEK;
      const orta = ikili ? (tez[0].x + tez[1].x) / 2 : tez[0].x;
      if (ikili) {
        // Ortak ped: üst kutu oda vurgusu, alt kutu gri; iki masanın ayrı pedinin yerini alır.
        const gen = tez[1].x - tez[0].x + 2.04 * IST_OLCEK;
        const pedZ = lz + .35 * IST_OLCEK;
        ekle(ustPed, false, kutuGeometri(gen, .03 * IST_OLCEK, 2.4 * IST_OLCEK, .03, orta, ZEMIN + .015 * IST_OLCEK, pedZ));
        ekle(alt, false, kutuGeometri(gen - .05 * IST_OLCEK, .04 * IST_OLCEK, 2.4 * IST_OLCEK - .05 * IST_OLCEK, .03, orta, ZEMIN + .02 * IST_OLCEK, pedZ));
        // Orta taşıyıcı: iki iç ayağın yerine tek ayak.
        ekle(grafit, true, kutuGeometri(.2, .72 * IST_OLCEK, .8 * IST_OLCEK, .03, orta, ZEMIN + .41 * IST_OLCEK, lz + .9 * IST_OLCEK));
        // Tabla birleşim kapağı: oda renginde ince şerit.
        ekle(kapak, false, kutuGeometri(.07, .012, .9 * IST_OLCEK - .08, .004, orta, ZEMIN + .865 * IST_OLCEK, masaZ));
        sonuc.tezgah++;
      }
      // Kablo omurgası: duvarda dikey kanal, zeminde duvardan masa arkasına yassı kapak.
      const x = ikili ? orta : tez[0].x + .72;
      if (Math.abs(x) > oda.w / 2 - 1.1) continue;   // pahlı köşeye denk gelen kanal konmaz
      const ekranAlt = 1.345;
      ekle(grafit, false, kutuGeometri(.1, ekranAlt - .11, .06, .02, x, .11 + (ekranAlt - .11) / 2, duvarZ));
      const z1 = masaZ - .45 * IST_OLCEK;
      ekle(derz, false, kutuGeometri(.2, .03, z1 - duvarZ, .012, x, .125, (duvarZ + z1) / 2));
      sonuc.kablo++;
    }
    for (const { malzeme, golge, geo } of yigin.values()) {
      const birlesik = geo.length > 1 ? mergeGeometries(geo, false) : geo[0];
      if (geo.length > 1) geo.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(birlesik, malzeme);
      mesh.name = 'Tezgâh parçaları';
      mesh.castShadow = golge;
      mesh.receiveShadow = true;
      oda.grup.add(mesh);
      sonuc.mesh++;
    }
  }
  return sonuc;
}
