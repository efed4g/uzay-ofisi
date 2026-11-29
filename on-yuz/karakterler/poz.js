// Ajan Ofisi · özel pozlar: tıklanan karakter kendi jestine geçer, kamera yaklaşır, istasyon HUD altyazısı çıkar
// pozBul(ajanId, odaId) → null | { yazi, poz, sahne?, anim?, kam, hedef }   (kam/hedef karakter-yerel)
// pozKur({ kameraGit, controls, iptal }) → { oynat(ajan, { bitince, tut, aninda }), kapat(), aktif() }
// Akış ve süreler eski meme.js ile aynıdır. Bu turda pozlara dekor eklenmez (holo dekorlar sonraki turda).
import * as THREE from 'three';

// 26° görüşte baş, gövde ve kalkmış el için yaklaşık 1.55 birim düşey alan.
// Bütün kameralar masa/holo önünde ve yüksekliğinin üstünde; ölçek üst gruptan gelir.
const YAKIN = { kam: [.55, 1.5, 3.5], hedef: [0, .62, .16] };

const POZLAR = {
  ceo: {
    yazi: 'EVET PATRON, HALLEDİYORUM',
    poz: { ad: 'telsiz', konus: true },
    kam: [-.55, 1.5, 3.5],
    hedef: [-.04, .62, .16],
  },
  tasarimci: {
    yazi: 'BİR REVİZE DAHA MI?',
    poz: { ad: 'omuz-silk' },
    ...YAKIN,
  },
  temizlikci: {
    yazi: 'YER AÇIYORUM',
    poz: { ad: 'tasi' },
    ...YAKIN,
  },
  'blog-yazari': 'okur',
  editor: 'okur',
  okur: {
    yazi: 'OKURLAR SENİ SEVİYOR',
    poz: { ad: 'el-salla' },
    kam: [.65, 1.5, 3.5],
    hedef: [.04, .62, .16],
  },
  'sosyal-yazar': {
    yazi: 'GÜNDEMDE NE VAR',
    poz: { ad: 'yan-bak', yaz: true },
    kam: [.6, 1.4, 3.3],
    hedef: [0, .60, .14],
  },
  posta: {
    yazi: 'GELEN KUTUSU: 999+',
    poz: { ad: 'hizli-yaz', yaz: true, yazHiz: 17 },
    kam: [1.05, 1.5, 3.2],
    hedef: [0, .60, .16],
  },
  'kod-inceleyici': 'hata',
  'test-yazari': 'hata',
  hata: {
    yazi: 'BU SATIRDA BUG VAR',
    poz: { ad: 'isaret' },
    kam: [1.1, 1.4, 3.2],
    hedef: [.04, .60, .18],
  },
  arastirma: {
    yazi: 'KAYNAK ARIYORUM',
    poz: { ad: 'ufka-bak' },
    ...YAKIN,
  },
  'gun-sonu': {
    yazi: 'BUGÜN NE YAPTIK',
    poz: { ad: 'liste' },
    ...YAKIN,
  },
  gelistirici: {
    yazi: 'DEPLOY ETTİM BİLE',
    poz: { ad: 'yaslan' },
    ...YAKIN,
  },
  veri: {
    yazi: 'ANLAMADIM',
    poz: { ad: 'kafa-kasi' },
    ...YAKIN,
  },
  bekci: {
    yazi: 'BU DOSYA İÇERİ GİREMEZ',
    poz: { ad: 'dur', kontur: '#4dff9a' },
    // Bekçi ön kapıda: sol çaprazdan bak, kamerayı oda içinde tut.
    kam: [-2.35, 1.5, 2.15],
    hedef: [0, .60, .16],
  },
};

// kimlikte poz yoksa odasının pozu oynar
const ODA_POZ = {
  yazi: 'okur',
  kod: 'hata',
  tasarim: 'tasarimci',
  sosyal: 'sosyal-yazar',
  arastirma: 'arastirma',
  'gun-sonu': 'gun-sonu',
  atolye: 'gelistirici',
  bakim: 'bekci',
  posta: 'posta',
  veri: 'veri',
  ceo: 'ceo',
};

export function pozBul(ajanId, odaId) {
  let p = POZLAR[ajanId] ?? ODA_POZ[odaId];
  while (typeof p === 'string') p = POZLAR[p];
  return p || null;
}

/* ---------- istasyon HUD altyazısı ---------- */
function yaziKur() {
  if (!document.getElementById('pozStil')) {
    const stil = document.createElement('style');
    stil.id = 'pozStil';
    stil.textContent = `#pozYazi{position:fixed;left:50%;bottom:9vh;transform:translate(-50%,14px);z-index:60;pointer-events:none;
      font:600 clamp(20px,3vw,42px)/1.15 'Space Grotesk',system-ui,sans-serif;color:#eaf6ff;letter-spacing:.06em;text-transform:uppercase;
      text-shadow:0 0 .35em rgba(98,214,255,.55),0 0 .08em rgba(98,214,255,.8),0 .06em .2em rgba(0,0,0,.5);text-align:center;max-width:92vw;
      opacity:0;transition:opacity .25s ease,transform .35s cubic-bezier(.2,1.2,.4,1)}
      body.poz-acik #etiketler{opacity:0;transition:opacity .2s}
      #pozYazi.acik{opacity:1;transform:translate(-50%,0)}`;
    document.head.append(stil);
  }
  let d = document.getElementById('pozYazi');
  if (!d) {
    d = document.createElement('div');
    d.id = 'pozYazi';
    document.body.append(d);
  }
  return d;
}

/* ---------- oynatıcı ---------- */
export function pozKur({ kameraGit, controls, iptal }) {
  let aktif = null;
  let sinirZaman = 0;
  // yakın plan için OrbitControls sınırlarını geçici gevşet
  const sinir = controls ? { min: controls.minDistance, pol: controls.maxPolarAngle } : null;
  const gevset = () => {
    if (!sinir) return;
    clearTimeout(sinirZaman);
    controls.minDistance = 1.5;
    controls.maxPolarAngle = 1.5;
  };
  const geriAl = () => {
    if (!sinir) return;
    clearTimeout(sinirZaman);
    sinirZaman = setTimeout(() => {
      controls.minDistance = sinir.min;
      controls.maxPolarAngle = sinir.pol;
    }, 1400);
  };
  const yazi = yaziKur();

  function kapat() {
    if (!aktif) return null;
    const a = aktif;
    aktif = null;
    a.zamanlar.forEach(clearTimeout);
    cancelAnimationFrame(a.raf);
    a.karakter.setPoz(null);
    a.karakter.setKontur(null);
    a.sok.forEach(x => x.parent?.remove(x));
    a.dekor.parent?.remove(a.dekor);
    a.ajan.pozAktif = false;
    yazi.classList.remove('acik');
    document.body.classList.remove('poz-acik');
    geriAl();
    return a.ajan;
  }

  function oynat(ajan, { bitince, tut = false, aninda = false } = {}) {
    kapat();
    const karakter = ajan.karakter;
    const p = pozBul(ajan.id, ajan.oda);
    if (!karakter || !p) {
      bitince?.();
      return false;
    }
    const dekor = new THREE.Group();
    karakter.group.add(dekor);
    const veri = {};
    p.sahne?.(dekor, veri, karakter);
    const uyuyordu = karakter.durum === 'uyuyor';
    karakter.setPoz(p.poz, { aninda });
    if (p.poz.kontur) karakter.setKontur(p.poz.kontur);
    karakter.group.updateMatrixWorld(true);
    const konum = karakter.group.localToWorld(new THREE.Vector3(...p.kam));
    const hedef = karakter.group.localToWorld(new THREE.Vector3(...p.hedef));
    gevset();
    kameraGit(konum, hedef, 1.0, aninda);
    ajan.pozAktif = true;
    document.body.classList.add('poz-acik');
    const a = { ajan, karakter, dekor, sok: veri.sok || [], zamanlar: [], raf: 0 };
    aktif = a;
    const t0 = performance.now();
    const dongu = () => {
      if (aktif !== a) return;
      p.anim?.((performance.now() - t0) / 1000, veri);
      a.raf = requestAnimationFrame(dongu);
    };
    dongu();
    const yaziGecikme = (uyuyordu && !aninda ? 1100 : 0) + 650;
    a.zamanlar.push(setTimeout(() => {
      yazi.textContent = p.yazi;
      yazi.classList.add('acik');
    }, yaziGecikme));
    if (!tut) {
      a.zamanlar.push(setTimeout(() => {
        kapat();
        bitince?.();
      }, yaziGecikme + 3000));
    }
    return true;
  }

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && aktif) {
      const a = kapat();
      iptal?.(a);
    }
  });
  return { oynat, kapat, aktif: () => !!aktif };
}
