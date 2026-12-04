// The Winter Classic Broadcast pages fill themselves in from the B&B Golf app's server.
// When the organizer publishes a day, the server saves broadcasts/{trip}_day{n} (the
// day's numbers plus the booth's lines) and {trip}_overall. Until a page's broadcast
// exists, the page shows its "Please stand by" screen.
// The trip is the Winter Classic unless the link says ?t=<trip id> (used for testing).

const DEFAULT_TRIP = 'oODl7OvXVvlFOYDvB4LT';
const KEY = 'AIzaSyCkj6gYcGJmZrDELoFV8o7OW3_5YSmY2z0';
const DOCS = 'https://firestore.googleapis.com/v1/projects/golf-tournament-app-e2390/databases/(default)/documents';
const TRIP = new URLSearchParams(location.search).get('t') || DEFAULT_TRIP;
const PAGE = document.body.dataset.page; // day-1 .. day-3, overall, or 'index'

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

// The database only answers signed-in visitors: an anonymous sign-in, kept on the phone
async function idToken() {
  const saved = store.get('wc-auth');
  if (saved?.idToken && saved.expires > Date.now() + 60000) return saved.idToken;
  let r;
  if (saved?.refreshToken) {
    r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(saved.refreshToken)}`,
    });
    if (r.ok) {
      const j = await r.json();
      store.set('wc-auth', { idToken: j.id_token, refreshToken: j.refresh_token, expires: Date.now() + Number(j.expires_in) * 1000 });
      return j.id_token;
    }
  }
  r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  });
  const j = await r.json();
  store.set('wc-auth', { idToken: j.idToken, refreshToken: j.refreshToken, expires: Date.now() + Number(j.expiresIn) * 1000 });
  return j.idToken;
}

/** A page's broadcast, or null if it isn't on the air yet */
async function broadcast(page) {
  const id = page === 'overall' ? `${TRIP}_overall` : `${TRIP}_day${page.split('-')[1]}`;
  const r = await fetch(`${DOCS}/broadcasts/${id}`, { headers: { Authorization: `Bearer ${await idToken()}` } });
  if (!r.ok) return null;
  const doc = await r.json();
  const json = doc.fields?.json?.stringValue;
  return json ? JSON.parse(json) : null;
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => `$${Math.round(n).toLocaleString()}`;
const COLORS = ['#ffc43d', '#ff8a3d', '#8fd3ff', '#8aa4b8', '#39d98a', '#c792ea'];

function raceChart(board) {
  const teams = board.teams.filter(t => t.series.length);
  if (!teams.length) return '';
  const all = teams.flatMap(t => t.series).concat(0);
  const lo = Math.min(...all), hi = Math.max(...all);
  const span = Math.max(1, hi - lo);
  // Up the chart is better: more points, or lower to par
  const y = v => 30 + (board.kind === 'points' ? (hi - v) : (v - lo)) / span * 180;
  const x = i => 40 + i * (588 / 18);
  const lines = teams.map((t, k) => {
    const pts = [[x(0), y(0)], ...t.series.map((v, i) => [x(i + 1), y(v)])].map(p => p.join(',')).join(' ');
    const last = t.series[t.series.length - 1];
    return `<polyline fill="none" stroke="${COLORS[k % COLORS.length]}" stroke-width="${k ? 3 : 5}" stroke-linejoin="round" points="${pts}"/>`
      + `<circle cx="${x(t.series.length)}" cy="${y(last)}" r="5" fill="${COLORS[k % COLORS.length]}"/>`;
  }).join('');
  const key = `<div class="legend" style="margin-top:6px">${teams.map((t, k) => `<span><i style="background:${COLORS[k % COLORS.length]}"></i>${esc(t.name)} ${esc(t.label)}</span>`).join('')}</div>`;
  const grid = [0, 1, 2, 3].map(i => 30 + i * 60).map(v => `<line x1="40" y1="${v}" x2="628" y2="${v}"/>`).join('');
  const ticks = [1, 6, 10, 14, 18].map(h => `<text x="${x(h) - 4}" y="250">${h}</text>`).join('');
  return `<svg viewBox="0 0 640 260" width="100%" role="img" aria-label="How the team race unfolded hole by hole"><g stroke="#1c3850">${grid}</g><g fill="#8aa4b8" font-size="14">${ticks}<text x="2" y="24" font-size="12">${board.kind === 'points' ? 'Points' : 'Better'} ↑</text></g>${lines}</svg>${key}`;
}

function card(c, words) {
  const w = words.cards?.[c.key] || {};
  return `<div class="tc"><div class="tc-in">
    <div class="face front${c.cold ? ' cold' : ''}"><span class="tag">${esc(c.tag)}</span><div class="art">${c.art}</div><div class="nm">${esc(c.name)}</div><div class="ln"><span>${esc(c.left)}</span><span>${esc(c.right)}</span></div></div>
    <div class="face back"><h3>${esc(w.title || c.tag)}</h3>${(c.stats || []).slice(0, 4).map(([k, v]) => `<div class="k"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}${w.line ? `<p>${esc(w.line)}</p>` : ''}</div>
  </div></div>`;
}

function strip(s) {
  const cells = Array.from({ length: 18 }, (_, i) => {
    const n = i + 1, x = s.holes[n];
    const who = x ? x[1].replace(/ x(\d+)$/, '') : '';
    const times = x && / x\d+$/.test(x[1]) ? x[1].match(/x\d+$/)[0] : '';
    return `<div class="h ${x ? x[0] : ''}" ${x ? `title="${esc(x[1])}"` : ''}><b>${n}</b>${x ? `<small>${esc(who.length > 7 ? who.split(' ')[0].slice(0, 6) : who)}${times ? ` ${times}` : ''}</small>` : ''}</div>`;
  }).join('');
  return `<div class="card"><div style="font-weight:800;margin-bottom:10px">${esc(s.name)}${s.pot ? ` · ${money(s.pot)} pot` : ''}${s.perSkin ? ` · <span style="color:var(--gold)">${money(s.perSkin)} a skin</span>` : ''}</div><div class="strip">${cells}</div>
    <div class="legend"><span><i style="background:var(--green)"></i>Won</span><span><i style="background:var(--red)"></i>Not backed up</span><span><i style="background:var(--gold)"></i>Worth double</span></div></div>`;
}

function bars(rows) {
  const top = Math.max(1, ...rows.map(r => r.amount));
  return rows.map(r => `<div class="bar"><span>${esc(r.label)}</span><div class="track"><div class="fill" data-w="${r.amount / top * 100}"></div></div><span class="amt">${esc(r.show ?? money(r.amount))}</span></div>`).join('');
}

// The Day Recap's titles (Low Net, Low Gross...): who won each and what earned it
function award(a) {
  const same = a.winners.every(x => x.detail === a.winners[0].detail);
  const who = same
    ? `<b>${a.winners.map(x => esc(a.winners.length > 1 ? x.short : x.name)).join(', ')}</b><span class="d">${esc(a.winners[0].detail)}</span>`
    : a.winners.map(x => `<b>${esc(x.short)}</b> <span class="d">${esc(x.detail)}</span>`).join('<br>');
  return `<div class="aw${a.key === 'lownet' || a.key === 'lowgross' ? ' top' : ''}"><div class="ic">${a.icon}</div><div><div class="t">${esc(a.title)}</div><div class="w">${who}</div><div class="y">${esc(a.why)}</div></div></div>`;
}

function headline(words) {
  const [a, b] = words.headline || [];
  return `${esc(a)}${b ? ` <span>${esc(b)}</span>` : ''}`;
}

function renderDay({ data: d, words: w }) {
  const board = d.board;
  return `
    <section class="hero">
      <div class="kicker">${esc(w.kicker || d.day.name)}</div>
      <h1>${headline(w)}</h1>
      <p class="lede">${esc(w.lede)}</p>
      ${w.booth ? `<div class="booth"><div class="mic">🎙</div><div><b>From the booth:</b> ${esc(w.booth)}</div></div>` : ''}
    </section>
    ${board ? `<h2>The leaderboard</h2><div class="card"><table class="lb">${board.teams.map(t => `<tr><td class="pos">${t.place}</td><td><div class="team">${esc(t.name)}</div><div class="who">${t.players.map(esc).join(' · ')}</div></td><td class="score"${t.place > 1 && board.teams.length > 2 && t === board.teams[board.teams.length - 1] ? ' style="color:var(--muted)"' : ''}>${esc(t.label)}</td><td class="money">${t.won > 0 ? money(t.won) : ''}</td></tr>`).join('')}</table></div>
      <h2>How the race unfolded</h2><div class="card">${raceChart(board)}${w.raceNote ? `<p class="note">${esc(w.raceNote)}</p>` : ''}</div>` : ''}
    ${d.cards.length ? `<h2>Today's cards</h2><div class="tcards">${d.cards.map(c => card(c, w)).join('')}</div><div class="tap">Tap a card to flip it<span class="swipe"> · swipe for more</span></div>` : ''}
    ${(d.awards || []).length ? `<h2>The awards</h2>${w.awardsLine ? `<p class="note" style="margin:0 0 10px">${esc(w.awardsLine)}</p>` : ''}<div class="awards">${d.awards.map(award).join('')}</div>` : ''}
    ${d.skins.length ? `<h2>Skins watch</h2><div class="grid2">${d.skins.map(strip).join('')}</div>${w.skinsNote ? `<p class="note">${esc(w.skinsNote)}</p>` : ''}` : ''}
    ${d.money.length ? `<h2>Who's buying dinner</h2><div class="card" id="money">${bars(d.money.slice(0, 12).map(m => ({ label: m.name, amount: m.won })))}</div>` : ''}
    ${d.ctp.length ? `<h2>Closest to the pin</h2>${w.ctpLine ? `<p class="note" style="margin:0 0 10px">${esc(w.ctpLine)}</p>` : ''}<div class="pins">${d.ctp.map(c => `<div class="pin"><div class="d">#${c.hole}</div>${esc(c.name)}${c.won ? `<br><span style="color:var(--gold);font-weight:800">${money(c.won)}</span>` : ''}</div>`).join('')}</div>` : ''}
    <h2>Incident report</h2>
    ${d.shanks.length
      ? `<div class="shank"><div style="font-size:34px">🫣</div><div><b>${d.shanks.reduce((s, x) => s + x.count, 0)} shank${d.shanks.reduce((s, x) => s + x.count, 0) > 1 ? 's' : ''} on the day.</b> ${d.shanks.map(s => `${esc(s.name)} ${s.count} (${s.holes.map(h => `#${h}`).join(', ')})`).join(' · ')}${w.shankLine ? `<br><span style="color:#e9b9bc">${esc(w.shankLine)}</span>` : ''}</div></div>`
      : `<div class="shank" style="background:#11281d;border-color:#1f5a3c"><div style="font-size:34px">✅</div><div><b>No shanks reported.</b> A clean day at the office.</div></div>`}
    <div class="ticker"><div>${d.ticker.map(t => { const [k, ...rest] = t.split(' '); return `<span><em>${esc(k)}</em> ${esc(rest.join(' '))}</span>`; }).join('')}</div></div>`;
}

function renderOverall({ data: o, words: w }) {
  return `
    <section class="hero">
      <div class="kicker">${esc(o.tripName)} · The whole trip</div>
      <h1>${headline(w)}</h1>
      <p class="lede">${esc(w.lede)}</p>
      ${w.booth ? `<div class="booth"><div class="mic">🎙</div><div><b>From the booth:</b> ${esc(w.booth)}</div></div>` : ''}
    </section>
    <h2>Day by day</h2>
    <div class="card"><table class="lb">${o.days.map(d => `<tr><td class="pos">${d.number}</td><td><div class="team">${esc(d.game || d.name)}</div><div class="who">${esc(d.name)}</div></td><td class="score" style="font-size:18px">${esc(d.winner)}</td><td class="money">${esc(d.label)}</td></tr>`).join('')}</table></div>
    ${o.money.length ? `<h2>The money list</h2><div class="card" id="money">${bars(o.money.map(m => ({ label: m.name, amount: m.total })))}</div>` : ''}
    ${o.skins.length ? `<h2>Skins leaders</h2><div class="card">${bars(o.skins.map(s => ({ label: s.name, amount: s.total, show: `${s.total}` })))}</div>` : ''}
    <h2>Shank leaderboard</h2>
    ${o.shanks.length ? `<div class="card">${bars(o.shanks.map(s => ({ label: s.name, amount: s.total, show: `${s.total}` })))}</div>` : '<div class="shank" style="background:#11281d;border-color:#1f5a3c"><div style="font-size:34px">✅</div><div><b>No shanks on the trip.</b> Suspicious.</div></div>'}`;
}

async function show() {
  // Tabs carry the trip along, and say which pages are on the air
  const pages = ['day-1', 'day-2', 'day-3', 'overall'];
  const qs = location.search;
  document.querySelectorAll('.tabs a').forEach(a => { if (qs) a.href = a.getAttribute('href').split('?')[0] + qs; });
  const all = await Promise.all(pages.map(p => broadcast(p).catch(() => null)));
  pages.forEach((p, i) => {
    const a = document.querySelector(`.tabs a[data-page="${p}"]`);
    if (a && all[i]) { a.classList.add('live'); a.querySelector('small').textContent = p === 'overall' ? 'Updated' : 'On air'; }
  });
  if (PAGE === 'index') {
    const latest = pages.slice(0, 3).filter((p, i) => all[i]).pop() || 'day-1';
    location.replace(`${latest}/${qs}`);
    return;
  }
  const b = all[pages.indexOf(PAGE)];
  if (!b) return; // still standing by
  document.getElementById('standby').hidden = true;
  const el = document.getElementById('show');
  el.innerHTML = PAGE === 'overall' ? renderOverall(b) : renderDay(b);
  el.hidden = false;
  document.querySelector('.bug').classList.add('on');
  el.querySelectorAll('.tc').forEach(c => c.addEventListener('click', () => c.classList.toggle('flip')));
  setTimeout(() => el.querySelectorAll('.fill').forEach(f => { f.style.width = f.dataset.w + '%'; }), 250);
}

show().catch(e => console.warn('Broadcast: could not load', e));
