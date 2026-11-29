# Uzay Ofisi için görev bazlı skill seçimi

Birlikte değerlendirmek için taslak · 28 Kasım 2026

Bir kullanıcı isteği geldiğinde CEO önce kimin ne teslim edeceğini belirler. Uzmanlık gerektiren bir adım varsa, ilgili ajana yalnız o adımın rehberini verir. Önerim ilk denemeyi tasarım ve tarayıcı testiyle yapmak. İkisinde de çıkan işi ekranda görüp kalitesini değerlendirebiliriz.

## Bugünkü ofiste nereden başlamalı?

- **CEO’nun bilgi kaynağı.** Kök `CLAUDE.md` görev dağıtım kurallarını taşıyor. `sunucu.py` içindeki `ceo_promptu` ajan listesini, defteri, yakın konuşmayı ve isteği bir araya getiriyor. CEO’nun Claude çağrısında araç listesi boş. `ajan-dosyalari/ceo/kutuphane/` içine bir repo koymak, içindeki skill’leri CEO’ya tanıtmaz. Katalog özetini sunucunun bu çağrıya eklemesi gerekir.
- **Ajanların bugün aldığı metin.** `kosucu.py` rol talimatını ve ajana ait ek dosyalar bölümünü hem Claude hem Codex girdisine katıyor. `ofis/ajan_dosyalari.py` kütüphaneden dosya adlarını ve kısa açıklamaları, güncelleme notlarından ise metni alıyor. Bu incelemede dokuz klasörün her biri için `bolum` çıktısı **0 karakterdi**. Sekiz rol talimatı yaklaşık 500–1.500 karakter. Bugün boş olan klasörleri budamanın getirisi yok. Büyüdüğünde bütün kataloğu her göreve eklemekten kaçınmak daha değerli.
- **İlk somut tasarruf adayı.** `planlayici/talimat.md` yeni bir tasarım önerirken bütün sitelerin `DESIGN.md` dosyalarını okumayı istiyor. Proje sayısı arttıkça tek bir planın okuma yükü de büyüyor. Her sitenin onaylı tasarım fikrini bir cümleyle kaydetmeyi, benzerlik varsa yalnız en yakın örnekleri açmayı öneriyorum. Tasarımın özgünlüğünü kontrol etme amacı böylece korunur.
- **İki rol aynı dosyaya yönelebilir.** Mevcut `frontend` ve `tasarimci` talimatlarının ikisi de görünüm ve yerleşimle ilgileniyor. Görsel hiyerarşi veya sanat yönü değişiyorsa tasarımcı, form davranışı veya veri bağlama değişiyorsa frontend sorumlu olsun. Biri işi tek başına bitirebiliyorsa diğeri için koşu açmaya gerek yok.
- **Devir zaten var.** `ofis/sira.py` içindeki `bagimli_prompt` bağımlı işe önceki ajanın çıktı yolunu ve kısa özetini veriyor. Aynı geçmişi yeni bir ajana tekrar özetletmek yerine mevcut devri kullanalım. Bir siteye aynı anda yazma ve plan onayı kuralları bugün de geçerli.

## Diğer projelerden aldığımız kararlar

| Kaynak | Sistem nasıl çalışıyor? | Uzay Ofisi’ne uyarlama |
|---|---|---|
| [Paperclip görev modeli](https://github.com/paperclipai/paperclip/blob/master/doc/GOAL.md) ve [ajan prosedürü](https://github.com/paperclipai/paperclip/blob/master/skills-releases/paperclip/v0/SKILL.md) | İşin bir sahibi var. Belirli bir iş için uyandırılan ajan doğrudan o işe geçebiliyor. Harcama ayrıca izleniyor. | Her teslimin sahibi belli olsun. Görev ve dosya zaten biliniyorsa ajana yeniden görev keşfi yaptırmayalım. |
| [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents) ve [Star Office UI](https://github.com/ringhyacinth/Star-Office-UI) | İlki çalışma durumunu araç olaylarından veya oturum kayıtlarından çıkarıyor. İkincisi çalışma durumlarını ofisteki konum ve animasyonlara eşliyor. | Ofisteki hareketi mevcut koşu olayları besleyebilir. Bir karakterin ne yaptığını göstermek için yeni bir model çağrısı gerekmez. |
| [Vercel Labs find-skills](https://github.com/vercel-labs/skills/blob/main/skills/find-skills/SKILL.md) | `npx skills find` aday arıyor. Kurulum ayrı bir komut. Aramayı yayıncıyla sınırlamak mümkün. | Yeni uzmanlık ihtiyacı çıktığında keşif için kullan. Tekrarlanan görevlerde yerel, doğrulanmış seçimi kullan. |
| [Claude Code skills](https://code.claude.com/docs/en/skills) ve [Agent Teams](https://code.claude.com/docs/en/agent-teams) | Skill’lerin varsayılan davranışında önce açıklama, seçildiğinde tam talimat yükleniyor. Takımdaki her aktif ajanın kendi bağlamı var ve toplam token kullanımı büyüyor. | Kataloğu kısa tut. Bir görevi ancak ikinci kişinin ayrı ve doğrulanabilir bir teslimi varsa böl. |
| [gstack tasarım akışları](https://github.com/garrytan/gstack/blob/main/docs/skills.md) ve [Anthropic frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) | gstack tasarım yönü belirleme ile çalışan ekran incelemesini ayırıyor. Anthropic tasarım kararlarını hedef kitleye ve içeriğe bağlatıyor. | Mevcut sitelerde yönü onaylı `DESIGN.md` versin. Tasarımcı bitmiş görünümü gerçek içerikle kontrol etsin. |

Hatırladığın token aracını isim vermeden kesinleştiremiyorum. Benzer iki seçenek var. Topluluk projesi `oh-my-claudecode` içindeki `ecomode` geliştiricisinin kaydına göre kaldırılmış. `context-mode` ise büyük araç çıktılarını yerelde tutup ilgili parçayı aratıyor. Bizde önce uzun test günlüklerinin veya doküman okumalarının giderdeki payını ölçmek, eklentinin getirisini değerlendirmeyi mümkün kılar. [Ecomode değişiklik kaydı](https://github.com/Yeachan-Heo/oh-my-claudecode/issues/737) · [context-mode](https://github.com/mksglu/context-mode)

## İlk katalog ve atama örnekleri

| Kullanıcı isteği | Sorumlu ve teslim | Skill seçimi |
|---|---|---|
| “Bu butondaki yazım hatasını düzelt.” | Frontend metni düzeltir ve düğmenin davranışını kontrol eder. | Boş |
| “Onayladığım konser sitesi tasarımını ana sayfaya uygula.” | Tasarımcı gerçek etkinlik içeriğiyle ana görünümü teslim eder. | `frontend-design` |
| “Form mobilde gönderiliyor mu, hata mesajı görünüyor mu?” | Test yazarı mevcut yerel test ortamında akışı doğrular ve sonucu bildirir. | Python Playwright ve tarayıcı hazırsa `webapp-testing` |
| “API’ye alan ekle, eskiden kaydedilmiş kayıtlar açılmaya devam etsin.” | Backend alanı uygular. Ayrı regresyon testi istenmişse test yazarı önceki çıktıyı alır. | Bu başlangıç kataloğunda ikisi için de boş |
| “Bu ofise PDF üretimi için uygun bir skill bul.” | Araştırmacı kaynak, kullanım koşulu, ihtiyacı karşılayan bölüm ve araç gereksinimini bildirir. | Salt okunur keşif. CEO onaylanmış kataloğa alındığında bu skill’i atayabilir. |

İlk iki aday doğrudan yayıncının deposunda bulunuyor. `frontend-design` görsel kararlar için uygun. `webapp-testing` yerel web uygulamasını Python Playwright ile çalıştırıp tarayıcı davranışını gözlemlemek için uygun. Tarayıcı ve gereken bağımlılık hazır değilse ajan mevcut araçla doğrulayabildiğini teslim eder ve eksik kontrolü belirtir. [frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) · [webapp-testing](https://github.com/anthropics/skills/blob/main/skills/webapp-testing/SKILL.md)

## CEO için önerilen kısa Markdown metni

> Görevin sahibini istenen teslimata göre seç. Katalogdaki bir skill bu teslimin belirli bir adımını iyileştiriyorsa kimliğini o ajanın atamasına ekle. Basit işte listeyi boş bırak. Normalde bir skill yeter. İkinci skill ancak ayrı bir kabul ölçütü karşılıyorsa eklenebilir.
>
> Atamada hedefi, ilgili dosyayı ve tamamlanma ölçütünü yaz. Çalışanın rolü, araçları ve site sınırı seçime uygun olsun. Bağımlı işe `sonra` ver. Önceki teslimden yalnız gereken sonucu aktar.
>
> Katalogda uygun eşleşme yoksa görev mevcut araçlarla tamamlanabiliyorsa doğrudan ata. Eksik uzmanlık teslimi etkiliyorsa araştırmacıya ihtiyacı ve aday seçme ölçütünü ver.

## Tasarımcı için önerilen kısa Markdown metni

> Onaylı `DESIGN.md` içinden bu görünümü ilgilendiren kararları oku. İlk bakışta kullanıcı neyi anlamalı ve hangi eylemi bulmalı? Düzen, tipografi ve bir ayırt edici görsel kararla bunu görünür kıl. Kararı gerçek içerikle dene.
>
> 360 ve 1440 piksel genişlikte ana eylemi, metin okunaklılığını, taşmayı ve dokunma hedefini kontrol et. Etkileşim değiştiyse klavye odağını ve ilgili hata, boş ya da yüklenme durumunu dene. Hareket eklediysen azaltılmış hareket tercihinde aynı bilgiye erişilebilsin.
>
> Ofisin kendisi üzerinde çalışıyorsan mevcut karakterleri, dekorları, mobilyaları ve görselleri koru. Sonradan eklenmiş özellikleri tasarım değişikliğinin dışında tut. Teslimde görünür farkı, denediğin kullanıcı akışını ve varsa ekran görüntüsünü ver. Araç eksikse hangi kontrolün açık kaldığını belirt.

Bu metin mevcut yetki ve dosya sınırlarına ek olarak düşünülmeli. Awwwards hedefini değerlendirmek için dört soru kullanalım. Görsel hiyerarşi anlaşılır mı? Ana iş mobilde tamamlanıyor mu? Ayırt edici karar ürünün konusuyla ilgili mi? Metin ve görseller gerçek kullanıcıya gereken bilgiyi veriyor mu? Mobilde ilk ekrandaki içerik, okunabilirlik ve dokunma hedefleri için Awwwards’ın kendi rehberi de somut örnekler sunuyor. [Awwwards mobil değerlendirme rehberi](https://www.awwwards.com/mobile-excellence-guidelines.pdf)

## Uygulamaya geçersek

1. CEO klasöründe küçük bir yerel katalog tut. Her kayda kimlik, uygun rol, kullanım koşulu, gereken araçlar, kaynak, sabit Git revizyonu ve lisans bilgisini yaz. Paketle gelen betikleri ve ek dosyaları ayrı değerlendir. CEO girdisine yalnız o görev için kullanılabilir kayıtların kimliğini ve tek satırlık açıklamasını ekle.
2. CEO’nun atama şemasına isteğe bağlı `skills` alanı ekle. Sunucu seçimleri rol ve motorla doğrulasın. Eski kayıtlarda alanın yokluğu boş liste anlamına gelsin. Elle verilen görevlerde aynı seçimi isteğe bağlı yap. Kuyruk, site kilidi ve yeniden denemelerde kabul edilmiş kimlikleri ve sürümleri koru.
3. Koşucu yalnız seçilmiş talimatı çalışanın girdisine eklesin. İki motorda da aynı kısa metni kullan. Harici dosya, betik veya tarayıcı gerektiren adımları ancak o motorda erişim ve bağımlılık gerçekten varsa kullanılabilir say. Katalog büyüdüğünde önce rol ve motorla eleme yap. Bu işlem için ikinci model çağırmak gerekmez.
4. Kabul kontrolü olarak basit işte boş seçim, tasarım işinde tek seçim, geçersiz kimlik, eksik araç, kuyrukta bekleyen iş ve eski kaydın yeniden başlatılması örneklerini iki motorun uygun olduğu yollarda dene. Eski görevlerin normal giriş noktalarından hâlâ çalıştığını doğrula.

## Token ve kaliteyi nasıl karşılaştıracağız?

Aynı başlangıç dosyalarıyla altı örnek iş seçelim. İkisi küçük değişiklik, ikisi görsel tasarım, ikisi hata düzeltme veya tarayıcı testi olsun. Her işin kabul ölçütünü koşudan önce yazalım. Mevcut sistemle ve önerilen sistemle birer deneme yapalım. Modeli, düşünme seviyesini, araçları ve motoru eşleyelim. Önbelleğin soğuk veya sıcak oluşunu kaydedelim.

| Ölçüm | Kayıt şekli |
|---|---|
| Gerçek kullanım | CEO ve çalışanların bütün denemelerini dahil et. Claude için girdi, çıktı, önbellek yazma ve okuma tokenlarını ayrı kaydet. Mevcut Codex entegrasyonu günlük iş sayıyor. Codex için süreyi, koşu sayısını ve sonucu ayrı raporla. |
| İş kalitesi | İlk denemede kabul, yeniden çalışma, geçen davranış kontrolü ve açık kusur. Görsel görevlerde hangi yöntemin ürettiğini gizleyip iki ekranı aynı içerik ve boyutta karşılaştır. |
| Karar | Her yöntem için toplam koşu tüketimini kabul edilen teslim sayısıyla birlikte göster. Karşılaştırılabilir model fiyatları varsa kabul edilen teslim başına maliyeti de hesapla. Kabul sayısı sıfırsa başarısızlık olarak raporla. |

Altı iş ilk denemedir. Görsel kalite artarken küçük işlerin maliyeti yükseliyorsa, küçük işlerde katalog girdisini kaldırıp yalnız görsel görevlerde yeniden deneyebiliriz. Tasarruf oranını ancak bu koşularda gözlemlediğimiz sonuçtan çıkarabiliriz.
