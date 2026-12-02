// The Winter Classic Broadcast. Each page is written once its day is in; until then
// it shows the "please stand by" screen with a countdown to the first tee time.
// When a page goes live, add it to ON_AIR so the tabs mark it and /broadcast/ opens it.
const ON_AIR = []; // e.g. ['day-1', 'overall']

const PAGES = ['day-1', 'day-2', 'day-3', 'overall'];

// Tabs: which pages are live, and the current one
document.querySelectorAll('.tabs a').forEach(a => {
  const page = a.dataset.page;
  const live = ON_AIR.includes(page);
  a.classList.toggle('live', live);
  const s = a.querySelector('small');
  if (s && live) s.textContent = page === 'overall' ? 'Updated' : 'On air';
});

// Countdown to a page's start (data-start="2026-12-04T10:30:00-05:00")
const count = document.querySelector('.count[data-start]');
if (count) {
  const start = new Date(count.dataset.start).getTime();
  const cells = count.querySelectorAll('b');
  const tick = () => {
    let s = Math.max(0, Math.floor((start - Date.now()) / 1000));
    const parts = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
    parts.forEach((v, i) => { cells[i].textContent = String(v).padStart(2, '0'); });
    if (s === 0) { count.hidden = true; document.querySelector('.after-start')?.removeAttribute('hidden'); }
  };
  tick();
  setInterval(tick, 1000);
}

// Trading cards flip on tap
document.querySelectorAll('.tc').forEach(c => c.addEventListener('click', () => c.classList.toggle('flip')));

// Skins strip: holes is { 3: ['won', 'Cihan'], 7: ['fail', 'Ray'], 11: ['dbl', 'Supan x2'] }
window.skinsStrip = (id, holes) => {
  document.getElementById(id).innerHTML = Array.from({ length: 18 }, (_, i) => {
    const n = i + 1, x = holes[n];
    return `<div class="h ${x ? x[0] : ''}"><b>${n}</b>${x ? `<small>${x[1]}</small>` : ''}</div>`;
  }).join('');
};

// Money bars: rows is [['Cihan Ozdemir', 220], ...]
window.moneyBars = (id, rows) => {
  const top = Math.max(...rows.map(r => r[1]), 1);
  document.getElementById(id).innerHTML = rows.map(([n, a]) =>
    `<div class="bar"><span>${n}</span><div class="track"><div class="fill" data-w="${a / top * 100}"></div></div><span class="amt">$${Math.round(a)}</span></div>`).join('');
  setTimeout(() => document.querySelectorAll(`#${id} .fill`).forEach(f => { f.style.width = f.dataset.w + '%'; }), 250);
};

window.BROADCAST = { ON_AIR, PAGES };
