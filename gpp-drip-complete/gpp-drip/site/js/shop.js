import { S, $, $$, esc, money, unit, onSale, imgUrl, imgErr, brandName, brandColor, catOf, stock, sectionName, debounce, jget } from './utils.js';
import { openQuick } from './product.js';
import { toggleWish } from './wishlist.js';

export function priceHtml(p) {
  const u = unit(p);
  if (u == null) return '<span class="ask">Ask us for price</span>';
  return onSale(p) ? `<b>${money(p.sale_price)}</b> <s>${money(p.price)}</s>` : `<b>${money(u)}</b>`;
}

export function card(p) {
  const st = stock(p);
  return `<article class="card" data-id="${p.id}">
  <a class="ph" href="#product/${p.id}"><img loading="lazy" src="${esc(imgUrl(p.images?.[0]))}" alt="${esc(p.name)}" onerror="${imgErr}">
    <span class="badges">${p.is_new ? '<b class="bd new">NEW</b>' : ''}${onSale(p) ? '<b class="bd sale">SALE</b>' : ''}${st.sold ? '<b class="bd sold">SOLD OUT</b>' : st.low ? `<b class="bd low">Only ${p.qty} left</b>` : ''}</span></a>
  <button class="heart ${S.wish.has(p.id) ? 'on' : ''}" data-act="heart" aria-label="Save">♥</button>
  <div class="ci"><span class="chip" style="--c:${brandColor(p.brand)}">${esc(brandName(p.brand))}</span>
    <h3>${esc(p.name)}</h3><div class="pr">${priceHtml(p)}</div>
    <button class="btn sm ghost" data-act="quick">${st.sold ? 'View' : 'Quick add'}</button></div></article>`;
}

export function bindActions(root) {
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const c = b.closest('.card'); const id = +c?.dataset.id; if (!id) return;
    e.preventDefault();
    if (b.dataset.act === 'quick') openQuick(id);
    if (b.dataset.act === 'heart') {
      const on = await toggleWish(id);
      if (!on && location.hash.startsWith('#saved')) c.remove();
    }
  });
}

const rail = (title, list, extra = '') => list.length ? `<section class="rail"><div class="rh"><h2>${title}</h2>${extra}</div><div class="scroll">${list.map(card).join('')}</div></section>` : '';
const H = { cat: 'all', shown: 20 };
const byNew = (a, b) => new Date(b.created_at) - new Date(a.created_at);
export function filterCat(list, cat) {
  if (cat === 'all') return list;
  if (cat === 'new') return list.filter(p => p.is_new);
  if (cat === 'sale') return list.filter(p => p.sale_price != null);
  return list.filter(p => catOf(p) === cat);
}
let cdTimer;
function hero() {
  const s = S.settings, P = S.products;
  const sale = P.filter(p => p.sale_price != null);
  const two = P.filter(p => p.brand === '2fly');
  const neu = P.filter(p => p.is_new).sort(byNew);
  if (s.drop_at && new Date(s.drop_at) > new Date())
    return `<section class="hero"><small>Next drop</small><h1>${esc(s.drop_title || 'New drop loading')}</h1><div id="cd" class="cd" data-t="${esc(s.drop_at)}"></div></section>`;
  if (sale.length) return `<section class="hero"><small>On sale now</small><h1>${sale.length} item${sale.length > 1 ? 's' : ''} marked down</h1><button class="btn" data-cat="sale">Shop sale</button></section>`;
  if (two.length) return `<section class="hero" style="--c:${brandColor('2fly')}"><small>Brand spotlight</small><h1>2FLY Labels</h1><a class="btn" href="#search?brand=2fly">Explore</a></section>`;
  return `<section class="hero"><small>Fresh in</small><h1>New arrivals</h1><button class="btn" data-cat="new">See what's new</button></section>`;
}
function tick() {
  const el = $('#cd'); if (!el) return clearInterval(cdTimer);
  const ms = new Date(el.dataset.t) - Date.now();
  if (ms <= 0) { el.textContent = 'Dropping now'; return clearInterval(cdTimer); }
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
  el.innerHTML = [[d, 'days'], [h, 'hrs'], [m, 'min'], [s, 'sec']].map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><small>${l}</small></div>`).join('');
}

export function renderHome(el) {
  const P = S.products;
  const cats = [['all', 'All'], ['street', 'Street'], ['smart', 'Smart'], ['shoes', 'Shoes'], ['makeup', 'Makeup'], ['new', 'New'], ['sale', 'Sale']];
  const list = filterCat(P, H.cat);
  el.innerHTML = `<div class="page">${hero()}
  <div class="pills">${cats.map(([k, l]) => `<button class="pill ${H.cat === k ? 'on' : ''}" data-cat="${k}">${l}</button>`).join('')}</div>
  ${rail('New Arrivals', P.filter(p => p.is_new).sort(byNew).slice(0, 8))}
  ${rail('2FLY Labels', P.filter(p => p.brand === '2fly'))}
  ${rail('Elevated Saints', P.filter(p => p.brand === 'saints'))}
  ${rail('Sale', P.filter(p => p.sale_price != null))}
  <section><div class="rh"><h2>All Products</h2><small class="muted">${list.length} item${list.length === 1 ? '' : 's'}</small></div>
  ${list.length ? `<div class="grid">${list.slice(0, H.shown).map(card).join('')}</div>` : '<div class="empty"><p>No products here yet.</p></div>'}
  ${list.length > H.shown ? '<button class="btn ghost more" id="more">Load more</button>' : ''}</section></div>`;
  el.onclick = e => {
    const c = e.target.closest('[data-cat]');
    if (c) { H.cat = c.dataset.cat; H.shown = 20; renderHome(el); window.scrollTo({ top: 0 }); }
    if (e.target.id === 'more') { H.shown += 20; renderHome(el); }
  };
  clearInterval(cdTimer); if ($('#cd')) { tick(); cdTimer = setInterval(tick, 1000); }
}

const Q = { q: '', section: '', brand: '', stock: false, max: null, sort: 'new', mode: localStorage.getItem('gpp_mode') || 'grid' };
export function renderSearch(el, params = new URLSearchParams()) {
  if (params.get('brand')) Q.brand = params.get('brand');
  const P = S.products;
  const sections = [...new Set(P.map(p => p.section))].sort();
  const brands = [...new Set(P.map(p => p.brand))];
  const top = Math.max(100, ...P.map(p => unit(p) || 0));
  if (Q.max == null || Q.max > top) Q.max = top;
  el.innerHTML = `<div class="page"><h1>Search</h1>
  <input id="q" type="search" placeholder="Search products…" value="${esc(Q.q)}">
  <div class="filters">
    <select id="fs"><option value="">All sections</option>${sections.map(s => `<option value="${esc(s)}" ${Q.section === s ? 'selected' : ''}>${esc(sectionName(s))}</option>`).join('')}</select>
    <select id="fb"><option value="">All brands</option>${brands.map(b => `<option value="${esc(b)}" ${Q.brand === b ? 'selected' : ''}>${esc(brandName(b))}</option>`).join('')}</select>
    <select id="so"><option value="new" ${Q.sort === 'new' ? 'selected' : ''}>Newest</option><option value="asc" ${Q.sort === 'asc' ? 'selected' : ''}>Price: low to high</option><option value="desc" ${Q.sort === 'desc' ? 'selected' : ''}>Price: high to low</option></select>
    <label class="radio"><input type="checkbox" id="fi" ${Q.stock ? 'checked' : ''}> In stock only</label>
    <label class="range">Up to <b id="pv">${money(Q.max)}</b><input type="range" id="fp" min="0" max="${top}" step="10" value="${Q.max}"></label>
    <div class="modes">${['grid', 'list', 'large'].map(m => `<button data-m="${m}" class="${Q.mode === m ? 'on' : ''}">${m}</button>`).join('')}</div>
  </div><div id="res"></div></div>`;
  const run = () => {
    const q = Q.q.trim().toLowerCase();
    let r = P.filter(p => (!q || (p.name + ' ' + (p.description || '')).toLowerCase().includes(q))
      && (!Q.section || p.section === Q.section) && (!Q.brand || p.brand === Q.brand)
      && (!Q.stock || !stock(p).sold) && (Q.max >= top || unit(p) == null || unit(p) <= Q.max));
    if (Q.sort === 'new') r.sort(byNew);
    else r.sort((a, b) => ((unit(a) ?? 1e9) - (unit(b) ?? 1e9)) * (Q.sort === 'asc' ? 1 : -1));
    $('#res', el).innerHTML = r.length ? `<div class="grid ${Q.mode}">${r.map(card).join('')}</div>` : '<div class="empty"><p>No matches.</p></div>';
  };
  const slow = debounce(() => { Q.q = $('#q', el).value; run(); }, 300);
  $('#q', el).addEventListener('input', slow);
  $('#fs', el).onchange = e => { Q.section = e.target.value; run(); };
  $('#fb', el).onchange = e => { Q.brand = e.target.value; run(); };
  $('#so', el).onchange = e => { Q.sort = e.target.value; run(); };
  $('#fi', el).onchange = e => { Q.stock = e.target.checked; run(); };
  $('#fp', el).oninput = e => { Q.max = +e.target.value; $('#pv', el).textContent = money(Q.max); run(); };
  $$('.modes button', el).forEach(b => b.onclick = () => {
    Q.mode = b.dataset.m; localStorage.setItem('gpp_mode', Q.mode);
    $$('.modes button', el).forEach(x => x.classList.toggle('on', x === b)); run();
  });
  run();
}
