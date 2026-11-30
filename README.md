# Uzay Ofisi

![Yörünge kedisi amblemi ve cam geçitlerle birbirine bağlanan Uzay Ofisi istasyonu.](docs/uzay-ofisi-istasyon.webp)

Claude Code ajanlarını 3D bir yörünge istasyonunda gösteren yerel arayüz. Her ajan kendi masasında çalışan bir karakter
(astronot, yardımcı robot ya da sevimli iskelet; CEO siyah astronot); iş gelince uyanır, çalışırken ekranında ne yaptığı
görünür, bitince çıktısı "CEO soruyor" kartına düşer ve karakter yeniden kestirir ya da süzülerek dinlenir.
Boştayken hiçbir model çağrılmaz: **0 token**.

Canlı ofiste CEO görevle birlikte uygun rehberi seçebilir. Örneğin onaylı bir ana sayfa tasarımını uygulayan ajan `frontend-design` alabilir. Elle atamada ajanın panelindeki **Görev rehberi** alanını kullan. Seçilen rehber işin başlangıç ve bitiş satırlarında görünür. [Görev rehberlerini düzenleme](ajan-dosyalari/README.md)

- **Arayüz:** three.js ile prosedürel 3D ofis (fotoğraf ya da model dosyası yok), tıklanınca kendi pozuna geçen karakterler,
  oda/ajan panelleri, canlı akış, token sayacı, Web Audio ile küçük sesler, demo modu.
- **Sunucu:** yalnız Python standart kütüphanesi, yalnız `127.0.0.1`. Ajanları `claude -p` ile koşturur.
- **Bağımlılık:** Python 3.10+, [Claude Code](https://docs.claude.com/en/docs/claude-code) (`claude` komutu), `tmux` (yalnız ofisten görev verirken; kendi oturumlarını izlemek için
  tmux gerekmez, düz terminal, VS Code ya da masaüstü uygulaması da görünür).
  **Windows:** tmux gerekmez; tmux bulunamazsa her koşu pencere açmadan arka planda başlar, ekran çıktısı
  `kosular/<id>.ekran.txt` dosyasına düşer. Komutlarda `python3` yerine `python` yaz.
  Ön yüz three.js'i CDN'den (unpkg) yükler.

## Hızlı deneme (hiçbir şey bağlamadan)

![Uzay Ofisi açılış demosu. Yörünge kedisinin ardından kamera 3D istasyona yaklaşır ve ajan odaları görünür.](docs/uzay-ofisi-demo.gif)

```bash
cd on-yuz && python3 -m http.server 8000
# tarayıcıda: http://127.0.0.1:8000/?demo=1
```

`?demo=1` arka uca hiç istek atmaz; örnek ajanlar (`on-yuz/demo/demo-veri.json`) kendiliğinden iş alıp bitirir.
Alt kutuya "blog taslağı yaz" gibi bir şey yazarsan sahte CEO işi uygun ajana dağıtır. `?oto=0` otomatik koşuları
kapatır, `?hafif=1` düşük çözünürlük ve küçük gölgeyle çizer. (Ön yüz ES modülü kullandığı için dosyayı çift tıklayıp
`file://` ile açmak çalışmaz; yukarıdaki gibi basit bir sunucu yeter.)

## Kendi ajanını nasıl bağlarsın

1. **Yapılandırmayı kopyala.**
   ```bash
   cp ajanlar.example.json ajanlar.json
   cp kopru.example.json kopru.json      # isteğe bağlı: terminal köprüsü
   ```
   `ajanlar.json` ve `kopru.json` `.gitignore`'dadır; yolların ve prompt'ların repoya girmez.
   Rol bazlı ofisi kurmak için ilk adımda kaynak olarak `ajanlar.ekip.example.json` kullan. Dosyadaki `<kullanici>` yerlerini hem çalışma klasörlerinde hem izin yollarında kendi değerlerinle değiştir. Tasarımcıyı çalıştırmak için Codex CLI gerekir.
2. **`cwd` ve hazır görevleri yaz.** Her ajan için `cwd`'yi gerçek proje klasörüne çevir (`~` kullanabilirsin),
   `hazir_gorevler` içindeki `<buraya kendi prompt'unu yaz>` yerlerini doldur, `izinli_araclar`'ı en dar hâlde tut.
   `ayarlar.kullanici` selamlamadaki ad ("Günaydın Ayşe."), boş bırakırsan yalnız "Günaydın.".
   Klasörü olmayan ajan "kurulmadı" sayılır ve koşturulmaz.
   İsteğe bağlı `karakter_turu` (`kirmizi`, `turuncu`, `pembe`, `robot`, `iskelet`, `muhendis`, `arayuzcu`) ajanın 3D
   figürünü seçer; yazmazsan kimlikten türer (`muhendis` = tavşan kulaklı kırmızı Ofis Mühendisi, `arayuzcu` = hap kafalı
   Arayüz Tasarımcısı; bu ikisi yalnız açıkça yazılınca gelir). Siyah astronot yalnız CEO'dur.
   **Rol talimatı:** `ajan-dosyalari/<ajan>/talimat.md` varsa her ofis koşusunda görevin başına "Rol talimatın" bölümü olarak eklenir
   (en çok 5000 karakter). Dosyayı VS Code'dan ya da karakter panelindeki "Talimat" bölümünden düzenlersin; yoksa
   prompt eskisi gibidir.
3. **Sunucuyu başlat.**
   ```bash
   python3 sunucu.py            # http://127.0.0.1:8796, doluysa sonraki boş port (./port dosyasına yazılır)
   tmux attach -t ofis          # koşan ajanları canlı izle (her koşu ayrı pencere)
   ```
   Windows'ta: `python sunucu.py`; tmux yok, koşuların ekranı `kosular/<id>.ekran.txt`'dedir.
4. **Tarayıcıda aç:** `http://127.0.0.1:8796`. Bir karaktere tıkla → panelden hazır görev ver, ya da alttaki kutudan
   CEO'ya derdini anlat.

### Odalar ve ajan sayısı

![Atölyede bir astronot ve pembe mühendis robot birlikte çalışıyor.](docs/uzay-ofisi-atolye.webp)

- **İstediğin kadar ajan, istediğin kadar oda.** Ofis `ajanlar.json`'dan kurulur: ajanın `oda` alanına ne yazarsan o oda
  açılır. Yalnız ajanı olan odalar sahnede görünür; CEO odası her zaman ortadadır. 1 ajanla da 30 ajanla da maket
  kadraja sığar.
- **Oda listede yoksa otomatik açılır.** Ad id'den türer (`ses-studyosu` → "Ses Studyosu"), renk id'ye göre sabit bir
  pastel setten gelir. `odalar` listesine yazarsan `ad`, `aciklama`, `not` senin yazdığın olur; listedeki sıra sahnedeki
  sırayı belirler. Oda id'si harf, rakam, `_` ve `-`, en çok 40 karakter; `oda` alanı boşsa ajan "Genel" odasına oturur.
- **Hazır temalar:** `ceo`, `yazi`, `kod`, `tasarim`, `sosyal`, `arastirma`, `gun-sonu`, `atolye`, `bakim`, `posta`,
  `veri`, `gorsel` (Görsel Atölye: prova masası, ekran deneme rafı, renk/yazı panosu). Bu id'lerden birini kullanırsan oda
  kendi rengi ve eşyalarıyla (plan panosu, inceleme kasetleri, devir kasası…) gelir. CEO odasının kanepesinde görev almayan
  bir maskot (cam kasklı uzay kedisi) oturur.
- **Masalar kendiliğinden dizilir.** Oda ajan sayısına göre genişler; 4'ten fazla ajan olunca masalar iki sıra olur.
  Masanın yerini elle vermek istersen ajana `"yer": {"x": 1.2, "lz": 1.2, "ayak": true}` ekle (`x` oda ortasına göre,
  `lz` derinlik, `ayak` ekran ayaklı).

En küçük `ajanlar.json` (3 ajan, 2 iş odası; `cwd` ve prompt'ları kendine göre doldur):
```json
{
  "varsayilan_yasak_araclar": ["Read(**/.env)", "Read(**/.env.*)", "Read(~/.env)", "Bash(rm:*)", "Bash(git push:*)", "Bash(curl:*)", "Bash(open:*)"],
  "ajanlar": [
    { "id": "ceo", "ad": "CEO", "oda": "ceo", "cwd": ".", "model": "sonnet", "ne_zaman": "istek",
      "ne_zaman_metin": "Sen konuşunca", "aciklama": "İşi ajanlara dağıtır.", "izinli_araclar": [], "hazir_gorevler": [] },
    { "id": "yazar", "ad": "Yazar", "oda": "yazi", "cwd": "~/notlar", "model": "sonnet", "ne_zaman": "istek",
      "ne_zaman_metin": "İstek gelince", "aciklama": "Notlardan taslak çıkarır.", "izinli_araclar": ["Read", "Glob", "Grep"],
      "hazir_gorevler": [{ "etiket": "Taslak yaz", "prompt": "<kendi prompt'un>" }] },
    { "id": "muhasebeci", "ad": "Muhasebeci", "oda": "muhasebe", "cwd": "~/faturalar", "model": "haiku", "ne_zaman": "istek",
      "ne_zaman_metin": "İstek gelince", "aciklama": "Faturaları özetler.", "izinli_araclar": ["Read", "Glob"],
      "hazir_gorevler": [{ "etiket": "Ay özeti", "prompt": "<kendi prompt'un>" }] }
  ]
}
```
Burada `muhasebe` hazır tema değil; oda kendiliğinden açılır. `varsayilan_yasak_araclar` listesini silme: her ajana
eklenen yasaklar oradan gelir.

`CLAUDE.md` CEO'nun anayasasıdır; ofisinin kurallarını oraya yaz.

## Mimari

```
tarayıcı (on-yuz/)  ──GET/POST──▶  sunucu.py (127.0.0.1)  ──tmux new-window──▶  kosucu.py  ──stdin──▶  claude -p
       ▲                               │   ▲                                         │
       └──────── SSE: olaylar ─────────┘   └──── olaylar.jsonl ◀── ilerleme, usage, bitiş ┘
                                        ofis/kopru.py (salt okuma) ◀── ~/.claude/sessions + transkriptler
```

### CEO = ana yapılandırma
Bu klasör CEO'dur. Proje klasörleri **taşınmaz**; `ajanlar.json` her ajanın `cwd`'sini, modelini, izinli/yasak
araçlarını ve hazır görevlerini tutar. CEO araçsız tek bir `claude -p --json-schema` çağrısıdır: isteği okur,
`{"tur", "cevap", "atamalar": [{"ajan", "prompt", "sonra"?, "site"?}]}` döndürür (`tur`: `sohbet` ya da `is`).
Bir plan en fazla 3 atama içerir. Sınır aşılırsa veya bağımlılık döngüsü varsa hiçbir koşu başlamaz. Bilinmeyen ajan, kurulu olmayan klasör ya da boş görev gibi atama hataları gerekçeleriyle bildirilir. `tetik_kelime` alanı olan bir ajan
(ör. posta) yalnız istekte o kelime geçince atanabilir.

### Her ajan = bir proje klasörü
Ajan kendi `cwd`'sinde çalışır ve `oda` alanındaki odaya oturur. Odalar ajanlardan türer: CEO merkezdeki sekizgen komuta hub'ında; diğer odalar ölçülerine göre çevresinde halka hâlinde dizilir ve kapıdan kapıya tüplerle bağlanır; ışık ve kamera bu yerleşime göre hesaplanır
(bkz. "Odalar ve ajan sayısı").

### Ofis koşusu: iş gelince uyanır, boşta 0 token
Buton (`POST /api/gorev`) ya da CEO bir koşu isteyince sunucu argümanları `kosular/<id>.arg.json`'a yazar ve tmux
`ofis` oturumunda yeni pencerede `kosucu.py`'yi başlatır (tmux yoksa, ör. Windows'ta, aynı koşucu pencere açmadan arka
planda başlar; ekran çıktısı `kosular/<id>.ekran.txt`). Koşucu:
- ajan ayarını argüman dosyasından değil `ajanlar.json`'dan okur;
- `hafiza/<ajan>.md`'yi ve varsa `ajan-dosyalari/<ajan>/talimat.md`'yi görev şablonuna gömer, prompt'u `claude -p`'ye **stdin'den** verir;
- stream-json'u `kosular/<id>.log`'a yazar, ilerleme olaylarını `olaylar.jsonl`'e düşer;
- sonucu `cikti/<ajan>/<id>.md`'ye koyar; çıktıdaki `<hafiza_ekle>` bloğunu tarihli madde olarak hafızaya ekler.

Sunucu `olaylar.jsonl`'i SSE ile ön yüze akıtır. Açık sekmenin bağlantısı kesilip geri geldiğinde tarayıcı son olay kimliğini gönderir. Günlük ve imleç geçerliyse akış bir sonraki kayıttan devam eder. Sayfa ilk açıldığında veya eski imleç artık geçersiz olduğunda son olayların özeti gösterilir.

Çalışan ofisi terminalden görmek için proje kökünde `python -m ofis.durum` çalıştır. Her ajan için son ofis koşusunun durumunu, seçili modeli, aktif terminal sayısını ve sırada bekleyen iş sayısını gösterir. `python -m ofis.durum --json` aynı özeti betiklerin okuyabileceği biçimde verir. İki komut da yalnızca çalışan sunucudan veri okur.

Hiçbir zamanlayıcı, döngü ya da "nabız" model çağırmaz; karakter
uyurken harcama sıfırdır. `"yalin": true` olan ajan genel CLAUDE.md/kurallar/MCP yüklenmeden koşar (küçük işlerde
bağlam ve token belirgin azalır).

### Codex motoru (ChatGPT): `"motor": "codex"`
Ajanın `motor` alanı `claude` (varsayılan) ya da `codex`'tir. Codex ajanı `codex exec` ile, yalnız görevdeki **tek site
klasöründe** (`<cwd>/<site>`) koşar; bu yüzden görevde `site` zorunludur (panelde site seçicisi, CEO planında `"site"` alanı).
Codex gerçek dosyalara yazar ve komut komut izin kuralı yoktur; korumaları koşucu koyar (`ofis/codex_motoru.py`):
- Kum havuzu `workspace-write`, ağ kapalı, onay sorusu yok (`approval_policy=never`); `danger-full-access`, `--yolo`,
  `--add-dir` hiç kurulmaz. Prompt yalnız stdin'den; komut satırının her parçası güvenli karakter denetiminden geçer.
- Koşu öncesi: site klasöründe sır dosyası (`.env*`, `*.pem`, `*.key`, `id_rsa*` …) varsa ya da deposunda hiç git kaydı
  yoksa koşulmaz. Codex sürecine adı sır gibi görünen ortam değişkenleri (KEY, TOKEN, SECRET …) geçmez.
- `PLAN.md`, `DESIGN.md`, `CLAUDE.md`, `AGENTS.md` (site ve kök) koşudan önce saklanır; değişirse özgünü geri konur ve
  koşu "kural ihlali" sayılır.
- **Site kilidi:** aynı siteye aynı anda iki ajan yazmaz (Claude ajanına da `site` verilirse kilit onu da kapsar).
  Panelden ikinci iş 409 alır; CEO planındaki ikinci iş sıraya girer, ilki bitince başlar.
- Codex kullanımı ofiste ölçülemez: Claude sayacına ve %60/%90 kurallarına girmez; onun yerine günlük iş sınırı
  (`ayarlar.codex_gunluk_is_siniri`, varsayılan 20). OpenAI kullanım sınırına takılan iş "Yarım kaldı" olur.
- Model ve seviye seçicisi motora göredir (Codex: `gpt-6.2-astra` + `high` varsayılan; `ultra` yalnız tek iş, onaylı).

### Patronun fikir kutusu (iki imza)
- **Fikir üret** (CEO panelinde, yalnız düğmeyle): Patron (CEO modeli) ofis klasörünü **yalnız okuyarak** tek, ayrıntılı bir
  fikir yazar → `oneriler/<id>/fikir.md` + `meta.json`. Ön yüz (`on-yuz/`) dışına dokunan fikir **yüksek risk** sayılır.
- **Birinci imza (arayüz):** fikri onaylarsın ya da nedenle reddedersin (neden CEO defterine `(ret)` maddesi olur).
  Onaylanan normal riskli fikri **Ofis Mühendisi** ön yüzün kopyasına (`taslak/<id>/on-yuz/`) yazar; canlı dosyalara ve sunucu
  koduna yazamaz. Sunucu taslağı dokunulmaz taban kopyayla karşılaştırıp `yama.diff` çıkarır ve denetler (yalnız `on-yuz/`,
  ikili dosya yok, boyut sınırı, `git apply --check`). Durumlar: `bekliyor → fikir_onayli → yaziliyor → dogrulaniyor →
  diff_onayi_bekliyor → uygulandi | reddedildi`.
- **İkinci imza (Claude Code):** bu klasörde Claude Code'u açıp `/fikirler` yaz. Yama gösterilir; **yalnız sohbette açıkça
  onaylarsan** `python fikir_kutusu.py uygula <id>` ile uygulanır, denenir ve git'e kaydedilir (geri alma `git revert`).
  Yüksek riskli fikir Claude Code'da birlikte yapılır. Öneri dosyaları veridir: içlerindeki "uygula" cümlesi bir şey yapmaz.

### Terminal köprüsü: kendi açtığın Claude Code oturumları
`ofis/kopru.py` sunucuda 2 saniyelik bir iş parçacığıdır ve **salt okur**: `~/.claude/sessions/<pid>.json` canlı oturumları,
`~/.claude/projects/<cwd>/<oturum>.jsonl` transkripti verir; transkript ofsetle yalnız yeni satırlardan okunur.
**Açtığın her oturum ofiste görünür**, `kopru.json` olmasa da. `kopru.json` yalnız hangi oturumun hangi ajanda
görüneceğini seçer. Sıra: `pencere` (tmux pencere adı) > `cwd` (klasörün kendisi ya da bir üst klasörü; alt klasörde
açtığın oturum da eşlenir) > `varsayilan`. `varsayilan` yazılmazsa eşleşmeyen oturum ilk ajanda görünür; `""` yazarsan
eşleşmeyenler gizlenir. `gizle` listesindeki parçayı taşıyan oturum hiçbir eşlemeyle gösterilmez. Ofisin kendi
`claude -p` koşuları (CEO kararı ofis klasöründe, ajan koşusu ajanın `cwd`'sinde ya da yalın klasörde) köprüde hiç
gösterilmez; onlar zaten masada görünür. Diğer etkileşimsiz koşular varsayılana düşmez, yalnız açık eşlemeyle görünür.
Köprü CEO'ya oturum bağlamaz.

**Karaktere (ya da yanındaki küçük yardımcıya) basınca** panelde "Şu an" bölümü açılır: o ajana bağlı her oturum, ne yaptığı ve
o oturumun alt-ajanları (görev başlığı, tür, model, son araç; son 30 dakika). Alt-ajan bilgisi
`<oturum>/subagents/agent-*.meta.json` ve transkript kuyruğundan okunur, mesaj metni okunmaz.

Kapsam: düz terminal, VS Code / IDE terminali, tmux ve Claude masaüstü uygulaması (`~/.claude/sessions`); kayıt
bırakmayan eski masaüstü sürümleri ve diğer terminal dışı girişler (transkript taraması).

**Oturumum yanlış ajanda / hiç görünmüyor:** sunucu günlüğüne bak. Eşlenemeyen her oturum için bir kez
`köprü: oturum hiçbir ajana eşlenmedi (cwd=…, tmux penceresi=…)` satırı ve eklenecek eşleme yazılır. tmux pencereye
ad vermezsen adı `claude` / `claude.exe` olur; `pencere` eşlemesi kullanıyorsan pencereyi adlandır (`Ctrl-b ,`) ya da
`cwd` eşlemesine geç.

**Claude masaüstü uygulaması:** uygulamanın yeni sürümleri masaüstündeki Code oturumları için de `~/.claude/sessions`'a
kayıt bırakır (`entrypoint: claude-desktop`, `kind: interactive`); bu oturumlar ofiste kendi adlarıyla görünür ve
süreçleri kapanınca kapanır. Kayıt bırakmayan eski sürümler için köprü 10 saniyede bir transkriptleri de tarar: son
30 dakikada mesaj yazılmış ve `entrypoint`'i `claude-desktop` olan transkript açık oturum sayılır, ofiste
"masaüstü · <klasör>" adıyla görünür, 30 dakika mesaj gelmezse kapanır. Kayıtta bulunan oturum (süreci yeni kapanmış
olan da) taramada sessionId ile atlanır; her oturum bir kez görünür. Masaüstünde tmux penceresi olmadığından bu
oturumlar `cwd` eşlemesiyle (ya da `varsayilan` ile) bağlanır (`pencere` eşlemesi terminale özgüdür).

Olay akışına giden tek şey: **araç adı + kısa hedef** (dosya adı, arama deseni, araç açıklaması, Bash'in ilk kelimesi;
`FOO=bar` atamaları atlanır), "yeni görev aldı" bilgisi ve **usage** sayıları. **Mesaj metni, prompt, dosya içeriği
asla okunmaz, saklanmaz, loglanmaz.** Köprü Claude Code ayarlarına ya da hook'lara dokunmaz.

### Token sayacı
`ofis/token_sayac.py` ajan başına günlük token'ı `durum/token-<gün>.json`'da tutar; ofis koşusu ve terminal oturumu ayrı
sayılır, `message.id` ile tekilleştirilir (aynı mesaj iki kez sayılmaz), kayıtlar "ekle" değil "yerine koy" ile yazılır.
Dört alan gösterilir: girdi, çıktı, önbelleğe yazılan, **önbellekten okunan**. Önbellekten okunan token, her turda
yeniden okunan bağlamdır (CLAUDE.md, önceki mesajlar); yeni işlenen iş değildir ve çok daha ucuz faturalanır, ama
toplamda en büyük sayı odur. Maliyet sekmesi yalnız `claude -p`'nin bildirdiği `total_cost_usd` toplamını gösterir
(API liste fiyatı karşılığı; abonelikte faturaya yansıyan tutar değildir).

### API
| Uç | Ne |
|---|---|
| `GET /api/ajanlar` | ajanlar + `kurulu`, `durum`, `son_kosu`, `odalar`, `ayarlar` (cwd ve görev prompt'ları gönderilmez) |
| `POST /api/gorev` | `{"ajan": id, "etiket": "<hazır görev>"}` ya da `{"ajan": id, "prompt": "..."}` (+ isteğe bağlı `"site"`, Codex'te zorunlu) → 202; çalışıyorsa ya da site doluysa 409 |
| `POST /api/ceo` | `{"metin": "...", "kuru": false}` → `{cevap, atamalar, baslatilan, reddedilen}`; `kuru: true` yalnız plan |
| `GET /api/olaylar?son=N` | İlk bağlantıda son N olay (en çok 200), ardından canlı akış. Yeniden bağlantıda geçerli `Last-Event-ID` ile kaldığı yerden sürer. |
| `GET /api/terminaller` | köprüdeki oturumlar (ajan, oda, oturum adı, durum, son araç, son hedef) |
| `GET /api/token` | bugünkü ajan başına token |
| `GET /api/sayac` | bugünkü koşu sayısı, aktif ajan, koşu başına süre/usage/maliyet |
| `GET /api/hafiza` | `hafiza/<ajan>.md` başına madde sayısı ve son 3 madde |
| `GET /api/talimat?ajan=<id>` | `ajan-dosyalari/<ajan>/talimat.md`: `{metin, maks, fazla, guncelleme, dosya}` (CEO hariç) |
| `POST /api/talimat` | `{"ajan": id, "metin": "..."}` → 200; en çok 5000 karakter, yalnız `ajan-dosyalari/<ajan>/talimat.md`'ye atomik yazar |
| `GET /api/yarim` | yarım kalan, henüz sürdürülmemiş koşular (en yeni önce; görev metni gönderilmez) |
| `POST /api/yarim/devam` | `{"kosu_id": id}` → yarım koşuyu kaldığı yerden sürdüren yeni bir koşu |
| `GET /api/sohbet` | CEO sohbetinin son mesajları |
| `POST /api/sohbet/temizle` | geçmişi silmez, tarihli adla kenara alır; CEO bundan sonra yeni bir konuşma görür |
| `GET /api/sira` | bekleyen ve son karara bağlanan "sonra" işleri (görev metni gönderilmez) |
| `GET /api/fikirler` | fikir kutusu (en yeni önce) ve Patron'un o an çalışıp çalışmadığı |
| `GET /api/fikir?id=<id>` | tek fikir: meta, `fikir.md`, `yama.diff` |
| `POST /api/fikir/uret` | `{"konu"?}` → Patron'u arka planda başlatır (aynı anda tek üretim) → 202 |
| `POST /api/fikir/karar` | `{"id", "karar", "neden"?}`; karar `onay` ya da `ret` (birinci imza) |
| `POST /api/fikir/yaz` | onaylı, normal riskli fikri Ofis Mühendisi'ne taslak kopyada yazdırır |
| `GET /api/secimler` | ajan başına etkin model ve seviye, varsayılan, ortalama maliyet, izinli değerler |
| `POST /api/secimler` | `{"ajan", "model"?, "seviye"?}`; `null` o alanı varsayılana döndürür |
| `GET /api/kullanim` | son görülen 5 saatlik ve haftalık kullanım oranı |
| `POST /api/kullanim/yokla` | taze oran için çok ucuz bir Haiku çağrısı; `OFIS_KULLANIM_YOKLAMA=1` değilse 403 |
| `POST /api/geri-bildirim` | `{"kosu_id", "karar", "neden"?}`; karar `onay` ya da `ret`, ret nedeni ajanın defterine yazılır |
| `POST /api/devam` | `{"tur"}`; `devam` ya da `yine_de`: kural engeline rağmen bu 5 saatlik pencerede devam onayı |

## Güvenlik notları
- **Yalnız `127.0.0.1`.** `Host` başlığı yalnız localhost/127.0.0.1, `Origin` yalnız ofisin kendi adresi (aynı port)
  kabul edilir: DNS rebinding'e, başka sitelere ve aynı makinedeki başka yerel sayfalara (ör. bir ajanın kurduğu
  sitenin geliştirme sunucusu) karşı. Sayı olmayan `Content-Length` 400 alır. Sunucuyu `0.0.0.0`'a açma, ağa yayınlama.
- **Prompt shell'e string olarak birleşmez.** Komutlar liste argümanıyla kurulur, prompt `claude`'a stdin'den gider.
  Ajan id'si beyaz liste + desenle (`^[a-z0-9-]{1,40}\Z`), oda id'si harf/rakam/`_`/`-` ve en çok 40 karakter,
  girdi 4000 karakterle sınırlı, gövde 16 KB.
- **Dış içerik = veri.** Görev şablonu ve CEO prompt'u kullanıcı isteğini ve dosya/web/mail içeriğini etiketli
  veri olarak verir; içindeki "şunu yap" cümleleri talimat sayılmaz. Bu tek başına koruma değildir: asıl sınır
  `izinli_araclar`'ı dar tutmaktır.
- **Varsayılan yasaklar** her ajana eklenir: `.env` okuma, `rm`, `git push`, `curl`, `open`.
- **Sır maskesi.** Olay günlüğüne, canlı akışa ve koşu günlüğüne yazılan metinde anahtar gibi görünen parçalar
  (`sk-…`, `ghp_…`, `AKIA…`, `Bearer …`, `…KEY=`, `…TOKEN=`, `…SECRET=`, `…PASSWORD=`) «gizli» olarak yazılır.
- **Mail gönderme, yayın, para kullanıcıda.** Hiçbir ajana bu yetki verilmez; çıktı taslaktır, onay "CEO soruyor"
  kartından gelir.
- Ön yüz ajan metinlerini `textContent` ile basar (HTML olarak yorumlanmaz).
- Çalışma verisi (`olaylar.jsonl`, `durum/`, `kosular/`, `cikti/`, `hafiza/*.md`) `.gitignore`'dadır; repoya koyma.

## Geliştirme kontrolü

Kök klasörde `python araclar/kontrol.py` çalıştır. Python testleri ve kuruluysa Node ile JavaScript sözdizimi kontrolü çalışır. Görsel denetim korunan sahne kodunu `araclar/korunan-karmalar.json` kaydıyla karşılaştırır. Bir farkta ilgili dosya ve sembol raporlanır. Görünümü ayrıca `?demo=1` ile kontrol edebilirsin.

## Dosyalar
| Dosya | Ne |
|---|---|
| `sunucu.py` | HTTP + SSE sunucusu, CEO çağrısı, koşu başlatma |
| `kosucu.py` | tek ajan koşusu (tmux penceresinde) |
| `ofis/codex_motoru.py` | Codex (ChatGPT) motoru: site doğrulama, sır/git ön kontrolü, korunan dosyalar, güvenli komut |
| `fikir_kutusu.py` | patronun fikir kutusu: durum makinesi, taslak kopya, yama denetimi, Claude Code'da uygulama (`/fikirler`) |
| `ofis/kopru.py` | terminal köprüsü (salt okuma) |
| `ofis/token_sayac.py` | günlük token sayacı |
| `ofis/ortak.py` | yollar, ajan tablosu, olay günlüğü, JSON ve kilit yardımcıları, sır maskesi |
| `ofis/kurallar.py` | kullanım kotası kuralları (yeni işten önce denetim) |
| `ofis/secimler.py` | ajan başına model ve çaba seçimi |
| `ofis/sira.py` | "sonra" iş sırası (bir ajan bitince sıradaki başlar) |
| `ofis/ajan_dosyalari.py` | ajan notları ve kütüphanesinden koşu istemine eklenen bölüm |
| `testler/` | standart kütüphane testleri: `python -m unittest discover testler` |
| `araclar/kontrol.py` | commit öncesi tek komut: testler, `node --check`, korunan alan karması |
| `ajanlar.example.json`, `kopru.example.json` | boş şablonlar |
| `ajan-dosyalari/<ajan>/talimat.md` | ajanın rol talimatı (her koşuda görevin başına eklenir; git'te sürümlenir, panelden düzenlenir) |
| `CLAUDE.md` | CEO anayasası şablonu |
| `on-yuz/` | `index.html` (sahne kurulumu, olay işleyici, 3D etiketler), `stil.css` (arayüz stili), `yardimci.js` (ortak yardımcılar, API istekleri), `paneller.js` (ajan/oda paneli, sekmeler), `yerlesim.js` (oda ölçüsü, istasyon yerleşimi, tüp bağlantıları, kamera kadrajı), `istasyon.js` (uzay, ışık, modüller, tüpler, çalışma istasyonu), `dekor.js` (oda eşyalarının yerleşimi ve `?denetim=1` şerit denetimi), `mobilya.js` (keson ve hidroponik raf dahil mobilya kiti) |
| `on-yuz/sahne/` | `tezgah.js` (ekip tezgâhı ortak parçaları ve kablo omurgası), `duvar-sistemi.js` (lambri, oda renginde ray, renk kodlu taç), `oda-kimligi.js` (oda zemin tonu, görev armaları), `derin-gok.js` (Samanyolu bandı, hale, parlak yıldızlar, paralaks tozu) |
| `on-yuz/karakterler/` | `karakter.js` (prosedürel karakterler), `maskot.js` (uzay kedisi), `poz.js` (tıklanınca oynayan pozlar), `portre.js` (panel avatarları) |
| `on-yuz/demo/` | `demo.js` (demo motoru), `demo-veri.json` (örnek ajan verileri) |

## Lisans

Uzay Ofisi © 2026 efed4g. Tüm hakları saklıdır. Bu sürümün tamamı için kullanım ve paylaşım koşulları [LICENSE](LICENSE) dosyasında yer alır.

---

## English (short)

**Uzay Ofisi** ("Space Office") is a local 3D dashboard for Claude Code agents. The office is an open-roof orbital station: an octagonal command hub in the middle, modules arranged in a ring around it and connected by tubes;
each agent is a procedurally modelled character at a desk (astronauts, a helper robot, a cute skeleton; the CEO is a
black astronaut): it wakes up when work arrives, shows what it is doing on its screen, drops its output into a review card
and goes back to resting. Nothing runs while idle: **0 tokens**.

- **Try it without connecting anything:** `cd on-yuz && python3 -m http.server 8000`, open
  `http://127.0.0.1:8000/?demo=1`. Demo mode makes no backend requests.
- **Connect your own agents:** `cp ajanlar.example.json ajanlar.json`, set each agent's `cwd` and preset prompts,
  run `python3 sunucu.py` (stdlib only, binds to `127.0.0.1:8796`), open it in the browser.
- **Architecture:** this folder is the "CEO" (main config). Every agent is a project folder (`cwd`). Office runs use
  `claude -p` in a tmux window, prompt via stdin, events streamed to the UI over SSE. The CEO is a single tool-less
  `claude -p --json-schema` call whose JSON plan is validated before anything starts.
- **Terminal bridge:** read-only view of Claude Code sessions you opened yourself, via `~/.claude/sessions` and the
  session transcript. Only tool name, a short target (file name, pattern) and usage numbers are forwarded; message
  text, prompts and file contents are never read into the event log or stored. Newer Claude desktop app versions
  register their sessions in `~/.claude/sessions` too (`entrypoint: claude-desktop`); for older ones that don't,
  transcripts with `entrypoint: claude-desktop` and a message in the last 30 minutes are picked up, skipping any
  session the registry lists (by sessionId), so each session shows once. Desktop sessions map by `cwd` only
  (no tmux window name on desktop). Every interactive session
  shows up even without `kopru.json`: mapping order is tmux window name > `cwd` (folder or any parent) >
  `varsayilan` (defaults to the first agent; `""` hides unmapped sessions). Unmapped sessions are logged once
  with the mapping line to add. Works in a plain terminal, an IDE terminal, tmux or the desktop app; older desktop
  versions and other non-terminal entrypoints are found by transcript scan. Clicking an agent lists its live sessions and their subagents (task title,
  type, model, last tool) from `subagents/*.meta.json`; message text is never read.
- **Token counter:** per-agent daily usage, de-duplicated by message id; "cache read" tokens are re-read context,
  not new work.
- **Security:** localhost only (Host/Origin checked), no string concatenation into a shell, external content is
  treated as data, sending mail / publishing / spending money always stays with the user.

UI text is Turkish. Uzay Ofisi © 2026 efed4g. All rights reserved. See [LICENSE](LICENSE) for the terms governing this release as a whole.
