// Ajan/oda paneli (sağdan açılır) ve üst sekmeler (Odalar, Hafıza, Maliyet). Metinler textContent ile basılır.
// Durum ve işlevler index.html'den `panellerBagla` ile bir kez verilir (AJANLAR/ODALAR başlangıçta kurulur, sonra değişmez).
import { pozBul } from './karakterler/poz.js';
import { $, el, kisa, kisaSayi, getJSON, postJSON, eylemYaz, terminalEylem, temizMetin, saatYazi } from './yardimci.js';

let SES, ajanBul, odaBul, AJANLAR, ODALAR, avatar, tokenAl, uykuMetni, gecenSn, terminaller;
let gorevVer, ceoyaSor, odaVurgu, odayaGit, DEMO, sayacAl, demoVeriAl, tost, isYolda;
export function panellerBagla(baglam) {
  ({ SES, ajanBul, odaBul, AJANLAR, ODALAR, avatar, tokenAl, uykuMetni, gecenSn, terminaller,
    gorevVer, ceoyaSor, odaVurgu, odayaGit, DEMO, sayacAl, demoVeriAl, tost, isYolda } = baglam);
  document.querySelectorAll('#sekmeler button').forEach(b => { b.onclick = () => { SES.tik(); sekmeAc(b.dataset.sekme); }; b.onmouseenter = () => SES.uzerinde(); });
  ustBarBagla();
}

/* ---------- token kartı ---------- */
function tokenKarti(id) {
  const t = tokenAl(id), a = ajanBul(id);
  const kart = el('div', 'token-kart');
  const ust = el('div', 'tk-ust'); ust.append(el('span', null, 'Bugün'));
  if (a && a.durum !== 'uyku' && a.durum !== 'bitti') ust.append(el('i', null, '● canlı artıyor'));
  const sayi = el('div', 'tk-sayi', kisaSayi(t.toplam)); sayi.append(el('small', null, 'token'));
  const ince = el('div', 'tk-ince');
  const okunan = el('abbr', null, 'önbellekten okunan ' + kisaSayi(t.onbellek_okuma));
  okunan.title = 'Önbellekten okunan token tekrar okunan bağlam; yeni işlenen değil.';
  ince.append('girdi ' + kisaSayi(t.girdi) + ' · çıktı ' + kisaSayi(t.cikti) + ' · ', okunan, ' · önbelleğe yazılan ' + kisaSayi(t.onbellek_yazma));
  kart.title = 'Önbellekten okunan token tekrar okunan bağlam; yeni işlenen değil.';
  kart.append(ust, sayi, ince, el('div', 'tk-ince', 'ofis ' + kisaSayi(t.ofis_toplam) + ' · terminal ' + kisaSayi(t.terminal_toplam)));
  return kart;
}

/* ---------- model adları ---------- */
const MODEL_ADI = { haiku:'Haiku 5.5', sonnet:'Sonnet 5.5', opus:'Opus 5.5', fable:'Fable 5.1' };  // haiku: CLI 2.1.303 init satırında claude-haiku-5-5
function modelAdi(m) {
  if (!m) return '';
  if (MODEL_ADI[m]) return MODEL_ADI[m];
  const e = String(m).match(/claude-(opus|sonnet|haiku|fable)-(\d+)-(\d+)/);
  return e ? e[1][0].toUpperCase() + e[1].slice(1) + ' ' + e[2] + '.' + e[3] : String(m);
}
// Ofis koşusu etkin modelle çalışır (panelden seçilen, yoksa ajanlar.json'daki); terminal oturumu senin açtığın modelle (transkriptten okunur).
function modelSatiri(a) {
  const ofis = modelAdi(a.etkin_model || a.model);
  const term = [...new Set([...terminaller.values()].filter(t => t.ajan === a.id && t.model).map(t => modelAdi(t.model)))];
  return term.length ? `Ofis koşusu: ${ofis} · Terminal: ${term.join(', ')}` : ofis;
}

/* ---------- ajan / oda paneli ---------- */
const panel = $('panel');
let panelAjan = null, panelOda = null;
/* Aşama 5b: /api/ajanlar'dan gelen site klasörleri ve Codex günlük sayacı (index.html açılışta verir; kullanım yenilenince tazelenir) */
let siteListesi = [], codexOzet = null;
const secilenSite = {};   // ajan kimliği -> son seçilen site (panel yeniden açılınca hatırlanır)
export function ajanlarVerisi(v) {
  siteListesi = Array.isArray(v?.siteler) ? v.siteler.filter(s => typeof s === 'string') : [];
  codexOzet = v?.codex && typeof v.codex === 'object' ? v.codex : null;
}
const codexMetni = () => 'Codex: ölçülemiyor · bugün ' + (codexOzet?.bugun ?? '—') + '/' + (codexOzet?.gunluk_sinir ?? '—') + ' iş';
// Açık panelin ajanı (yoksa null): etiketler odaktaki uyuyan ajanın satırını açar.
export const panelAjanId = () => panelAjan;
export function panelKapat() { panel.classList.remove('acik'); panelAjan = panelOda = null; odaVurgu(null); }
function durumMetni(a) {
  if (a.durum === 'uyku') { const m = uykuMetni(a); return m[0].toUpperCase() + m.slice(1); }
  if (a.durum === 'bitti') return '✓ Bitti · ' + (a.sonSure ?? '?') + ' sn';
  if (a.durum === 'bekliyor') return 'İş yolda…';
  if (a.durum === 'dusunuyor') return 'Düşünüyor…';
  return (a.eylem || 'Çalışıyor') + ' · ' + gecenSn(a) + ' sn';
}
function durumRozet(a) {
  const d = el('span', 'durum' + (a.durum === 'uyku' ? '' : ' calisiyor'));
  d.append(el('span', 'nokta'), document.createTextNode(durumMetni(a)));
  return d;
}
export function ajanPaneli(a) {
  panelAjan = a.id; panelOda = a.oda;
  const oda = odaBul(a.oda);
  const kapat = el('button', 'kapat', '×'); kapat.onclick = () => { SES.tik(); panelKapat(); };
  const satirlar = el('div', 'satirlar');
  [['Görev', a.aciklama], ['Model', modelSatiri(a)], ['Ne zaman', a.ne_zaman_metin]].forEach(([k, v]) => { const s = el('div', 'satir'); s.append(el('span', null, k), el('span', k === 'Model' ? 'model-deger' : null, v || '—')); satirlar.append(s); });
  if (a.motor === 'codex') satirlar.append(el('div', 'motor-satir', 'Motor: Codex (ChatGPT) · kullanım ölçülemiyor'));
  const baslik = el('div', 'portre-bas'); const bm = el('div');
  bm.append(el('div', 'oda-etiket', oda.ad), el('h2', null, a.ad));
  const yazi = pozBul(a.id, a.oda)?.yazi; if (yazi) bm.append(el('div', 'poz-alt', yazi));
  baslik.append(avatar(a.id, 'buyuk'), bm);
  const ceo = a.id === 'ceo';
  // CEO panelinde sohbet ve soru kutusu üstte durur (Aşama 4); diğer ajanlarda düzen aynı
  const parcalar = ceo ? [kapat, baslik, durumRozet(a), sohbetBolumu(), ...ceoSorParcalari(), fikirBolumu(), tokenKarti(a.id), satirlar, modelBolumu(a)]
    : [kapat, baslik, tokenKarti(a.id), durumRozet(a), satirlar, modelBolumu(a)];
  if (!ceo) parcalar.push(el('h3', null, 'Şu an'), canliListe(a));
  if (oda.not) parcalar.push(el('div', 'not', oda.not));
  if (!ceo) parcalar.push(el('h3', null, 'Bağlı araçlar'), aracCipleri(a.izinli_araclar, a.motor === 'codex'));
  if (a.sonOzet) parcalar.push(el('h3', null, 'Son iş'), el('div', 'not', a.sonOzet));
  if (!ceo) {
    const form = el('form', 'yaz'); form.autocomplete = 'off';
    const inp = el('input'); inp.maxLength = 600;
    const gon = el('button', 'gonder', 'Ver'); gon.type = 'submit';
    form.append(inp, gon);
    const ultra = DEMO ? null : ultracodeKutusu(a);   // demo'da yok; yalnız bu panelin bir sonraki işi için
    const siteSec = DEMO ? null : siteSecici(a);      // demo'da yok (istek atılmaz)
    const rehber = !DEMO && a.skills?.length ? rehberSecici(a.skills, siteSec.sec) : null;
    const baslat = async govde => {
      const site = siteSec?.sec.value || '';
      if (siteSec && a.site_gerekli && !site) {
        tost('Bu ajan Codex ile çalışır: önce siteyi seç.');
        siteSec.sec.focus();
        return false;
      }
      const tam = site ? { ...govde, site } : govde;
      if (rehber?.sec.value) tam.skills = [rehber.sec.value];
      if (ultra) return ultracodeyleBaslat(a, tam, ultra.kutu);
      gorevVer(a.id, tam);
      return true;
    };
    const hazir = el('div', 'hazir');
    (a.hazir_gorevler || []).forEach(g => {
      const btn = el('button', null, g.etiket);
      btn.onmouseenter = () => SES.uzerinde();
      btn.onclick = () => baslat({ etiket:g.etiket });
      hazir.append(btn);
    });
    inp.placeholder = 'Görev yaz…';
    form.onsubmit = async e => { e.preventDefault(); const v = inp.value.trim().slice(0, 600); if (v && await baslat({ prompt:v })) inp.value = ''; };
    if (siteSec) parcalar.push(siteSec.kok);
    if (rehber) parcalar.push(rehber.kok);
    parcalar.push(el('h3', null, 'Hazır görevler'), hazir, el('h3', null, 'Görev ver'), form);
    if (ultra) parcalar.push(ultra.kok);
    if (!DEMO) parcalar.push(talimatBolumu(a));
  }
  panel.replaceChildren(...parcalar);
  panel.classList.add('acik');
  if (ceo) { sohbetOnayAcik = false; sohbetYukle(); fikirYukle(); const liste = panel.querySelector('.sohbet-liste'); if (liste) liste.scrollTop = liste.scrollHeight; }   // açılınca sohbet tazelenir, en alta iner
}
/* görev alanındaki site seçici: hem hazır görevler hem serbest metin için; Codex ajanında zorunlu */
function siteSecici(a) {
  const kok = el('label', 'site-secici'), sec = el('select');
  const bos = el('option', null, '');
  bos.value = '';
  sec.append(bos);
  siteListesi.forEach(s => {
    const o = el('option', null, s);
    o.value = s;
    sec.append(o);
  });
  if (secilenSite[a.id] && siteListesi.includes(secilenSite[a.id])) sec.value = secilenSite[a.id];
  sec.onchange = () => { secilenSite[a.id] = sec.value; };
  kok.append(el('span', null, a.site_gerekli ? 'Site (zorunlu)' : 'Site (isteğe bağlı · aynı siteye iki ajan yazmasın)'), sec);
  if (!siteListesi.length) {
    sec.disabled = true;
    kok.append(el('small', null, 'projeler/ altında site klasörü yok'));
  }
  return { kok, sec };
}

function rehberSecici(skills, siteSec) {
  const kok = el('label', 'site-secici'), sec = el('select');
  kok.append(el('span', null, 'Görev rehberi'), sec);
  function yenile() {
    const onceki = sec.value;
    const bos = el('option', null, 'Rehbersiz');
    bos.value = '';
    sec.replaceChildren(bos);
    for (const skill of skills) {
      if (skill.siteler && !skill.siteler.includes(siteSec.value)) continue;
      const secenek = el('option', null, skill.ad);
      secenek.value = skill.id;
      secenek.title = skill.kullanim;
      sec.append(secenek);
    }
    sec.value = Array.from(sec.options).some(o => o.value === onceki) ? onceki : '';
    kok.hidden = sec.options.length === 1;
  }
  siteSec.addEventListener('change', yenile);
  yenile();
  return { kok, sec };
}
/* panel "Talimat": ajan-dosyalari/<ajan>/talimat.md; her ofis koşusunda görevin başına eklenir. Açılınca yüklenir, metin textarea'da kalır. */
function talimatBolumu(a) {
  const kutu = el('details', 'talimat');
  const alan = el('textarea'); alan.rows = 9; alan.spellcheck = false; alan.disabled = true;
  alan.placeholder = 'Bu rol için kalıcı kurallar. Her ofis koşusunda görevin başına eklenir.';
  const bilgi = el('small', null, 'ajan-dosyalari/' + a.id + '/talimat.md');
  const kaydet = el('button', 'gonder', 'Kaydet'); kaydet.type = 'button'; kaydet.disabled = true;
  const alt = el('div', 'talimat-alt'); alt.append(bilgi, kaydet);
  kutu.append(el('summary', null, 'Talimat'), alan, alt);
  let maks = 5000, yuklendi = false;
  const say = (ek = '') => { bilgi.textContent = alan.value.length + ' / ' + maks + ' karakter' + ek; };
  kutu.addEventListener('toggle', async () => {
    if (!kutu.open || yuklendi) return;
    bilgi.textContent = 'yükleniyor…';
    try {
      const v = await getJSON('/api/talimat?ajan=' + encodeURIComponent(a.id));
      yuklendi = true;
      maks = v.maks || maks; alan.maxLength = maks; alan.value = v.metin || '';
      if (v.fazla) { bilgi.textContent = 'Dosya ' + maks + ' karakterden uzun; ' + v.dosya + ' dosyasını VS Code’dan düzenle.'; return; }
      alan.disabled = false; kaydet.disabled = false; say();
    } catch { bilgi.textContent = 'Talimat alınamadı.'; }
  });
  alan.oninput = () => say(' · kaydedilmedi');
  kaydet.onclick = async () => {
    SES.tik(); kaydet.disabled = true; bilgi.textContent = 'kaydediliyor…';
    try {
      const { durum, veri } = await postJSON('/api/talimat', { ajan:a.id, metin:alan.value });
      say(durum === 200 ? ' · ✓ kaydedildi, sonraki koşuda geçerli' : ' · kaydedilemedi: ' + (veri.hata || durum));
    } catch { say(' · kaydedilemedi: sunucuya ulaşılamadı'); }
    kaydet.disabled = false;
  };
  return kutu;
}
/* panel "Şu an": bu ajana bağlı açık oturumlar ve her birinin alt-ajanları (görev başlığı, tür, model, son araç) */
function oturumAdi(t) { return t.pencere_adi && !/^claude(\.exe)?$/.test(t.pencere_adi) ? t.pencere_adi : t.oturum_adi; }
function canliListe(a) {
  const kok = el('div', 'canli-liste');
  const liste = [...terminaller.values()].filter(t => t.ajan === a.id);
  liste.forEach(t => {
    const kutu = el('div', 'oturum');
    const ust = el('div', 'ust' + (t.durum === 'calisiyor' ? ' calisiyor' : ''));
    ust.append(el('span', 'nokta'), el('span', null, oturumAdi(t)));
    kutu.append(ust, el('small', null, [t.durum === 'calisiyor' ? terminalEylem(t) : 'Bekliyor', modelAdi(t.model)].filter(Boolean).join(' · ')));
    (t.alt_ajanlar || []).forEach(x => {
      const satir = el('div', 'alt' + (x.durum === 'calisiyor' ? ' calisiyor' : ''));
      const yazi = el('div');
      const eylem = x.durum === 'calisiyor' ? (x.son_arac ? eylemYaz(x.son_arac, x.son_hedef).simdi : 'çalışıyor') : 'Bitti';
      yazi.append(el('span', null, '↳ ' + (x.gorev || x.tur)), el('small', null, [x.tur, modelAdi(x.model), eylem].filter(Boolean).join(' · ')));
      satir.append(el('span', 'nokta'), yazi);
      kutu.append(satir);
    });
    kok.append(kutu);
  });
  if (!liste.length) kok.append(el('div', 'bos', a.durum === 'uyku' ? 'Açık terminal oturumu yok.' : 'Ofis koşusu: ' + durumMetni(a)));
  return kok;
}
/* izinli araçları insan diline çevir. Yol kısıtlı kural (Read(//c/…/projeler/**)) klasör adıyla gösterilir; `cd` çip olmaz. */
const klasorAdi = x => (/\/([^/*]+)\/\*\*\)$/.exec(x) || [])[1];
const yolluAd = ad => x => ad + (klasorAdi(x) ? ' (' + klasorAdi(x) + '/)' : ' (sınırlı)');
const ARAC_AD = [[/^Read$/, 'Dosya okuma'], [/^Read\(/, yolluAd('Dosya okuma')], [/^Glob$/, 'Dosya bulma'], [/^Grep$/, 'Arama'], [/^WebSearch$/, 'Web arama'], [/^WebFetch$/, 'Sayfa okuma'],
  [/^Write$|^Edit$/, 'Dosya yazma'], [/^Edit\(.*(PLAN|DESIGN|CLAUDE)\.md\)$/, 'Plan dosyaları yazma'], [/^Edit\(.*(test|spec|conftest)/i, 'Test dosyası yazma'],
  [/^(Write|Edit)\(/, yolluAd('Dosya yazma')], [/^Bash\(git /, 'Git (salt okuma)'], [/^Bash\(cd:/, null],
  [/^Bash\((npm (test|run test)|node --test|npx (vitest|jest|playwright)|python -m (pytest|unittest)|pytest)/, 'Test çalıştırma'],
  [/^Bash\(npm (install|ci)/, 'Paket kurma (npm)'], [/^Bash\((npm|node|npx|python)/, 'Kod çalıştırma'], [/^Bash\((du|df|ls|find):/, 'Disk ölçümü'],
  [/^Bash\((codesign|spctl):/, 'İmza kontrolü'], [/^Bash\((xattr|shasum|file|mdls)/, 'Dosya denetimi'], [/^Bash\(launchctl/, 'Başlangıç öğeleri'],
  [/^Bash\(lsof/, 'Açık portlar'], [/^Bash\(plutil/, 'Plist okuma'], [/^Bash/, 'Komut'], [/^Task$|^Agent$/, 'Alt-ajan']];
function aracCipleri(araclar, codex = false) {
  const ad = x => { const e = ARAC_AD.find(([re]) => re.test(x)); return !e ? x : typeof e[1] === 'function' ? e[1](x) : e[1]; };
  const adlar = [...new Set((araclar || []).map(ad).filter(Boolean))];
  const kok = el('div', 'cipler');
  // Aşama 5b: Codex'te araç listesi yok; kum havuzunda yalnız seçilen sitede okur, yazar, komut çalıştırır
  if (codex) kok.append(el('span', 'cip', 'Codex: yalnız seçilen sitede okur/yazar (ağ kapalı)'));
  adlar.forEach(a => kok.append(el('span', 'cip', a)));
  if (!adlar.length && !codex) kok.append(el('span', 'cip', 'araç yok (yalnız düşünür)'));
  return kok;
}
function odaIstatistik(oda) {
  const sayac = sayacAl();
  const idler = new Set(AJANLAR.filter(a => a.oda === oda.id).map(a => a.id));
  const kosular = (sayac.kosular || []).filter(k => idler.has(k.ajan));
  const sureler = kosular.map(k => k.sure_sn).filter(s => typeof s === 'number');
  const ort = sureler.length ? Math.round(sureler.reduce((t, s) => t + s, 0) / sureler.length) + ' sn' : '—';
  const calisan = AJANLAR.filter(a => idler.has(a.id) && a.durum !== 'uyku' && a.durum !== 'bitti').length;
  const kok = el('div', 'mini-sayilar');
  const odaToken = [...idler].reduce((t, id) => t + tokenAl(id).toplam, 0);
  [[kosular.length, 'Bugün iş'], [calisan, 'Çalışıyor'], [ort, 'Ort. süre'], [kisaSayi(odaToken), 'Bugün token']].forEach(([b, s]) => { const d = el('div'); d.append(el('b', null, String(b)), el('span', null, s)); kok.append(d); });
  return kok;
}
function yeteneklerListesi(oda) {
  const kok = el('div', 'yetenekler');
  AJANLAR.filter(a => a.oda === oda.id).forEach(a => (a.hazir_gorevler || []).forEach(g => {
    const calisiyor = a.durum === 'calisiyor' && a.is === g.etiket;
    const b = el('button', 'yetenek' + (calisiyor ? ' aktif' : ''));
    const ust = el('div'); ust.append(el('span', null, g.etiket), el('small', null, a.ad));
    b.append(ust);
    if (calisiyor) { const bar = el('div', 'ycubuk'); bar.append(el('i')); b.append(bar); }
    b.onmouseenter = () => SES.uzerinde();
    // Codex ajanı site ister: düğme işi göndermez, site seçicili ajan panelini açar
    b.onclick = () => (a.site_gerekli ? ajanPaneli(a) : gorevVer(a.id, { etiket:g.etiket }));
    kok.append(b);
  }));
  if (!kok.children.length) kok.append(el('div', 'bos', 'Bu odada hazır görev yok; CEO’ya anlat.'));
  return kok;
}
export function odaPaneli(oda) {
  panelAjan = null; panelOda = oda.id;
  const kapat = el('button', 'kapat', '×'); kapat.onclick = () => { SES.tik(); panelKapat(); };
  const liste = el('div', 'ajan-liste');
  AJANLAR.filter(a => a.oda === oda.id).forEach(a => {
    const b = el('button'); const ad = el('span', 'ad-avatar'); ad.append(avatar(a.id, 'orta'), document.createTextNode(a.ad));
    b.append(ad, el('small', null, durumMetni(a)));
    b.onmouseenter = () => SES.uzerinde();
    b.onclick = () => { SES.tik(); ajanPaneli(a); };
    liste.append(b);
  });
  const p = el('p', 'oda-etiket', oda.aciklama); p.style.cssText = 'font-size:13px;line-height:1.45;color:var(--ikincil);margin-bottom:6px';
  const araclar = AJANLAR.filter(a => a.oda === oda.id).flatMap(a => a.izinli_araclar || []);
  const odadaCodex = AJANLAR.some(a => a.oda === oda.id && a.motor === 'codex');
  const parcalar = [kapat, el('div', 'oda-etiket', 'Oda'), el('h2', null, oda.ad), odaIstatistik(oda), p];
  if (oda.not) parcalar.push(el('div', 'not', oda.not));
  parcalar.push(el('h3', null, 'Ajanlar'), liste);
  if (oda.id !== 'ceo') parcalar.push(el('h3', null, 'Bağlı araçlar'), aracCipleri(araclar, odadaCodex), el('h3', null, 'Yetenekler'), yeteneklerListesi(oda));
  panel.replaceChildren(...parcalar);
  panel.classList.add('acik');
}
export function panelYenile() {
  if (!panel.classList.contains('acik')) return;
  if (panelAjan) {
    const a = ajanBul(panelAjan); if (!a) return;
    const d = panel.querySelector('.durum'); if (d) d.replaceWith(durumRozet(a));
    const c = panel.querySelector('.canli-liste'); if (c) c.replaceWith(canliListe(a));
  }
  else if (panelOda) odaPaneli(odaBul(panelOda));
}
// zamanlayıcıdan: açık ajan paneli uyumuyorsa canlı kısımlar tazelenir
export function panelCanliYenile() { if (panelAjan && ajanBul(panelAjan)?.durum !== 'uyku') panelYenile(); }
// token sayacı değişince: ajan panelinde yalnız token kartı, oda panelinde bütün panel yenilenir
export function panelTokenYenile() {
  if (!panel.classList.contains('acik')) return;
  if (panelAjan) { const k = panel.querySelector('.token-kart'); if (k) k.replaceWith(tokenKarti(panelAjan)); }
  else if (panelOda) odaPaneli(odaBul(panelOda));
}

/* ---------- sekmeler ---------- */
let aktifSekme = 'ofis';
const sayfa = $('sayfa');
export async function sekmeAc(ad) {
  aktifSekme = ad;
  document.querySelectorAll('#sekmeler button').forEach(b => b.classList.toggle('secili', b.dataset.sekme === ad));
  if (ad === 'ofis') { sayfa.classList.remove('acik'); return; }
  panelKapat();
  const icerik = ad === 'odalar' ? odalarSayfasi() : ad === 'hafiza' ? await hafizaSayfasi() : maliyetSayfasi();
  if (aktifSekme !== ad) return;
  sayfa.replaceChildren(...icerik); sayfa.classList.add('acik');
}
function odalarSayfasi() {
  const iz = el('div', 'izgara');
  ODALAR.forEach(o => {
    const k = el('div', 'kart');
    const ul = el('ul');
    AJANLAR.filter(a => a.oda === o.id).forEach(a => ul.append(el('li', null, a.ad + ' · ' + durumMetni(a))));
    const git = el('button', 'git', 'Odaya git →');
    git.onclick = () => { SES.tik(); sekmeAc('ofis'); odaVurgu(o.id); odayaGit(o); odaPaneli(o); };
    k.append(el('h4', null, o.ad), el('p', null, o.aciklama), ul, git);
    iz.append(k);
  });
  return [el('h2', null, 'Odalar'), el('p', 'alt', ODALAR.length + ' oda, ' + AJANLAR.length + ' ajan. Her oda iş gelince uyanır.'), iz];
}
async function hafizaSayfasi() {
  let liste = [];
  try { liste = DEMO ? demoVeriAl().hafiza : (await getJSON('/api/hafiza')).hafiza; }
  catch { return [el('h2', null, 'Hafıza'), el('p', 'alt', 'Hafıza listesi alınamadı.')]; }
  const sirali = [...liste].sort((x, y) => String(y.guncelleme).localeCompare(String(x.guncelleme)));
  const iz = el('div', 'izgara');
  sirali.forEach(h => {
    const k = el('div', 'kart');
    const ust = el('div', 'ust'); ust.append(avatar(h.ajan), document.createTextNode('hafiza/' + h.ajan + '.md · ' + h.madde_sayisi + ' madde'));
    const ul = el('ul'); (h.son_maddeler || []).slice().reverse().forEach(m => ul.append(el('li', null, kisa(m, 160))));
    if (!(h.son_maddeler || []).length) ul.append(el('li', null, 'henüz madde yok'));
    k.append(ust, el('h4', null, ajanBul(h.ajan)?.ad || h.ajan), ul);
    iz.append(k);
  });
  const toplam = liste.reduce((t, h) => t + (h.madde_sayisi || 0), 0);
  return [el('h2', null, 'Hafıza'), el('p', 'alt', 'Her ajanın kalıcı hafızası: senin tercih ve revizelerin. Ajan işi bir kez öğrenir, koşu sonunda yeni madde ekler. Toplam ' + toplam + ' madde, son güncellenen önde.'), iz];
}
function maliyetSayfasi() {
  const sayac = sayacAl();
  const k = sayac.kosular || [];
  const token = u => u ? (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) : null;
  const ozet = el('div', 'ozet-sayilar');
  [[sayac.bugun_kosu ?? 0, 'bugünkü ajan koşusu'], [sayac.bugun_ceo ?? 0, 'CEO kararı'], ['0', 'boşta harcanan token'], ['$' + Number(sayac.toplam_maliyet_usd || 0).toFixed(2), 'ölçülen (API liste fiyatı)']]
    .forEach(([b, s]) => { const d = el('div'); d.append(el('b', null, String(b)), el('span', null, s)); ozet.append(d); });
  const tablo = el('table'); const bas = el('tr');
  [['Saat'], ['Ajan'], ['Durum'], ['Süre', 1], ['Token', 1], ['USD', 1]].forEach(([t, s]) => bas.append(el('th', s ? 'sayi' : '', t)));
  tablo.append(bas);
  [...k].reverse().forEach(r => {
    const tr = el('tr');
    const saat = /-(\d{2})(\d{2})\d{2}-/.exec(r.kosu_id || '');
    [[saat ? saat[1] + ':' + saat[2] : '—'], [ajanBul(r.ajan)?.ad || r.ajan], [r.durum === 'basarili' ? 'bitti' : r.durum || '—'],
      [r.sure_sn != null ? Math.round(r.sure_sn) + ' sn' : '—', 1], [token(r.kullanim)?.toLocaleString('tr-TR') ?? '—', 1],
      [typeof r.maliyet_usd === 'number' ? r.maliyet_usd.toFixed(3) : '—', 1]].forEach(([v, s]) => tr.append(el('td', s ? 'sayi' : '', v)));
    tablo.append(tr);
  });
  if (!k.length) { const tr = el('tr'); const td = el('td', null, 'Bugün henüz koşu yok.'); td.colSpan = 6; tr.append(td); tablo.append(tr); }
  return [el('h2', null, 'Maliyet'), el('p', 'alt', sayac.maliyet_notu || 'Ajanlar yalnız iş gelince çalışır; boştayken model çağrısı yok.'), ozet, tablo];
}
// açık sekme buysa yeniden çizilir (ör. sayaç gelince Maliyet)
export function sekmeYenile(ad) { if (aktifSekme === ad) sekmeAc(ad); }

/* ---------- Aşama 1e: model ve düşünme seviyesi, ultracode ----------
   Uçlar: GET /api/secimler · POST /api/secimler {ajan, model?, seviye?} (null = varsayılana dön). Sunucu metinleri yalnız textContent ile basılır.
   ?demo=1'de bu uçlara istek atılmaz: seçiciler "demo" etiketli ve devre dışıdır; ultracode kutusu hiç çıkmaz. */
const MODEL_ETIKET = { opus:'Opus', sonnet:'Sonnet', haiku:'Haiku' };
const SEVIYE_ETIKET = { low:'düşük', medium:'orta', high:'yüksek', xhigh:'çok yüksek', max:'en yüksek' };
const MODELLER_YEDEK = ['opus', 'sonnet', 'haiku'], SEVIYELER_YEDEK = ['low', 'medium', 'high', 'xhigh', 'max'];
const ULTRACODE_YEDEK_UYARI = 'ultracode deneyseldir: paralel alt ajanlarla çalışır ve kullanım payını çok hızlı yiyebilir. Yalnız tek bir iş için, ayrıca onayla.';
let secimTablosu = null;   // son GET /api/secimler yanıtı (uyarı metni ve izinli değerler buradan)
const secimleriAl = async () => (secimTablosu = await getJSON('/api/secimler'));

function maliyetMetni(m) {
  if (!m || !Number.isFinite(m.ortalama_usd) || !(m.ornek > 0)) return 'henüz iş yok';
  const x = m.ortalama_usd, y = (x >= 0.1 ? x.toFixed(2) : x.toFixed(3)).replace('.', ',');
  return 'son ' + m.ornek + ' işte ortalama ≈ $' + y + ' eşdeğer';
}
function secimDugumu(ad, degerler, etiketler, deger, varsayilan) {
  const satir = el('label', 'model-satir'), sec = el('select');
  [...new Set([...degerler, deger])].forEach(d => {
    const o = el('option', null, (etiketler[d] || String(d)) + (d === varsayilan ? ' (varsayılan)' : '')); o.value = d; sec.append(o);
  });
  sec.value = deger;
  satir.append(el('span', null, ad), sec);
  return { satir, sec };
}
function modelSatiriTazele(a) {   // panel başlığındaki "Model" satırı etkin modeli göstersin
  if (panelAjan !== a.id) return;
  const d = panel.querySelector('.model-deger'); if (d) d.textContent = modelSatiri(a) || '—';
}
/* panel "Model ve düşünme": iki seçici, varsayılana dön, ortalama maliyet, uyarı. Seçim bir sonraki işten geçerli. */
function modelBolumu(a) {
  const kok = el('div', 'model-bolum'), icerik = el('div', 'model-icerik');
  kok.append(el('h3', null, 'Model ve düşünme'), icerik);
  let giris = null, durumMetni = '';   // giris: bu ajanın GET /api/secimler satırı
  const ciz = () => {
    const g = giris;
    if (!g) return;
    const kodex = g.motor === 'codex', motorListe = kodex ? secimTablosu?.codex : secimTablosu;
    const modeller = g.modeller || motorListe?.modeller || (kodex ? [g.model] : MODELLER_YEDEK);
    const seviyeler = g.seviyeler || motorListe?.seviyeler || (kodex ? [g.seviye] : SEVIYELER_YEDEK);
    const varsayilan = g.varsayilan || {}, secim = g.secim || {};
    const m = secimDugumu('Model', modeller, MODEL_ETIKET, g.model, varsayilan.model);
    const sv = secimDugumu('Düşünme', seviyeler, SEVIYE_ETIKET, g.seviye, varsayilan.seviye);
    const parcalar = [m.satir, sv.satir];
    if (DEMO) { m.sec.disabled = sv.sec.disabled = true; parcalar.push(el('p', 'model-not', 'demo: seçim kaydedilmez, sunucuya sorulmaz.')); }
    else {
      m.sec.onchange = () => kaydet({ model:m.sec.value });
      sv.sec.onchange = () => kaydet({ seviye:sv.sec.value });
      const alt = el('div', 'model-alt'); alt.append(el('span', null, 'seçim bir sonraki işten geçerli'));
      if (secim.model !== undefined || secim.seviye !== undefined) {
        const don = el('button', 'baglanti', 'varsayılana dön'); don.type = 'button';
        don.onclick = () => { SES.tik(); kaydet({ model:null, seviye:null }); };
        alt.append(don);
      }
      parcalar.push(alt);
    }
    parcalar.push(el('div', 'model-maliyet', DEMO ? 'ortalama maliyet: henüz iş yok' : 'ortalama maliyet: ' + maliyetMetni(g.maliyet)));
    if (g.uyari) parcalar.push(el('div', 'model-uyari', g.uyari));
    if (durumMetni) { const d = el('div', 'model-durum', durumMetni); d.setAttribute('role', 'status'); parcalar.push(d); }
    icerik.replaceChildren(...parcalar);
  };
  const kaydet = async govde => {
    icerik.querySelectorAll('select,button').forEach(x => { x.disabled = true; });
    durumMetni = '';
    try {
      const { durum, veri } = await postJSON('/api/secimler', { ajan:a.id, ...govde });
      if (durum !== 200) throw new Error(veri.hata || String(durum));
      giris = { motor:veri.motor, modeller:veri.modeller, seviyeler:veri.seviyeler, deneysel_seviye:veri.deneysel_seviye,
        model:veri.model, seviye:veri.seviye, varsayilan:veri.varsayilan, secim:veri.secim, maliyet:veri.maliyet, uyari:veri.uyari, ultracode_izinli:veri.ultracode_izinli };
      if (secimTablosu?.ajanlar) secimTablosu.ajanlar[a.id] = giris;
      a.etkin_model = veri.model; a.etkin_seviye = veri.seviye;
      durumMetni = '✓ kaydedildi';
      modelSatiriTazele(a);
    } catch (e) { tost('Seçim kaydedilemedi: ' + (e instanceof TypeError ? 'sunucuya ulaşılamadı' : e.message)); }
    if (icerik.isConnected) ciz();   // hatada seçiciler önceki değere döner
  };
  const yukle = async () => {
    icerik.replaceChildren(el('p', 'model-not', 'yükleniyor…'));
    try { await secimleriAl(); } catch {
      if (!icerik.isConnected) return;
      const p = el('p', 'model-not', 'Seçim bilgisi alınamadı. '), yeni = el('button', 'baglanti', 'Yeniden dene'); yeni.type = 'button'; yeni.onclick = yukle;
      p.append(yeni); icerik.replaceChildren(p); return;
    }
    if (!icerik.isConnected) return;   // panel bu arada başka ajana geçti
    giris = secimTablosu.ajanlar?.[a.id] || null;
    if (!giris) { icerik.replaceChildren(el('p', 'model-not', 'Bu ajan için seçim bilgisi yok.')); return; }
    a.etkin_model = giris.model; a.etkin_seviye = giris.seviye; modelSatiriTazele(a);
    ciz();
  };
  if (DEMO) { giris = { model:a.etkin_model || a.model, seviye:a.etkin_seviye || 'medium', varsayilan:{ model:a.model, seviye:'medium' }, secim:{}, maliyet:null, uyari:'' }; ciz(); }
  else yukle();
  return kok;
}

/* ultracode (deneysel): yalnız bu işe; kutu her işten sonra temizlenir, işten önce açık onay istenir */
const ultraAdi = a => a.motor === 'codex' ? 'ultra' : 'ultracode';   // Codex'te deneysel seviye "ultra"; istek gövdesi yine ultracode:true (sunucu eşler)
function ultracodeKutusu(a) {
  const kok = el('label', 'ultracode'), kutu = el('input'); kutu.type = 'checkbox';
  const yazi = el('span'); yazi.append(el('b', null, 'deneysel: ' + ultraAdi(a) + ' (yalnız bu iş)'), el('small', null, 'İşaretlersen göndermeden önce ayrıca onay sorulur.'));
  kok.append(kutu, yazi);
  return { kok, kutu };
}
async function ultracodeyleBaslat(a, govde, kutu) {   // true: iş başlatma yoluna girdi (normal ya da onaylı); false: vazgeçildi
  if (!kutu.checked) { gorevVer(a.id, govde); return true; }
  const onay = await ultracodeOnayi(a, govde.etiket || govde.prompt);
  kutu.checked = false;   // kalıcı değil: her işten sonra temizlenir
  if (!onay) { tost('Vazgeçtin; görev başlatılmadı.'); return false; }
  gorevVer(a.id, { ...govde, ultracode:true, ultracode_onay:true });
  return true;
}
let ultraSozu = null;
async function ultracodeOnayi(a, gorev) {
  if (ultraSozu) return ultraSozu;
  const ajanAdi = a.ad, ad = ultraAdi(a), kodex = a.motor === 'codex';
  const uyari = t => (kodex ? t?.codex?.deneysel_uyari : t?.deneysel_uyari);
  let metin = uyari(secimTablosu);
  if (!metin) { try { metin = uyari(await secimleriAl()); } catch { /* yedek metin kullanılır */ } }
  acilirKapat();
  const oncekiOdak = document.activeElement;
  ultraSozu = new Promise(coz => {
    const kutu = el('div', 'sinir-kutu cam'); kutu.setAttribute('role', 'alertdialog'); kutu.setAttribute('aria-modal', 'true');
    kutu.setAttribute('aria-labelledby', 'ultraBaslik'); kutu.setAttribute('aria-describedby', 'ultraMetin');
    const baslik = el('h2', null, ad[0].toUpperCase() + ad.slice(1) + ' (deneysel)'); baslik.id = 'ultraBaslik';
    const govde = el('p', 'sinir-metin', metin || ULTRACODE_YEDEK_UYARI.replace('ultracode', ad)); govde.id = 'ultraMetin';
    const bilgi = el('p', 'sinir-not', ajanAdi + ' · ' + kisa(String(gorev || 'görev'), 90) + ' — onay yalnız bu iş için geçerli.');
    const dugmeler = el('div', 'sinir-dugmeler');
    const vazgec = el('button', 'sinir-vazgec', 'Vazgeç'); vazgec.type = 'button';
    const ek = kodex ? '’yı' : '’u';   // "ultra’yı" / "ultracode’u" (eski metin aynen)
    const onayla = el('button', 'ultra-onay', 'Bu iş için ' + ad + ek + ' onaylıyorum'); onayla.type = 'button';
    dugmeler.append(vazgec, onayla);
    kutu.append(baslik, govde, bilgi, dugmeler);
    const bitir = onay => {
      removeEventListener('keydown', tus, true); sinirArka.hidden = true; sinirArka.replaceChildren(); ultraSozu = null;
      if (oncekiOdak?.isConnected) oncekiOdak.focus?.();
      coz(onay);
    };
    const tus = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); bitir(false); }
      else if (e.key === 'Tab') {   // odak pencerenin dışına çıkmaz
        const ilk = vazgec, son = onayla;
        if (e.shiftKey && document.activeElement === ilk) { e.preventDefault(); son.focus(); }
        else if (!e.shiftKey && document.activeElement === son) { e.preventDefault(); ilk.focus(); }
        else if (!kutu.contains(document.activeElement)) { e.preventDefault(); ilk.focus(); }
      }
    };
    vazgec.onclick = () => { SES.tik(); bitir(false); };
    onayla.onclick = () => { SES.tik(); bitir(true); };
    sinirArka.onclick = e => { if (e.target === sinirArka) bitir(false); };
    sinirArka.replaceChildren(kutu); sinirArka.hidden = false;
    addEventListener('keydown', tus, true);
    vazgec.focus();   // deneysel ve pahalı: odak güvenli seçenekte başlar
  });
  return ultraSozu;
}

/* ---------- Aşama 1d: kullanım göstergesi, yarım kalan işler, sınır penceresi ----------
   Uçlar: GET /api/kullanim · GET /api/yarim · POST /api/yarim/devam · POST /api/devam. Sunucu metinleri yalnız textContent ile basılır.
   ?demo=1'de bu uçlara istek atılmaz: gösterge örnek değer gösterir, yarım listesi hep boştur. */
const ESIK_SARI = 72, ESIK_KIRMIZI = 90;   // yüzde: sarı / kırmızı gösterge eşiği
const YARIM_NEDEN = { zaman_asimi:'süre sınırı doldu', butce:'tek iş harcama sınırı doldu', kota:'Claude kullanım sınırı doldu' };
export const yarimNedenMetni = kod => YARIM_NEDEN[kod] || 'kaldığı yerden sürdürülebilir';

/* zaman metinleri */
function onceMetni(sn) {
  if (!Number.isFinite(sn) || sn < 0) return null;
  if (sn < 45) return 'az önce';
  const dk = Math.round(sn / 60);
  if (dk < 60) return dk + ' dk önce';
  const sa = Math.floor(dk / 60);
  return sa < 24 ? sa + ' sa önce' : Math.floor(sa / 24) + ' gün önce';
}
function sonraMetni(sn) {
  if (!Number.isFinite(sn) || sn <= 0) return 'şimdi';
  const dk = Math.round(sn / 60);
  if (dk < 60) return dk + ' dk sonra';
  const sa = Math.floor(dk / 60), d = dk % 60;
  return sa < 24 ? sa + ' sa' + (d ? ' ' + d + ' dk' : '') + ' sonra' : Math.floor(sa / 24) + ' gün sonra';
}
function olcumTarihi(iso) {   // "25 Kasım’a" (ek, ay adının son ünlüsüne uyar)
  const t = new Date(iso); if (isNaN(t)) return null;
  const ay = t.toLocaleDateString('tr-TR', { month:'long' });
  return t.getDate() + ' ' + ay + '’' + (ay === 'Eylül' || ay === 'Ekim' ? 'e' : 'a');
}
const yuzdeAl = p => (!p || p.yenilendi || typeof p.oran !== 'number' || !Number.isFinite(p.oran)) ? null : Math.round(Math.max(0, p.oran > 1.5 ? p.oran : p.oran * 100));
const seviye = y => y == null ? '' : y >= ESIK_KIRMIZI ? 'tehlike' : y >= ESIK_SARI ? 'uyari' : '';

/* açılır pencereler (üst çubuğun altında): aynı anda biri açık */
let acik = null, sabit = false, kapatZamani = null;   // acik: { acilir, dugme }
function acilirKapat() {
  if (!acik) return;
  acik.acilir.hidden = true; acik.dugme.setAttribute('aria-expanded', 'false'); acik = null; sabit = false;
}
function acilirAc(acilir, dugme, ciz) {
  acilirKapat(); ciz(); acilir.hidden = false; dugme.setAttribute('aria-expanded', 'true'); acik = { acilir, dugme };
  const r = dugme.getBoundingClientRect();
  acilir.style.top = Math.round(r.bottom + 8) + 'px';
  acilir.style.right = Math.max(12, Math.min(Math.round(innerWidth - r.right), innerWidth - acilir.offsetWidth - 12)) + 'px';
}
function acilirDoldur(acilir, parcalar) {
  const odakta = acilir.contains(document.activeElement);
  acilir.replaceChildren(...parcalar);
  if (odakta && !acilir.contains(document.activeElement)) { acilir.tabIndex = -1; acilir.focus(); }
}

/* ---------- kullanım göstergesi ---------- */
const kulDugme = $('kullanim'), kulAcilir = $('kullanimAcilir'), kulBes = $('kulBes'), kulHafta = $('kulHafta'), kulAlt = $('kulAlt');
let kullanimVeri = null, kullanimAlindi = 0, kullanimHata = false, kulSira = 0;
const kullanimYasi = () => kullanimVeri && Number.isFinite(kullanimVeri.yas_sn) ? kullanimVeri.yas_sn + (Date.now() - kullanimAlindi) / 1000 : null;
function yasMetni() {
  if (!kullanimVeri) return kullanimHata ? 'kullanım alınamadı' : 'kullanım alınıyor…';
  if (kullanimVeri.demo) return 'demo değeri';
  return kullanimVeri.bilinmiyor ? 'henüz ölçülmedi' : (onceMetni(kullanimYasi()) || '—');
}
function olcuCiz(kok, y) {
  kok.querySelector('b').textContent = y == null ? '—' : '%' + y;
  kok.style.setProperty('--oran', (y == null ? 0 : Math.min(100, y)) + '%');
  kok.dataset.seviye = seviye(y);
}
function kullanimCiz() {
  const v = kullanimVeri, k = v?.kurallar || {};
  const bes = yuzdeAl(v?.bes_saat), haf = yuzdeAl(v?.haftalik);
  olcuCiz(kulBes, bes); olcuCiz(kulHafta, haf);
  kulAlt.replaceChildren(el('span', 'yas', yasMetni()));
  if (k.olcum_haftasi === true) {
    const o = el('span', 'olcum', 'ölçüm haftası'), t = olcumTarihi(k.olcum_bitis);
    if (t) o.append(el('span', 'uzun', ' · ' + t + ' kadar yalnız uyarı'));
    kulAlt.append(el('span', 'ayrac', ' · '), o);
  }
  const f = y => y == null ? 'bilinmiyor' : '%' + y;
  kulDugme.setAttribute('aria-label', 'Claude kullanımı: 5 saatlik ' + f(bes) + ', haftalık ' + f(haf) + ', ' + yasMetni());
  if (acik?.acilir === kulAcilir) kullanimAcilirCiz();
}
function satirYaz(ad, deger, alt, sev) {
  const s = el('div', 'kul-satir'), sol = el('div');
  sol.append(el('span', 'ad', ad)); if (alt) sol.append(el('small', null, alt));
  const b = el('b', null, deger); if (sev) b.dataset.seviye = sev;
  s.append(sol, b); return s;
}
function pencereSatiri(ad, p) {
  const y = yuzdeAl(p);
  let alt = '';
  if (p?.yenilendi) alt = 'pencere yenilendi; yeni değer bir iş çalışınca gelir';
  else if (p && Number.isFinite(p.yenilenme)) {
    const t = new Date(p.yenilenme * 1000);
    const gun = (t - Date.now()) > 20 * 3600 * 1000 ? t.toLocaleDateString('tr-TR', { weekday:'long' }) + ' ' : '';
    alt = 'yenilenme ' + gun + saatYazi(t) + ' · ' + sonraMetni(p.yenilenme - Date.now() / 1000);
  }
  return satirYaz(ad, y == null ? '—' : '%' + y, alt, seviye(y));
}
function kullanimAcilirCiz() {
  const v = kullanimVeri, k = v?.kurallar || {};
  const parcalar = [el('h3', null, 'Claude kullanımı')];
  if (!v) { if (codexOzet) parcalar.push(el('p', 'kul-codex', codexMetni())); parcalar.push(el('p', 'bos', kullanimHata ? 'Kullanım bilgisi alınamadı; 60 saniyede bir yeniden denenir.' : 'Kullanım bilgisi alınıyor…')); acilirDoldur(kulAcilir, parcalar); return; }
  if (v.demo) parcalar.push(el('p', 'bos', 'Demo: örnek değerler gösteriliyor, sunucuya sorulmuyor.'));
  parcalar.push(pencereSatiri('5 saatlik pencere', v.bes_saat), pencereSatiri('Haftalık', v.haftalik));
  const pay = k.ofis_payi_yuzde, sinir = k.ayarlar?.ofis_pay_siniri;
  parcalar.push(satirYaz('Ofisin payı (bu pencere)', pay == null ? '—' : '%' + Math.round(pay),
    pay == null ? 'henüz hesaplanamıyor' : (Number.isFinite(sinir) ? 'sınır %' + Math.round(sinir) : '')));
  parcalar.push(satirYaz('Son görülen', yasMetni(), v.bilinmiyor ? 'bir iş çalışınca belli olur' : ''));
  if (k.olcum_haftasi === true) {
    const t = olcumTarihi(k.olcum_bitis);
    parcalar.push(el('div', 'not', 'Ölçüm haftası' + (t ? ' · ' + t + ' kadar' : '') + ': yalnız uyarı verilir, hiçbir iş engellenmez.'));
  }
  const uyarilar = Array.isArray(k.uyarilar) ? k.uyarilar : [];
  if (uyarilar.length) {
    const ul = el('ul', 'kul-uyarilar'); uyarilar.slice(0, 6).forEach(u => ul.append(el('li', null, String(u))));
    parcalar.push(el('h3', null, 'Uyarılar'), ul);
  }
  if (codexOzet) parcalar.push(el('p', 'kul-codex', codexMetni()));
  parcalar.push(el('p', 'kul-not', 'Yüzde, ofis bir iş çalıştırdıkça yenilenir.'));
  acilirDoldur(kulAcilir, parcalar);
}
async function kullanimYenile() {
  if (DEMO) return;
  const sira = ++kulSira;
  try { const v = await getJSON('/api/kullanim'); if (sira !== kulSira) return; kullanimVeri = v; kullanimAlindi = Date.now(); kullanimHata = false; }
  catch { if (sira !== kulSira) return; kullanimHata = true; }   // eski değer kalır
  if (codexOzet) {
    try { ajanlarVerisi(await getJSON('/api/ajanlar')); } catch { /* eski sayaç kalır */ }   // Codex günlük sayacı aynı yenilemeyle gelir
  }
  kullanimCiz();
}
let kulZ = null, yarZ = null;
export function kullanimTazele() { if (DEMO) return; clearTimeout(kulZ); kulZ = setTimeout(kullanimYenile, 1200); }
export function yarimTazele() { if (DEMO) return; clearTimeout(yarZ); yarZ = setTimeout(yarimYenile, 800); }
function demoKullanim() {
  const s = Date.now() / 1000;
  return { demo:true, bilinmiyor:false, yas_sn:120, bes_saat:{ oran:.38, yenilenme:s + 2.2 * 3600, yenilendi:false }, haftalik:{ oran:.54, yenilenme:s + 3 * 86400, yenilendi:false },
    kurallar:{ olcum_haftasi:true, olcum_bitis:new Date(Date.now() + 5 * 86400000).toISOString(), ofis_payi_yuzde:14, ayarlar:{ ofis_pay_siniri:60 }, uyarilar:[] } };
}
// açılışta bir kez çağrılır: ilk yükleme + 60 sn'de bir (yalnız görünür sekmede) + sekmeye dönünce
export function kullanimBasla() {
  if (DEMO) { kullanimVeri = demoKullanim(); kullanimAlindi = Date.now(); kullanimCiz(); return; }
  kullanimYenile(); yarimYenile();
  setInterval(() => { if (document.visibilityState === 'visible') { kullanimYenile(); yarimYenile(); } }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { kullanimTazele(); yarimTazele(); } });
}

/* ---------- "Yarım kaldı" listesi ---------- */
const yarimDugme = $('yarimDugme'), yarimAcilir = $('yarimAcilir'), yarimSayi = $('yarimSayi');
let yarimListe = [], yarimToplam = 0;
const surenler = new Set();   // "Devam et" isteği süren koşu kimlikleri (çift tık engeli)
async function yarimYenile() {
  if (DEMO) return;
  try {
    const v = await getJSON('/api/yarim');
    yarimListe = Array.isArray(v.yarim) ? v.yarim : [];
    yarimToplam = Number.isFinite(v.toplam) ? v.toplam : yarimListe.length;
  } catch { return; }   // alınamazsa eski liste kalır
  yarimCiz();
}
function yarimCiz() {
  yarimSayi.textContent = String(yarimToplam);
  yarimDugme.hidden = yarimToplam === 0;
  if (!yarimToplam && acik?.acilir === yarimAcilir) acilirKapat();
  else if (acik?.acilir === yarimAcilir) yarimAcilirCiz();
}
function yarimAcilirCiz() {
  const odak = document.activeElement?.dataset?.kosu;
  const parcalar = [el('h3', null, 'Yarım kalan işler'), el('p', 'bos', 'Hiçbiri kendiliğinden başlamaz; “Devam et” dersen kaldığı yerden yeni bir koşu açılır.')];
  const ul = el('ul', 'yarim-liste');
  yarimListe.forEach(k => {
    const a = ajanBul(k.ajan), li = el('li', 'yarim-satir');
    const govde = el('div', 'govde');
    const zaman = Date.parse(k.zaman), once = Number.isFinite(zaman) ? onceMetni((Date.now() - zaman) / 1000) : null;
    const meta = el('div', 'meta'); meta.append(el('span', null, a?.ad || k.ajan || 'Ajan'), el('span', 'neden', k.neden_metni || yarimNedenMetni(k.yarim_neden)));
    if (once) meta.append(el('span', null, once));
    govde.append(el('div', 'baslik', k.etiket ? kisa(String(k.etiket), 70) : 'Etiketsiz görev'), meta);
    const ozet = temizMetin(k.ozet); if (ozet) govde.append(el('p', 'ozet', kisa(ozet, 140)));
    const dug = el('button', 'devam-dugme', surenler.has(k.kosu_id) ? 'Başlatılıyor…' : 'Devam et');
    dug.type = 'button'; dug.dataset.kosu = String(k.kosu_id); dug.disabled = surenler.has(k.kosu_id);
    dug.onclick = () => { SES.tik(); yarimDevamEt(k); };
    li.append(avatar(k.ajan), govde, dug); ul.append(li);
  });
  parcalar.push(ul);
  if (yarimToplam > yarimListe.length) parcalar.push(el('p', 'kul-not', 've ' + (yarimToplam - yarimListe.length) + ' iş daha (en yeni ' + yarimListe.length + ' tanesi gösteriliyor).'));
  acilirDoldur(yarimAcilir, parcalar);
  if (odak) { const b = [...yarimAcilir.querySelectorAll('button[data-kosu]')].find(x => x.dataset.kosu === odak); if (b) b.focus(); }
}
async function yarimDevamEt(k) {
  if (surenler.has(k.kosu_id)) return;
  surenler.add(k.kosu_id); yarimAcilirCiz();
  const ad = ajanBul(k.ajan)?.ad || k.ajan;
  try {
    const { durum, veri, vazgecildi } = await sinirliIstek(() => postJSON('/api/yarim/devam', { kosu_id:k.kosu_id }));
    if (vazgecildi) tost('Vazgeçtin; ' + ad + ' işi devam ettirilmedi.');
    else if (durum === 202) { tost(ad + ' işi kaldığı yerden sürüyor.'); isYolda(k.ajan, 'yarım işe devam: ' + (k.etiket || 'görev')); }
    else if (durum === 404) tost('Bu iş artık listede değil; liste yenileniyor.');
    else if (durum === 409) tost('Devam ettirilemedi: ' + (veri.hata || 'iş şu an çalışıyor olabilir'));
    else tost('Devam ettirilemedi: ' + (veri.hata || durum));
  } catch { tost('Sunucuya ulaşılamadı.'); }
  surenler.delete(k.kosu_id);
  await yarimYenile();
  if (acik?.acilir === yarimAcilir) yarimAcilirCiz();
}

/* ---------- sınır penceresi (429) ----------
   Sunucu iş başlatmayı reddedince açılır. "Devam et"/"Yine de devam et" → POST /api/devam → asıl istek bir kez yeniden denenir.
   sinirliIstek(istek, { sinirda, yeniden }): istek 429 dönerse pencereyi açar; onaylanırsa isteği bir kez daha çalıştırır, vazgeçilirse { vazgecildi:true } döner. */
const sinirArka = $('sinirArka');
let sinirSozu = null;
export async function sinirliIstek(istek, kancalar = {}) {
  const ilk = await istek();
  if (ilk.durum !== 429 || !ilk.veri?.sinir) return ilk;   // `sinir` yoksa (ör. Codex günlük iş sınırı) pencere açılmaz; çağıran hata metnini gösterir
  kancalar.sinirda?.();
  if (!await sinirPenceresi(ilk.veri)) return { ...ilk, vazgecildi:true };
  kancalar.yeniden?.();
  return istek();
}
function sinirPenceresi(veri) {
  if (sinirSozu) return sinirSozu;   // zaten açık: aynı karara bağlanır
  acilirKapat();
  const oncekiOdak = document.activeElement;
  sinirSozu = new Promise(coz => {
    const sinir = veri?.sinir || {}, emniyet = sinir.engel === 'emniyet', payi = sinir.engel === 'ofis_payi';
    const kutu = el('div', 'sinir-kutu cam'); kutu.setAttribute('role', 'alertdialog'); kutu.setAttribute('aria-modal', 'true');
    kutu.setAttribute('aria-labelledby', 'sinirBaslik'); kutu.setAttribute('aria-describedby', 'sinirMetin');
    const baslik = el('h2', null, payi ? 'Ofisin payı doldu' : emniyet ? 'Claude kotası dolmak üzere' : 'Yeni iş başlatılamadı'); baslik.id = 'sinirBaslik';
    const metin = el('p', 'sinir-metin', sinir.mesaj || veri?.hata || 'Yeni iş şu an başlatılamıyor.'); metin.id = 'sinirMetin';
    const parcalar = [baslik, metin];
    if (payi) parcalar.push(el('p', 'sinir-not', 'Onay yalnız bu 5 saatlik pencere için geçerli; pencere yenilenince sınır yeniden denetlenir.'));
    if (emniyet) parcalar.push(el('p', 'sinir-uyari', 'Claude kotası ' + (Number.isFinite(sinir.toplam_yuzde) ? '%' + Math.round(sinir.toplam_yuzde) : 'sınıra yakın') + ' dolu; devam edersen pencere tamamen dolabilir.'));
    const hata = el('p', 'sinir-hata'); hata.setAttribute('role', 'alert');
    const dugmeler = el('div', 'sinir-dugmeler');
    const vazgec = el('button', 'sinir-vazgec', 'Vazgeç'); vazgec.type = 'button';
    let devam = null;
    if (payi || emniyet) {
      devam = el('button', emniyet ? 'sinir-tehlike' : 'gonder', emniyet ? 'Yine de devam et' : 'Devam et (bu 5 saatlik pencere için)'); devam.type = 'button';
    }
    dugmeler.append(...(devam ? [vazgec, devam] : [vazgec]));
    kutu.append(...parcalar, hata, dugmeler);
    const bitir = onay => {
      removeEventListener('keydown', tus, true); sinirArka.hidden = true; sinirArka.replaceChildren(); sinirSozu = null;
      if (oncekiOdak?.isConnected) oncekiOdak.focus?.();
      coz(onay);
    };
    const tus = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); bitir(false); }
      else if (e.key === 'Tab') {   // odak pencerenin dışına çıkmaz
        const dugs = [...kutu.querySelectorAll('button:not([disabled])')]; if (!dugs.length) return;
        const ilk = dugs[0], son = dugs[dugs.length - 1];
        if (e.shiftKey && document.activeElement === ilk) { e.preventDefault(); son.focus(); }
        else if (!e.shiftKey && document.activeElement === son) { e.preventDefault(); ilk.focus(); }
        else if (!kutu.contains(document.activeElement)) { e.preventDefault(); ilk.focus(); }
      }
    };
    vazgec.onclick = () => { SES.tik(); bitir(false); };
    sinirArka.onclick = e => { if (e.target === sinirArka) bitir(false); };
    if (devam) devam.onclick = async () => {
      SES.tik(); devam.disabled = true; hata.textContent = '';
      try {
        const { durum, veri:v } = await postJSON('/api/devam', { tur:emniyet ? 'yine_de' : 'devam' });
        if (durum === 200) { kullanimTazele(); bitir(true); return; }
        hata.textContent = 'Onay verilemedi: ' + (v.hata || durum); tost('Devam onayı verilemedi: ' + (v.hata || durum));
      } catch { hata.textContent = 'Sunucuya ulaşılamadı.'; tost('Sunucuya ulaşılamadı; devam onayı verilemedi.'); }
      devam.disabled = false;
    };
    sinirArka.replaceChildren(kutu); sinirArka.hidden = false;
    addEventListener('keydown', tus, true);
    // tehlikeli "Yine de devam et"te odak güvenli seçenekte (Vazgeç) başlar
    (emniyet || !devam ? vazgec : devam).focus();
  });
  return sinirSozu;
}

/* ---------- üst çubuk olayları ---------- */
function ustBarBagla() {
  const gecis = (acilir, dugme, ciz) => { if (acik?.acilir === acilir && sabit) acilirKapat(); else { if (acik?.acilir !== acilir) acilirAc(acilir, dugme, ciz); sabit = true; } };
  kulDugme.onclick = () => { SES.tik(); gecis(kulAcilir, kulDugme, kullanimAcilirCiz); };
  yarimDugme.onclick = () => { SES.tik(); gecis(yarimAcilir, yarimDugme, yarimAcilirCiz); };
  // kullanım bilgisi üzerine gelince de açılır (fareli cihazda); tıklayınca sabitlenir
  const gevset = () => { if (sabit) return; clearTimeout(kapatZamani); kapatZamani = setTimeout(() => { if (acik?.acilir === kulAcilir && !sabit) acilirKapat(); }, 280); };
  kulDugme.addEventListener('mouseenter', () => { clearTimeout(kapatZamani); if (!acik && matchMedia('(hover:hover)').matches) acilirAc(kulAcilir, kulDugme, kullanimAcilirCiz); });
  kulDugme.addEventListener('mouseleave', gevset);
  kulAcilir.addEventListener('mouseenter', () => clearTimeout(kapatZamani));
  kulAcilir.addEventListener('mouseleave', gevset);
  document.addEventListener('pointerdown', e => { if (acik && !acik.acilir.contains(e.target) && !acik.dugme.contains(e.target)) acilirKapat(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && acik) { const d = acik.dugme; acilirKapat(); d.focus(); } });
  addEventListener('resize', acilirKapat);
  setInterval(() => { if (document.visibilityState === 'visible') kullanimCiz(); }, 30000);   // "x dk önce" metni
  kullanimCiz(); yarimCiz();
}

/* ---------- Aşama 4: CEO ile sohbet ----------
   Uçlar: GET /api/sohbet · POST /api/sohbet/temizle · POST /api/ceo (index.html'deki ceoyaSor). Sunucu/CEO metinleri yalnız textContent ile basılır;
   satır sonları CSS `white-space: pre-wrap` ile korunur (markdown/HTML yorumlanmaz).
   ?demo=1'de bu uçlara istek atılmaz: sohbet yalnız bu sayfada, bellekte tutulur ve kaydedilmez. */
export const CEO_MESAJ_SINIRI = 2000;   // sunucudaki mesaj sınırıyla aynı
const sohbet = { mesajlar:[], hatirlanan:6, hata:false };
const demoSohbet = [];       // yalnız demo: { zaman, rol, metin, tur }
let sohbetBekleyen = null;   // gönderildi, cevap gelmedi: { metin }
let sohbetCevapGeldi = false; // ceo_bitti görüldü: sonraki tazelemede bekleyen balonlar kalkar
let sohbetOnayAcik = false;  // "Yeni konuşma" onay sorusu açık mı
let sohbetTemizleniyor = false;
let sohbetZ = null;
const ceoPaneliAcik = () => panel.classList.contains('acik') && panelAjan === 'ceo';

// girdinin altına kalan karakter sayacı bağlar; döndürdüğü işlev, değer kodla değişince çağrılır
export function sayacBagla(girdi, sayac, sinir) {
  const guncelle = () => {
    const kalan = sinir - girdi.value.length;
    sayac.hidden = !girdi.value.length; sayac.textContent = kalan + ' kalan';
    sayac.title = 'Mesaj en çok ' + sinir + ' karakter olabilir'; sayac.classList.toggle('az', kalan <= 200);
  };
  girdi.addEventListener('input', guncelle);
  guncelle();
  return guncelle;
}
function ceoSorParcalari() {
  const form = el('form', 'yaz'); form.autocomplete = 'off';
  const inp = el('input'); inp.maxLength = CEO_MESAJ_SINIRI; inp.placeholder = 'CEO’ya derdini anlat…';
  const gon = el('button', 'gonder', 'Sor'); gon.type = 'submit';
  const sayac = el('small', 'yaz-sayac');
  const sayacGuncelle = sayacBagla(inp, sayac, CEO_MESAJ_SINIRI);
  form.onsubmit = e => { e.preventDefault(); ceoyaSor(inp.value); inp.value = ''; sayacGuncelle(); };
  form.append(inp, gon);
  return [el('h3', null, 'CEO’ya sor'), form, sayac];
}
function sohbetZamani(iso) {
  const t = new Date(iso); if (isNaN(t)) return '';
  const bugun = t.toDateString() === new Date().toDateString();
  return (bugun ? '' : t.toLocaleDateString('tr-TR', { day:'numeric', month:'short' }) + ' ') + saatYazi(t);
}
function sohbetBalonu(m) {
  const kul = m.rol === 'kullanici';
  const b = el('div', 'sohbet-balon ' + (kul ? 'kullanici' : 'ceo'));
  b.append(el('div', 'sohbet-metin', String(m.metin || '')));
  b.append(el('small', null, [kul ? 'Sen' : 'CEO' + (m.tur === 'is' ? ' · iş atadı' : ''), sohbetZamani(m.zaman)].filter(Boolean).join(' · ')));
  return b;
}
function sohbetBeklemeBalonlari() {
  const kul = sohbetBalonu({ rol:'kullanici', metin:sohbetBekleyen.metin }); kul.classList.add('bekliyor');
  const ceo = el('div', 'sohbet-balon ceo bekliyor'); ceo.append(el('div', 'sohbet-metin', 'CEO düşünüyor…'));
  return [kul, ceo];
}
function sohbetBolumu() {
  const kok = el('section', 'sohbet-bolum');
  const mesajlar = DEMO ? demoSohbet : sohbet.mesajlar;
  const baslik = el('div', 'sohbet-bas'); baslik.append(el('h3', null, 'Sohbet'));
  const yeni = el('button', 'baglanti sohbet-yeni', sohbetTemizleniyor ? 'Temizleniyor…' : 'Yeni konuşma'); yeni.type = 'button';
  yeni.disabled = sohbetTemizleniyor || !!sohbetBekleyen || sohbetOnayAcik || !mesajlar.length;
  yeni.onclick = () => { SES.tik(); sohbetOnayAcik = true; sohbetYenidenCiz(); };
  baslik.append(yeni);
  const liste = el('div', 'sohbet-liste'); liste.tabIndex = 0; liste.setAttribute('role', 'log'); liste.setAttribute('aria-label', 'CEO ile sohbet');
  if (!mesajlar.length && !sohbetBekleyen) liste.append(el('div', 'bos', sohbet.hata && !DEMO ? 'Sohbet şu an alınamadı.' : 'Henüz konuşma yok; CEO’ya bir şey yaz.'));
  else liste.append(...mesajlar.map(sohbetBalonu), ...(sohbetBekleyen ? sohbetBeklemeBalonlari() : []));
  const not = el('small', 'sohbet-not', DEMO ? 'demo: sohbet kaydedilmez, yalnız bu sayfada görünür.' : 'CEO son ' + sohbet.hatirlanan + ' mesajı hatırlar.');
  kok.append(baslik, liste, not);
  if (sohbetOnayAcik) {
    const onay = el('div', 'sohbet-onay'); onay.setAttribute('role', 'group'); onay.setAttribute('aria-label', 'Yeni konuşma onayı');
    const vazgec = el('button', 'sohbet-vazgec', 'Vazgeç'); vazgec.type = 'button';
    const devam = el('button', 'sohbet-devam', 'Devam'); devam.type = 'button';
    vazgec.onclick = () => { SES.tik(); sohbetOnayAcik = false; sohbetYenidenCiz(); };
    devam.onclick = () => { SES.tik(); sohbetTemizle(); };
    const dugmeler = el('div', 'sohbet-onay-dugmeler'); dugmeler.append(vazgec, devam);
    onay.append(el('p', null, 'CEO önceki mesajları artık görmeyecek; eski konuşma silinmez, kenara alınır. Devam?'), dugmeler);
    kok.append(onay);
  }
  return kok;
}
// açık CEO panelinde yalnız Sohbet bölümünü yeniden çizer; liste altta ya da ilk açılıştaysa en son mesaja iner
function sohbetYenidenCiz() {
  if (!ceoPaneliAcik()) return;
  const eski = panel.querySelector('.sohbet-bolum'); if (!eski) return;
  const eskiListe = eski.querySelector('.sohbet-liste');
  const altta = !eskiListe || eskiListe.scrollHeight - eskiListe.scrollTop - eskiListe.clientHeight < 48, ust = eskiListe ? eskiListe.scrollTop : 0;
  const yeni = sohbetBolumu(); eski.replaceWith(yeni);
  const liste = yeni.querySelector('.sohbet-liste'); liste.scrollTop = altta ? liste.scrollHeight : ust;
}
async function sohbetYukle() {
  if (DEMO) return;
  try {
    const v = await getJSON('/api/sohbet');
    sohbet.mesajlar = Array.isArray(v.mesajlar) ? v.mesajlar.slice(-50) : [];
    if (Number.isFinite(v.hatirlanan)) sohbet.hatirlanan = v.hatirlanan;
    sohbet.hata = false;
  } catch { sohbet.hata = true; }
  if (sohbetCevapGeldi) { sohbetBekleyen = null; sohbetCevapGeldi = false; }   // GET başarısız olsa da bekleyen balonlar takılı kalmaz
  sohbetYenidenCiz();
}
// ceo_bitti / sohbet_temizlendi olayında çağrılır; cevapGeldi: yeni cevap geldi, bekleyen balonlar kalksın
export function sohbetTazele(cevapGeldi = false) {
  if (DEMO) return;
  if (cevapGeldi) sohbetCevapGeldi = true;
  clearTimeout(sohbetZ); sohbetZ = setTimeout(sohbetYukle, 250);
}
export function sohbetBekleyenKur(metin) { sohbetBekleyen = { metin }; sohbetYenidenCiz(); }
export function sohbetBekleyenBirak() { if (!sohbetBekleyen) return; sohbetBekleyen = null; sohbetYenidenCiz(); }
// yalnız demo: demo CEO cevabı yerel sohbete eklenir (bekleyen kullanıcı mesajıyla birlikte)
export function sohbetDemoCevap(cevap, tur = 'is') {
  const zaman = new Date().toISOString();
  if (sohbetBekleyen) demoSohbet.push({ zaman, rol:'kullanici', metin:sohbetBekleyen.metin });
  demoSohbet.push({ zaman, rol:'ceo', metin:String(cevap || ''), tur });
  while (demoSohbet.length > 50) demoSohbet.shift();
  sohbetBekleyen = null; sohbetYenidenCiz();
}
async function sohbetTemizle() {
  sohbetOnayAcik = false;
  if (DEMO) { demoSohbet.length = 0; sohbetYenidenCiz(); tost('Demo: konuşma temizlendi.'); return; }
  sohbetTemizleniyor = true; sohbetYenidenCiz();
  try {
    const { durum, veri } = await postJSON('/api/sohbet/temizle', {});
    if (durum === 200) { sohbet.mesajlar = []; sohbet.hata = false; tost('Yeni konuşma başladı; eski konuşma kenara alındı.'); }
    else tost('Konuşma temizlenemedi: ' + (veri.hata || durum));
  } catch { tost('Sunucuya ulaşılamadı.'); }
  sohbetTemizleniyor = false; sohbetYenidenCiz();
}
// akıştaki "Sohbet bölümünde tam cevap" bağlantısı: CEO paneli açılır, Sohbet görünür
export function sohbetiAc() {
  const a = ajanBul('ceo'); if (!a) return;
  sekmeAc('ofis'); odayaGit(odaBul(a.oda)); ajanPaneli(a);
  panel.querySelector('.sohbet-bolum')?.scrollIntoView({ block:'nearest' });
}


/* ---------- Aşama 6: Patron'un fikir kutusu ----------
   Uçlar: GET /api/fikirler · GET /api/fikir?id= · POST /api/fikir/uret · /karar · /yaz. fikir.md ve yama Patron/mühendis çıktısıdır:
   yalnız textContent ile, düz (pre-wrap) metin olarak basılır; markdown/HTML yorumlanmaz.
   ?demo=1'de bu uçlara istek atılmaz: bölüm kapalı görünür. Yenileme: CEO paneli açılınca ve fikir_* olaylarında (döngü yok). */
const FIKIR_DURUM_ADI = {
  bekliyor:'Onayını bekliyor', fikir_onayli:'Onaylandı', yaziliyor:'Mühendis taslağı yazıyor', dogrulaniyor:'Taslak denetleniyor',
  diff_onayi_bekliyor:'Claude Code’da uygulanmayı bekliyor', uygulandi:'Uygulandı', reddedildi:'Reddedildi',
};
export const fikirDurumAdi = d => FIKIR_DURUM_ADI[d] || String(d || '');
const FIKIR_ADIM = 20;
const FIKIR_RET_ALT = 3;
const FIKIR_RET_UST = 500;
const FIKIR_YAMA_SATIR_SINIRI = 1500;
const fikir = { liste:[], uretiliyor:false, hata:false, goster:FIKIR_ADIM, konu:'', uretIstegi:false };
const fikirOkuma = new Map();   // id -> { acik, yukleniyor, metin, hata }
const fikirYamaGor = new Map(); // id -> { acik, yukleniyor, yama, hata }
const fikirRet = new Map();     // id -> yazılmakta olan ret nedeni (açık olanlar)
const fikirIslemde = new Set(); // istek süren fikir kimlikleri
let fikirZ = null;

function fikirDosyaMetni(dosyalar) {
  const liste = (Array.isArray(dosyalar) ? dosyalar : []).map(String);
  if (!liste.length) return '';
  const ilkler = liste.slice(0, 3).map(d => kisa(d, 48));
  return ilkler.join(', ') + (liste.length > 3 ? ' +' + (liste.length - 3) : '');
}
function fikirOkumaKutusu(f) {
  const d = fikirOkuma.get(f.id);
  if (!d?.acik) return null;
  if (d.yukleniyor) return el('div', 'fikir-bilgi', 'Yükleniyor…');
  if (d.hata) return el('div', 'fikir-uyari', d.hata);
  return el('pre', 'fikir-metin', String(d.metin || '(boş)'));
}
function fikirYamaKutusu(f) {
  const d = fikirYamaGor.get(f.id);
  if (!d?.acik) return null;
  if (d.yukleniyor) return el('div', 'fikir-bilgi', 'Yükleniyor…');
  if (d.hata) return el('div', 'fikir-uyari', d.hata);
  const kutu = el('pre', 'fikir-metin fikir-yama');
  const satirlar = String(d.yama || '').split('\n');
  if (!String(d.yama || '').trim()) {
    kutu.textContent = '(yama boş)';
    return kutu;
  }
  satirlar.slice(0, FIKIR_YAMA_SATIR_SINIRI).forEach(satir => {
    const ek = satir.startsWith('+') && !satir.startsWith('+++');
    const sil = satir.startsWith('-') && !satir.startsWith('---');
    kutu.append(el('span', ek ? 'yama-ek' : sil ? 'yama-sil' : 'yama-duz', satir + '\n'));
  });
  if (satirlar.length > FIKIR_YAMA_SATIR_SINIRI) kutu.append(el('span', 'yama-duz', '… ' + (satirlar.length - FIKIR_YAMA_SATIR_SINIRI) + ' satır daha (kısaltıldı)\n'));
  return kutu;
}
function fikirRetKutusu(f) {
  const kutu = el('div', 'fikir-ret');
  kutu.setAttribute('role', 'group');
  kutu.setAttribute('aria-label', 'Ret nedeni');
  const alan = el('textarea');
  alan.rows = 3;
  alan.maxLength = FIKIR_RET_UST;
  alan.placeholder = 'Neden reddediyorsun? (en az ' + FIKIR_RET_ALT + ' karakter)';
  alan.value = fikirRet.get(f.id) || '';
  alan.dataset.odak = 'ret-' + f.id;
  const sayac = el('small', 'yaz-sayac');
  const hata = el('p', 'fikir-uyari');
  hata.hidden = true;
  const dugmeler = el('div', 'sohbet-onay-dugmeler');
  const vazgec = el('button', 'sohbet-vazgec', 'Vazgeç');
  vazgec.type = 'button';
  const reddet = el('button', 'sohbet-devam fikir-reddet', 'Reddet');
  reddet.type = 'button';
  dugmeler.append(vazgec, reddet);
  sayacBagla(alan, sayac, FIKIR_RET_UST);
  const uygunMu = () => alan.value.trim().length >= FIKIR_RET_ALT;
  const durumGuncelle = () => {
    reddet.disabled = fikirIslemde.has(f.id) || !uygunMu();
    hata.hidden = true;
  };
  alan.addEventListener('input', () => {
    fikirRet.set(f.id, alan.value);
    durumGuncelle();
  });
  vazgec.onclick = () => {
    SES.tik();
    fikirRet.delete(f.id);
    fikirYenidenCiz();
  };
  reddet.onclick = () => {
    if (!uygunMu()) {
      hata.textContent = 'Ret nedeni en az ' + FIKIR_RET_ALT + ' karakter olmalı.';
      hata.hidden = false;
      return;
    }
    SES.tik();
    fikirReddet(f, alan.value.trim());
  };
  durumGuncelle();
  kutu.append(alan, sayac, hata, dugmeler);
  return kutu;
}
function fikirDugmeleri(f) {
  const satir = el('div', 'fikir-dugmeler');
  const islemde = fikirIslemde.has(f.id);
  const yap = (metin, sinif, tik) => {
    const b = el('button', sinif, metin);
    b.type = 'button';
    b.disabled = islemde;
    b.onclick = () => {
      SES.tik();
      tik();
    };
    return b;
  };
  const retAcik = fikirRet.has(f.id);
  const retDugmesi = () => yap('Reddet', 'sohbet-vazgec', () => {
    fikirRet.set(f.id, '');
    fikirYenidenCiz();
    document.querySelector('[data-odak="ret-' + f.id + '"]')?.focus();
  });
  if (f.durum === 'bekliyor') {
    satir.append(yap('Fikri onayla', 'sohbet-devam', () => fikirOnayla(f)));
    if (!retAcik) satir.append(retDugmesi());
  } else if (f.durum === 'fikir_onayli' && f.risk !== 'yuksek' && f.son_hata) {
    satir.append(yap('Taslağı yeniden yaz', 'sohbet-devam', () => fikirYeniden(f)));
  } else if (f.durum === 'diff_onayi_bekliyor') {
    const d = fikirYamaGor.get(f.id);
    satir.append(yap(d?.acik ? 'Değişikliği gizle' : 'Değişikliği gör', 'sohbet-vazgec', () => fikirYamaAcKapa(f)));
    if (!retAcik) satir.append(retDugmesi());
  }
  const o = fikirOkuma.get(f.id);
  satir.append(yap(o?.acik ? 'Fikri gizle' : 'Fikri oku', 'baglanti', () => fikirOkuAcKapa(f)));
  return satir;
}
function fikirKarti(f) {
  const kart = el('li', 'fikir-kart');
  kart.dataset.fikir = String(f.id);
  const ust = el('div', 'fikir-ust');
  ust.append(el('span', 'fikir-baslik', String(f.baslik || 'Başlıksız fikir')));
  const cipler = el('div', 'fikir-cipler');
  cipler.append(el('span', 'fikir-cip durum-' + String(f.durum || ''), fikirDurumAdi(f.durum)));
  if (f.risk === 'yuksek') cipler.append(el('span', 'fikir-cip risk', 'yüksek risk: Claude Code’da birlikte yapılır'));
  kart.append(ust, cipler);
  if (f.ozet) kart.append(el('p', 'fikir-ozet', String(f.ozet)));
  const dosya = fikirDosyaMetni(f.dokunulan_dosyalar);
  if (dosya) kart.append(el('div', 'fikir-dosya', 'Dokunulan: ' + dosya));
  if (f.son_hata) kart.append(el('div', 'fikir-uyari', String(f.son_hata)));
  if (f.durum === 'reddedildi' && f.neden) kart.append(el('div', 'fikir-bilgi', 'Ret nedeni: ' + String(f.neden)));
  if (f.durum === 'diff_onayi_bekliyor') {
    const y = f.yama_ozet || {};
    const dosyaSayisi = Array.isArray(y.dosyalar) ? y.dosyalar.length : Number.isFinite(y.dosyalar) ? y.dosyalar : null;
    const ozet = el('div', 'fikir-yama-ozet');
    if (dosyaSayisi != null) ozet.append(el('span', null, dosyaSayisi + ' dosya'));
    ozet.append(el('span', 'yama-ek', '+' + (y.ekleme ?? 0)), el('span', 'yama-sil', '−' + (y.silme ?? 0)));
    kart.append(ozet);
    kart.append(el('p', 'fikir-ikinci-imza', 'İkinci imza: bu klasörde Claude Code’u aç ve /fikirler yaz; değişiklik yalnız orada, senin onayınla uygulanır.'));
  }
  kart.append(fikirDugmeleri(f));
  if (f.durum === 'bekliyor') {
    kart.append(el('small', 'fikir-not', f.risk === 'yuksek'
      ? 'Onaylarsan taslak yazılmaz; Claude Code’da birlikte yapılır.'
      : 'Onaylarsan Ofis Mühendisi (Sonnet) taslağı ön yüzün kopyasına yazar; canlı ofis değişmez.'));
  }
  if (fikirRet.has(f.id) && (f.durum === 'bekliyor' || f.durum === 'diff_onayi_bekliyor')) kart.append(fikirRetKutusu(f));
  const yama = fikirYamaKutusu(f);
  if (yama) kart.append(yama);
  const metin = fikirOkumaKutusu(f);
  if (metin) kart.append(metin);
  return kart;
}
function fikirBolumu() {
  const kok = el('section', 'fikir-bolum');
  kok.append(el('h3', null, 'Fikir kutusu'));
  const form = el('form', 'yaz');
  form.autocomplete = 'off';
  const girdi = el('input');
  girdi.maxLength = 500;
  girdi.placeholder = 'Konu (isteğe bağlı)';
  girdi.value = fikir.konu;
  girdi.dataset.odak = 'konu';
  girdi.disabled = DEMO;
  girdi.oninput = () => { fikir.konu = girdi.value; };
  const dugme = el('button', 'gonder', 'Fikir üret');
  dugme.type = 'submit';
  dugme.disabled = DEMO || fikir.uretiliyor || fikir.uretIstegi;
  form.onsubmit = e => {
    e.preventDefault();
    fikirUret();
  };
  form.append(girdi, dugme);
  kok.append(form);
  if (fikir.uretiliyor) kok.append(el('div', 'fikir-dusunuyor', 'Patron düşünüyor…'));
  kok.append(el('small', 'sohbet-not', DEMO
    ? 'demo: fikir kutusu kapalı; bu uçlara istek atılmaz.'
    : 'Patron (Opus) ofisi yalnız okur; her fikir kullanım payından yer.'));
  if (DEMO) return kok;
  const liste = el('ul', 'fikir-liste');
  if (!fikir.liste.length) {
    liste.append(el('li', 'bos', fikir.hata ? 'Fikirler şu an alınamadı.' : 'Henüz fikir yok; “Fikir üret” de.'));
  } else {
    fikir.liste.slice(0, fikir.goster).forEach(f => liste.append(fikirKarti(f)));
  }
  kok.append(liste);
  if (fikir.liste.length > fikir.goster) {
    const daha = el('button', 'baglanti', 'daha fazla (' + (fikir.liste.length - fikir.goster) + ')');
    daha.type = 'button';
    daha.onclick = () => {
      SES.tik();
      fikir.goster += FIKIR_ADIM;
      fikirYenidenCiz();
    };
    kok.append(daha);
  }
  return kok;
}
// açık CEO panelinde yalnız Fikir kutusu bölümünü yeniden çizer; odaktaki alan korunur
function fikirYenidenCiz() {
  if (!ceoPaneliAcik()) return;
  const eski = panel.querySelector('.fikir-bolum');
  if (!eski) return;
  const odak = document.activeElement?.dataset?.odak;
  const imlec = document.activeElement?.selectionStart;
  eski.replaceWith(fikirBolumu());
  if (!odak) return;
  const yeni = [...panel.querySelectorAll('[data-odak]')].find(x => x.dataset.odak === odak);
  if (!yeni) return;
  yeni.focus();
  if (imlec != null && yeni.setSelectionRange) yeni.setSelectionRange(imlec, imlec);
}
async function fikirYukle() {
  if (DEMO) return;
  try {
    const v = await getJSON('/api/fikirler');
    fikir.liste = Array.isArray(v.fikirler) ? v.fikirler : [];
    fikir.uretiliyor = v.uretiliyor === true;
    fikir.hata = false;
    const kimlikler = new Set(fikir.liste.map(f => f.id));
    [fikirOkuma, fikirYamaGor, fikirRet].forEach(h => [...h.keys()].forEach(k => { if (!kimlikler.has(k)) h.delete(k); }));
  } catch { fikir.hata = true; }
  fikirYenidenCiz();
}
// fikir_basladi / fikir_bitti / fikir_durum olaylarında çağrılır; yalnız CEO paneli açıksa yenilenir
export function fikirTazele() {
  if (DEMO || !ceoPaneliAcik()) return;
  clearTimeout(fikirZ);
  fikirZ = setTimeout(fikirYukle, 300);
}
async function fikirUret() {
  if (DEMO || fikir.uretiliyor || fikir.uretIstegi) return;
  const konu = fikir.konu.trim().slice(0, 500);
  fikir.uretIstegi = true;
  fikirYenidenCiz();
  try {
    const { durum, veri, vazgecildi } = await sinirliIstek(() => postJSON('/api/fikir/uret', konu ? { konu } : {}));
    if (vazgecildi) tost('Vazgeçtin; fikir üretilmedi.');
    else if (durum === 202) {
      fikir.uretiliyor = true;
      fikir.konu = '';
      tost('Patron fikir düşünüyor.');
    } else tost('Fikir üretilemedi: ' + (veri.hata || durum));
  } catch { tost('Sunucuya ulaşılamadı.'); }
  fikir.uretIstegi = false;
  fikirYenidenCiz();
  fikirYukle();
}
async function fikirKarar(f, govde, basariMetni) {
  if (fikirIslemde.has(f.id)) return;
  fikirIslemde.add(f.id);
  fikirYenidenCiz();
  try {
    const { durum, veri } = await postJSON('/api/fikir/karar', { id:f.id, ...govde });
    if (durum === 200) {
      fikirRet.delete(f.id);
      tost(basariMetni(veri));
      if (veri.yazim_hatasi) tost('Taslak yazımı başlamadı: ' + veri.yazim_hatasi);
    } else tost('Karar verilemedi: ' + (veri.hata || durum));
  } catch { tost('Sunucuya ulaşılamadı.'); }
  fikirIslemde.delete(f.id);
  fikirYenidenCiz();
  fikirYukle();
}
function fikirOnayla(f) {
  fikirKarar(f, { karar:'onay' }, v => v.not || (v.yazim ? 'Fikir onaylandı; mühendis taslağı yazıyor.' : 'Fikir onaylandı.'));
}
function fikirReddet(f, neden) {
  fikirKarar(f, { karar:'ret', neden }, () => 'Fikir reddedildi.');
}
async function fikirYeniden(f) {
  if (fikirIslemde.has(f.id)) return;
  fikirIslemde.add(f.id);
  fikirYenidenCiz();
  try {
    const { durum, veri } = await postJSON('/api/fikir/yaz', { id:f.id });
    if (durum === 202) tost('Taslak yeniden yazılıyor.');
    else tost('Taslak yazımı başlamadı: ' + (veri.hata || durum));
  } catch { tost('Sunucuya ulaşılamadı.'); }
  fikirIslemde.delete(f.id);
  fikirYenidenCiz();
  fikirYukle();
}
// tam metin ve yama aynı uçtan gelir; ilk açılışta yüklenir, sonra bellekte kalır
async function fikirDetayYukle(f, harita, alan) {
  let d = harita.get(f.id);
  if (!d) {
    d = { acik:false, yukleniyor:false };
    harita.set(f.id, d);
  }
  d.acik = !d.acik;
  if (!d.acik || d.yukleniyor || (alan in d && !d.hata)) {
    fikirYenidenCiz();
    return;
  }
  d.yukleniyor = true;
  d.hata = null;
  fikirYenidenCiz();
  try {
    const v = await getJSON('/api/fikir?id=' + encodeURIComponent(f.id));
    d[alan] = String(alan === 'yama' ? v.yama || '' : v.metin || '');
  } catch { d.hata = 'Alınamadı; sunucuya ulaşılamadı ya da fikir yok.'; }
  d.yukleniyor = false;
  fikirYenidenCiz();
}
const fikirOkuAcKapa = f => fikirDetayYukle(f, fikirOkuma, 'metin');
const fikirYamaAcKapa = f => fikirDetayYukle(f, fikirYamaGor, 'yama');
