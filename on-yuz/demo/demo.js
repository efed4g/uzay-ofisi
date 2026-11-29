// Demo motoru: arka uca istek yok, maliyet sıfır. Olaylar gerçek SSE ile aynı yoldan (`olayIsle`) geçer.
import { kisa, TOKEN_ALAN } from '../yardimci.js';

const DEMO_ADIM = {
  'gun-sonu':[['Read','file_path=notlar/gunluk.md'],['Grep','pattern=^## bugün'],['Read','file_path=hafiza/gun-sonu.md']],
  'tasarimci':[['Read','file_path=brief/kapak.md'],['Glob','pattern=gorseller/*.png'],['Write','file_path=cikti/kapak-fikirleri.md']],
  'veri':[['Read','file_path=depo/linkler.jsonl'],['Read','file_path=depo/kaynaklar.jsonl'],['Grep','pattern=etiket:'],['Write','file_path=rapor/sabah.md']],
  'blog-yazari':[['Read','file_path=notlar/proje.md'],['Read','file_path=taslaklar/onceki-yazi.md'],['Write','file_path=taslaklar/yeni-yazi.md']],
  'editor':[['Read','file_path=taslaklar/yeni-yazi.md'],['Grep','pattern=TODO'],['Write','file_path=duzeltmeler.md']],
  'kod-inceleyici':[['Bash','command=git diff'],['Read','file_path=src/api/routes.ts'],['Task','description=güvenlik taraması',600],['Task','description=tip kontrolü',600],['Task','description=test kapsamı',600],['Grep','pattern=TODO',5200],['Write','file_path=inceleme.md']],
  'test-yazari':[['Read','file_path=src/utils/format.ts'],['Glob','pattern=tests/**/*.test.ts'],['Write','file_path=tests/format.test.ts']],
  'sosyal-yazar':[['Read','file_path=notlar/haftalik.md'],['Write','file_path=taslak/post.md']],
  'arastirmaci':[['WebSearch','query=claude code hooks'],['WebFetch','url=https://docs.claude.com'],['Write','file_path=notlar/arastirma.md']],
  'gelistirici':[['Bash','command=git status'],['Read','file_path=README.md'],['Write','file_path=plan.md']],
  'temizlikci':[['Bash','command=du -sh ~/Downloads'],['Glob','pattern=**/*.mov'],['Write','file_path=temizlik-plani.md']],
  'bekci':[['Glob','pattern=~/Downloads/*'],['Bash','command=spctl --assess'],['Write','file_path=bekci-raporu.md']],
  'posta':[['Read','file_path=gelen-kutusu.json'],['Write','file_path=taslak-cevaplar.md']],
};
const DEMO_OZET = {
  'gun-sonu':'Bugün 3 iş bitti: blog taslağı, kod incelemesi, sabah raporu. Yarına 1 açık madde.',
  'tasarimci':'Kapak için 3 fikir: renk paleti, başlık yerleşimi, ikon önerisi.',
  'veri':'Sabah analizi: 9 link ayıklandı, 2’si blog konusu olarak Yazı Odası’na önerildi.',
  'blog-yazari':'Yeni yazı taslağı hazır: 3 bölüm, sonunda kaynak listesi. Yayınlanmadı.',
  'kod-inceleyici':'2 risk bulundu: doğrulanmamış girdi, eksik hata yakalama. Dosyaya yazılmadı.',
  'sosyal-yazar':'Haftanın postu taslağı: iki varyasyon, paylaşılmadı.',
  'arastirmaci':'3 kaynaklı kısa not: hooks ile koşu olayları.',
};

// baglam: index.html'deki durum ve işlevler (AJANLAR başlangıçta bir kez kurulur, sonra değişmez; sayac değiştiği için al/yaz ile)
export function demoKur({ olayIsle, ajanBul, AJANLAR, calisanlar, tost, akisEkle, ustGuncelle, zarfGonder, SEN, OTO, sayacAl, sayacYaz }) {
  const zamanla = (ms, f) => setTimeout(f, ms);
  // demo token: yalnız çalışırken artar (her adım bir model turu), uyurken sabit; arka uca istek yok
  const demoGun = new Map();
  const tokenEkle = (ajanId, kaynak, girdi, cikti, yazma, okuma) => {
    const g = demoGun.get(ajanId) || { ofis:{}, terminal:{} };
    const u = g[kaynak], ek = { input_tokens:girdi, output_tokens:cikti, cache_creation_input_tokens:yazma, cache_read_input_tokens:okuma };
    g[kaynak] = Object.fromEntries(TOKEN_ALAN.map(k => [k, (u[k] || 0) + ek[k]]));
    demoGun.set(ajanId, g);
    olayIsle({ tur:'token', ajan:ajanId, kaynak, ajan_gun:g });
  };
  const turToken = ajanId => tokenEkle(ajanId, 'ofis', 3 + Math.floor(Math.random() * 6), 180 + Math.floor(Math.random() * 520),
    1500 + Math.floor(Math.random() * 4000), 18000 + Math.floor(Math.random() * 14000));
  const kosu = (ajanId, etiket, kaynak) => {
    const a = ajanBul(ajanId); if (!a || a.durum === 'calisiyor') return false;
    const kosu_id = 'demo-' + Date.now() + '-' + ajanId; const oda = a.oda; const bas = Date.now();
    const yay = (tur, ek = {}) => olayIsle({ zaman:new Date().toISOString(), tur, kosu_id, ajan:ajanId, oda, ...ek });
    yay('kosu_basladi', { etiket, kaynak });
    const adimlar = DEMO_ADIM[ajanId] || [['Read', 'file_path=README.md']];
    let t = 900;
    zamanla(500, () => turToken(ajanId));
    adimlar.forEach(([arac, detay, ara]) => { zamanla(t, () => { yay('ilerledi', { arac, detay }); turToken(ajanId); }); t += ara ?? 1700 + Math.random() * 1500; });
    zamanla(t + 600, () => {
      const hafiza = Math.random() < .35 ? ['Kısa madde tercih ediliyor; en fazla 3 satır.'] : [];
      yay('kosu_bitti', { durum:'basarili', sure_sn:(Date.now() - bas) / 1000, ozet:DEMO_OZET[ajanId] || etiket + ' tamamlandı.', maliyet_usd:0, hafiza_eklendi:hafiza });
      sayacYaz({ ...sayacAl(), bugun_kosu:(sayacAl().bugun_kosu || 0) + 1 });
    });
    return true;
  };
  const YOL = [[/mail|posta|gelen kutusu/i,'posta'],[/tasarım|kapak|görsel|logo/i,'tasarimci'],[/kod|incele|review|bug/i,'kod-inceleyici'],
    [/test/i,'test-yazari'],[/tweet|post|sosyal|linkedin/i,'sosyal-yazar'],[/prototip|demo|site|araç yap/i,'gelistirici'],[/disk|yer aç|temizle/i,'temizlikci'],
    [/güvenlik|indir|port/i,'bekci'],[/blog|yazı|taslak/i,'blog-yazari'],[/düzelt|editör|redakte/i,'editor'],[/özet|gün sonu|bugün/i,'gun-sonu'],
    [/link|sabah/i,'veri'],[/araştır|kaynak|bul/i,'arastirmaci']];
  // tetik_kelime'li ajan (ör. posta) yalnız istekte o kelime geçince seçilir — sunucudaki kuralın aynısı
  const tetikUygun = (id, metin) => { const k = ajanBul(id)?.tetik_kelime; return !k || metin.toLocaleLowerCase('tr-TR').includes(String(k).toLocaleLowerCase('tr-TR')); };
  return {
    gorev(ajanId, govde) {
      const a = ajanBul(ajanId);
      if (a.durum === 'calisiyor') { tost(a.ad + ' zaten çalışıyor; bitince tekrar dene.'); return; }
      akisEkle(ajanId, SEN + ' → ' + a.ad + ': ' + kisa(govde.etiket || govde.prompt, 80));
      a.durum = 'bekliyor'; a.eylem = 'iş yolda…'; ustGuncelle();
      zarfGonder(a, () => kosu(ajanId, govde.etiket || kisa(govde.prompt, 60)));
    },
    ceo(metin) {
      const kosu_id = 'demo-ceo-' + Date.now();
      olayIsle({ zaman:new Date().toISOString(), tur:'ceo_basladi', kosu_id, ajan:'ceo', oda:'ceo' });
      return new Promise(coz => zamanla(4200, () => {
        const hedefler = [...new Set(YOL.filter(([re]) => re.test(metin)).map(([, id]) => id))].filter(id => ajanBul(id) && tetikUygun(id, metin)).slice(0, 2);
        const secilen = hedefler.length ? hedefler : ['arastirmaci'].filter(id => ajanBul(id));
        const adlar = secilen.map(id => ajanBul(id)?.ad).join(' ve ');
        olayIsle({ zaman:new Date().toISOString(), tur:'ceo_bitti', kosu_id, ajan:'ceo', oda:'ceo', durum:'basarili', sure_sn:4.2,
          cevap:adlar + ' bu işi alıyor. Bitince çıktıyı “CEO soruyor” kısmına koyarım, onayını beklerim.',
          baslatilan:secilen.map(id => ({ ajan:id })), reddedilen:[] });
        secilen.forEach((id, i) => zamanla(2200 + i * 450, () => kosu(id, kisa(metin, 60), 'ceo')));
        coz();
      }));
    },
    basla() {
      const once = (dk, tur, ek) => olayIsle({ zaman:new Date(Date.now() - dk * 60000).toISOString(), tur, ...ek });
      once(185, 'kosu_basladi', { kosu_id:'d-1', ajan:'veri', oda:'veri', etiket:'Sabah analizi' });
      once(183, 'kosu_bitti', { kosu_id:'d-1', ajan:'veri', oda:'veri', durum:'basarili', sure_sn:96, ozet:'Sabah analizi: 9 link ayıklandı; 2’si blog konusu olabilir. Talimat içeren 1 metin veri olarak işaretlendi.', hafiza_eklendi:[] });
      once(42, 'kosu_basladi', { kosu_id:'d-2', ajan:'sosyal-yazar', oda:'sosyal', etiket:'Haftanın postu' });
      once(41, 'kosu_bitti', { kosu_id:'d-2', ajan:'sosyal-yazar', oda:'sosyal', durum:'basarili', sure_sn:51, ozet:'Haftanın postu taslağı hazır: “Ofisim boştayken 0 token harcıyor.” İki varyasyon, paylaşılmadı.', hafiza_eklendi:['Postlarda emoji yok, ilk cümle kanca.'] });
      tokenEkle('veri', 'ofis', 41, 2310, 28400, 96200);
      tokenEkle('sosyal-yazar', 'ofis', 22, 1180, 14900, 51300);
      tokenEkle('blog-yazari', 'terminal', 380, 21400, 96500, 3412000);
      sayacYaz({ bugun_kosu:2, aktif_ajan:0, toplam_maliyet_usd:0, kosular:[
        { kosu_id:'d-1', ajan:'veri', durum:'basarili', sure_sn:96, maliyet_usd:0, kullanim:null },
        { kosu_id:'d-2', ajan:'sosyal-yazar', durum:'basarili', sure_sn:51, maliyet_usd:0, kullanim:null }] });
      if (!OTO) return;
      zamanla(300, () => kosu('tasarimci', 'Kapak fikirleri'));
      zamanla(900, () => kosu('gun-sonu', 'Bugünün 3 maddesi'));
      zamanla(1600, () => kosu('blog-yazari', 'Taslak yaz'));
      zamanla(2400, () => kosu('bekci', 'İndirilenleri denetle'));
      zamanla(1200, () => kosu('kod-inceleyici', 'Son değişiklikleri incele'));
      setInterval(() => {
        const uyuyan = AJANLAR.filter(a => a.durum === 'uyku' && a.id !== 'ceo' && !a.tetik_kelime);
        if (calisanlar().length >= 4 || !uyuyan.length) return;
        const a = uyuyan[Math.floor(Math.random() * uyuyan.length)];
        kosu(a.id, a.hazir_gorevler?.[0]?.etiket || 'görev');
      }, 7000);
    },
  };
}
