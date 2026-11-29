// Ortak saf yardımcılar: DOM kısaltmaları, sayı/saat biçimi, API istekleri, araç olaylarının insan dili.
// Durum tutmaz; index.html, paneller.js ve demo.js birlikte kullanır.

export const TOKEN_ALAN = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'];
export const $ = id => document.getElementById(id);
export function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

/* ---------- veri katmanı: gerçek API ---------- */
export async function getJSON(yol) {
  const r = await fetch(yol, { cache:'no-store' });
  if (!r.ok) throw new Error(yol + ' ' + r.status);
  return r.json();
}
export async function postJSON(yol, govde) {
  const r = await fetch(yol, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(govde) });
  const veri = await r.json().catch(() => ({}));
  return { durum:r.status, veri };
}

/* ---------- biçim ---------- */
export function kisaSayi(n) {
  n = Math.max(0, Math.round(n || 0));
  const kes = (x, ek) => x.toFixed(1).replace('.', ',').replace(/,0$/, '') + ek;
  if (n < 1000) return String(n);
  if (n < 999950) return kes(n / 1000, 'k');
  return kes(n / 1e6, 'M');
}
export function saatYazi(tarih = new Date()) { return String(tarih.getHours()).padStart(2, '0') + ':' + String(tarih.getMinutes()).padStart(2, '0'); }
export const temizMetin = s => String(s || '').replace(/[#*`>_|]/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- insan dili: araç olayları ---------- */
export function detayAyir(detay) {
  const s = String(detay || ''); const i = s.indexOf('=');
  return i < 0 ? { anahtar:'', deger:s } : { anahtar:s.slice(0, i), deger:s.slice(i + 1) };
}
export const dosyaAdi = yol => String(yol).split('/').filter(Boolean).pop() || String(yol);
export const kisa = (s, n = 34) => (s = String(s)).length > n ? s.slice(0, n - 1) + '…' : s;
export function eylemYaz(arac, detay) {
  const { deger } = detayAyir(detay);
  const dosya = kisa(dosyaAdi(deger), 30);
  switch (arac) {
    case 'Read': return { simdi:'okuyor: ' + dosya, gecmis:dosya + ' dosyasını okudu' };
    case 'Write': return { simdi:'yazıyor: ' + dosya, gecmis:dosya + ' dosyasını yazdı' };
    case 'Edit': case 'MultiEdit': case 'NotebookEdit': return { simdi:'yazıyor: ' + dosya, gecmis:dosya + ' dosyasını düzenledi' };
    case 'Grep': case 'Glob': return { simdi:'arıyor: ' + kisa(deger, 30), gecmis:'“' + kisa(deger, 40) + '” aradı' };
    case 'Bash': return { simdi:'komut çalıştırıyor', gecmis:'komut çalıştırdı' };
    case 'WebSearch': case 'WebFetch': return { simdi:'araştırıyor', gecmis:'web’de araştırdı' };
    case 'Task': case 'Agent': return { simdi:'alt-ajana iş veriyor', gecmis:'alt-ajana iş verdi' + (deger ? ': ' + kisa(deger, 40) : '') };
    case 'TodoWrite': return { simdi:'plan yapıyor', gecmis:'iş planı yaptı' };
    case 'YeniGorev': return { simdi:'yeni görev aldı', gecmis:'yeni görev aldı' };
    default: return { simdi:(arac || 'araç') + ' kullanıyor', gecmis:(arac || 'araç') + ' kullandı' };
  }
}
export function terminalEylem(t) {
  return t.son_arac ? eylemYaz(t.son_arac, t.son_hedef).simdi : 'çalışıyor';
}
