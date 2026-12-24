const $ = s => document.querySelector(s);
const SEEN_KEY = 'saha-plani-tour-seen-v3';

const steps = [
  { icon: '⚽', title: 'Saha Planı’na hoş geldin', text: 'Maç kadronu kur, senaryoları sahada dene ve planını takımınla paylaş.', points: ['Mobil ve masaüstünde çalışır', 'Değişiklikleri bu cihazda otomatik saklar', 'Üyelik gerektirmez, internet yokken de açılır'] },
  { icon: '▦', title: 'Maç formatını ve dizilişi seç', text: 'Kadro büyüklüğünü belirle, iki takımın dizilişini ayrı ayrı seç.', points: ['5v5’ten 11v11’e bütün formatlar', 'Kendi dizilişini adıyla kaydetme', 'Kaleci her zaman kalede sabit kalır'] },
  { icon: '👥', title: 'Oyuncu kadrosunu yönet', text: 'Bizim takım ve rakip kadrosunu ayrı ayrı düzenle.', points: ['Oyuncu adı, forma numarası ve mevki', 'Sınırsız yedek, takım içinde tekil numara', 'Forma rengi ve rakip görünürlüğü'] },
  { icon: '✥', title: 'Sürükle veya oyuncu değiştir', text: 'Taşı aracıyla oyuncuları ve topu yerleştir.', points: ['Sürükleyerek konumlandır', 'Kısa dokunarak yedek oyuncu seç', 'Klavyede ok tuşlarıyla taşı, Enter ile değiştir'] },
  { icon: '↗', title: 'Hareketleri çiz ve düzenle', text: 'Koşu, pas ve şut oklarını; alanları ve serbest çizimleri ekle.', points: ['Düzenle aracıyla taşı ve boyutlandır', 'Renk ve etiket ver', 'Geri al ve yinele: Ctrl+Z / Ctrl+Y'] },
  { icon: '⌁', title: 'Savunmayı planla', text: 'Adam adama eşleştir veya sorumluluk alanları çiz.', points: ['Önce kendi oyuncunu, sonra rakibi seç', 'Oyuncu değişikliğinde eşleşme korunur', 'Alanlar birbiriyle kesişmez'] },
  { icon: '▶', title: 'Taktiği adım adım oynat', text: 'Sahanın altından kare ekle, oyuncuları taşı ve oynat.', points: ['Her karenin kendi okları vardır', 'Oyuncular ve top kareler arasında hareket eder', 'Hazır şablonlarda örnekleri gör'] },
  { icon: '☰', title: 'Birden fazla taktik sakla', text: 'Taktiklerim bölümünden her maç için ayrı plan oluştur.', points: ['Adlandır, kopyala ve aralarında geç', 'Korner, pres ve kontra şablonları', 'JSON dosyası olarak yedekle'] },
  { icon: '📝', title: 'Planını paylaş', text: 'Maç bilgilerini ve notlarını ekle, Paylaş düğmesine dokun.', points: ['Notlarla birlikte PNG görseli', 'Alıcının düzenleyebileceği bir link', 'Linkte oyuncu adları ve notlar da bulunur'] },
];

let index = 0, returnFocus = null;

function render() {
  const s = steps[index];
  $('#tourIcon').textContent = s.icon;
  $('#tourTitle').textContent = s.title;
  $('#tourText').textContent = s.text;
  $('#tourPoints').innerHTML = s.points.map(p => `<li>${p}</li>`).join('');
  $('#tourStepLabel').textContent = `${index + 1} / ${steps.length}`;
  $('#tourDots').innerHTML = steps.map((_, i) => `<i class="${i === index ? 'active' : ''}"></i>`).join('');
  $('#tourBack').style.visibility = index ? 'visible' : 'hidden';
  $('#tourNext').textContent = index === steps.length - 1 ? 'Tahtayı kullan' : 'Devam';
}

export function openTour() {
  index = 0;
  returnFocus = document.activeElement;
  render();
  $('#tourOverlay').hidden = false;
  document.body.style.overflow = 'hidden';
  $('#tourNext').focus();
}

function closeTour() {
  localStorage.setItem(SEEN_KEY, '1');
  $('#tourOverlay').hidden = true;
  document.body.style.overflow = '';
  returnFocus?.focus?.();
}

export function initTour() {
  $('#helpBtn').onclick = openTour;
  $('#tourClose').onclick = closeTour;
  $('#tourBack').onclick = () => { if (index) { index--; render(); } };
  $('#tourNext').onclick = () => { if (index < steps.length - 1) { index++; render(); } else closeTour(); };
  $('#tourOverlay').addEventListener('keydown', e => {
    if (e.key === 'Escape') return closeTour();
    if (e.key !== 'Tab') return;
    const items = [...$('#tourOverlay').querySelectorAll('button')].filter(b => b.style.visibility !== 'hidden');
    const next = (items.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + items.length) % items.length;
    items[next].focus();
    e.preventDefault();
  });
  if (!localStorage.getItem(SEEN_KEY)) setTimeout(openTour, 350);
}
