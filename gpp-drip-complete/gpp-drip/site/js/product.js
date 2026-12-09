import { S, sb, $, $$, esc, list, money, unit, onSale, imgUrl, imgErr, brandName, brandColor, sectionName, stock, toast, modal, sizeGuide, jget, jset } from './utils.js';
import { addToCart } from './cart.js';
import { toggleWish } from './wishlist.js';
import { card, priceHtml } from './shop.js';

function buyHtml(p) {
  const cols = list(p.colours), sizes = list(p.sizes), st = stock(p);
  return `<div class="buy">
  <div class="pr big">${priceHtml(p)}</div>
  ${st.sold ? '<div class="urg sold">Sold out</div>' : st.low ? `<div class="urg">Only ${p.qty} left</div>` : ''}
  ${cols.length ? `<div class="opt"><label>Colour</label><div class="opts" data-g="col">${cols.map((c, i) => `<button class="opt-b ${i === 0 ? 'on' : ''}" data-col="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>` : ''}
  ${sizes.length ? `<div class="opt"><label>Size <button class="link" data-guide>Size guide</button></label><div class="opts" data-g="size">${sizes.map(s => `<button class="opt-b" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}
  ${st.sold ? '<button class="btn" data-notify>Notify me when back</button>' : `
  <div class="row"><div class="step"><button data-q="-1">−</button><span id="qv">1</span><button data-q="1">+</button></div>
  <button class="btn grow" data-add>Add to bag</button></div>`}
  </div>`;
}

function mountBuy(root, p, onAdded) {
  const cols = list(p.colours), sizes = list(p.sizes), max = p.qty != null ? Math.max(1, p.qty) : 99;
  let colour = cols[0] || '', size = '', qty = 1;
  root.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.col !== undefined) { colour = t.dataset.col; $$('[data-col]', root).forEach(b => b.classList.toggle('on', b === t)); }
    if (t.dataset.size !== undefined) { size = t.dataset.size; $$('[data-size]', root).forEach(b => b.classList.toggle('on', b === t)); }
    if (t.dataset.q) { qty = Math.min(max, Math.max(1, qty + +t.dataset.q)); $('#qv', root).textContent = qty; }
    if (t.hasAttribute('data-guide')) sizeGuide();
    if (t.hasAttribute('data-add')) {
      if (sizes.length && !size) return toast('Please pick a size', true);
      addToCart(p, { colour, size, qty }); toast('Added to bag'); onAdded?.();
    }
    if (t.hasAttribute('data-notify')) notifyModal(p);
    if (t.dataset.heart !== undefined) { await toggleWish(p.id); }
    if (t.hasAttribute('data-share')) {
      const url = `${location.origin}${location.pathname}#product/${p.id}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(`${p.name} — ${url}`)}`, '_blank');
    }
  });
}

function notifyModal(p) {
  const m = modal(`<h2>Notify me</h2><p class="muted">We will WhatsApp you when ${esc(p.name)} is back.</p>
  <input id="nn" placeholder="Your name" value="${esc(S.profile?.name || '')}"><input id="np" type="tel" placeholder="Phone" value="${esc(S.profile?.phone || '')}">
  <button class="btn" id="ns">Notify me</button>`);
  $('#ns', m.el).onclick = async () => {
    const name = $('#nn', m.el).value.trim(), phone = $('#np', m.el).value.trim();
    if (!phone) return toast('Enter your phone', true);
    const { error } = await sb.from('restock_requests').insert({ product_id: p.id, user_id: S.user?.id ?? null, name, phone });
    if (error) return toast('Could not save request', true);
    toast('We will let you know'); m.close();
  };
}

export function openQuick(id) {
  const p = S.products.find(x => x.id === id); if (!p) return;
  const m = modal(`<div class="quick"><img src="${esc(imgUrl(p.images?.[0]))}" onerror="${imgErr}" alt="">
    <div><span class="chip" style="--c:${brandColor(p.brand)}">${esc(brandName(p.brand))}</span><h2>${esc(p.name)}</h2>${buyHtml(p)}
    <a class="link" href="#product/${p.id}">Full details →</a></div></div>`, 'slide');
  $('a.link', m.el).addEventListener('click', () => m.close());
  mountBuy(m.el, p, m.close);
}

export function renderProduct(el, id) {
  const p = S.products.find(x => x.id === +id);
  if (!p) { el.innerHTML = '<div class="page"><div class="empty"><p>Product not found.</p><a class="btn" href="#home">Back to shop</a></div></div>'; return; }
  const rv = jget('gpp_rv', []).filter(x => x !== p.id); jset('gpp_rv', [p.id, ...rv].slice(0, 12));
  const imgs = p.images?.length ? p.images : [''];
  el.innerHTML = `<div class="page pd">
  <nav class="crumb"><a href="#home">Home</a> › ${esc(sectionName(p.section))}</nav>
  <div class="pd-grid"><div class="car"><div class="slides">${imgs.map(i => `<img src="${esc(imgUrl(i))}" onerror="${imgErr}" alt="${esc(p.name)}">`).join('')}</div>
    <div class="dots">${imgs.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div></div>
  <div><span class="chip" style="--c:${brandColor(p.brand)}">${esc(brandName(p.brand))}</span>
    <h1>${esc(p.name)}</h1><p class="muted">${esc(p.description || '')}</p>${buyHtml(p)}
    <div class="row"><button class="btn ghost heart ${S.wish.has(p.id) ? 'on' : ''}" data-heart data-id="${p.id}">♥ Save</button>
    <button class="btn ghost" data-share>Share on WhatsApp</button></div></div></div>
  <div id="rvr"></div></div>`;
  const sl = $('.slides', el);
  sl.addEventListener('scroll', () => {
    const i = Math.round(sl.scrollLeft / sl.clientWidth);
    $$('.dots i', el).forEach((d, n) => d.classList.toggle('on', n === i));
  }, { passive: true });
  mountBuy($('.pd', el), p);
  const rest = jget('gpp_rv', []).filter(x => x !== p.id).map(i => S.products.find(q => q.id === i)).filter(Boolean);
  if (rest.length) $('#rvr', el).innerHTML = `<section class="rail"><div class="rh"><h2>Recently viewed</h2></div><div class="scroll">${rest.map(card).join('')}</div></section>`;
}
