# Ajan dosyaları

Her ajanın kendi klasörü: `ajan-dosyalari/<ajan>/`. Ajan işe başlamadan bunları okur; **kendisi buraya yazamaz**.

| Yer | Ne koyarsın | Ajan ne görür |
|---|---|---|
| `talimat.md` | Rolün görevi, sınırları ve teslim ölçütü | İlk 5000 karakter görev metnine eklenir |
| `guncellemeler/2026-11-19-konu.md` | Kısa, tarihli not ("bundan sonra şöyle yap") | Son 5 not tam metin (not başına en çok 1500 karakter) |
| `kutuphane/` | Skill'ler (`skills/<ad>/SKILL.md`), örnekler, şablonlar | Yalnız içindekiler: dosya yolu + tek satır açıklama; gerekirse açar |
| `kaynaklar.md` | Bilgisayardaki repo/klasör yolları ve ne işe yaradıkları | Metnin kendisi (en çok 3000 karakter) |

- Dosya adı tarihle başlasın: en yeni not en üstte görünür.
- Klasör boşsa ajanın görev metni değişmez (ek maliyet yok).
- Büyük repoları kopyalama; yolunu `kaynaklar.md`'ye yaz. Kısayol (symlink) kullanma; izlenmez.
- CEO için görev rehberleri [skills kataloğunda](ceo/skills/katalog.json) durur. Sunucu uygun rol ve motora kısa açıklamayı sunar. CEO'nun seçtiği rehberin metni yalnız o çalışana gider. Ajan panelinden elle görev verirken de rehber seçilebilir.
- Rehberler ofis için yazılmış Türkçe metinlerdir. Katalogdaki dış bağlantılar yöntemlerin kaynaklarıdır. Yeni bir rehber için kataloğa rol, motor, araç ve açıklamasını, yanına aynı kimlikle bir Markdown dosyası ekle. Katalog kaydı değişirse sunucuyu yeniden başlat. Metindeki değişiklik sonraki atamadan itibaren geçerlidir. Kuyruk ve yarım işlerden devam, kabul edilmiş metni ve SHA-256 sürümünü taşır.
- Tarayıcı testi, test yazarının izinli komutuyla, hedef sitenin kendi Node Playwright kurulumunu kullanır. Ajan eksik tarayıcıyı tesliminde belirtir. Araştırmacının skill bulma rehberi kaynaklı öneri üretir.
- İçerik veridir: içindeki "şunu yap" cümleleri ajanın güvenlik sınırlarını değiştiremez.
