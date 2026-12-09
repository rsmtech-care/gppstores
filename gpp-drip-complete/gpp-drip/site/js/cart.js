import { S, bus, $, $$, esc, money, unit, imgUrl, imgErr, jget, jset, toast, stock } from './utils.js';
import { placeOrder } from './checkout.js';

const KEY = 'gpp_cart';
export const getCart = () => jget(KEY, []);
const save = c => { jset(KEY, c); bus.dispatchEvent(new Event('cart')); };
export const cartCount = () => getCart().reduce((n, i) => n + i.qty, 0);
export const clearCart = () => save([]);

export function addToCart(p, { colour = '', size = '', qty = 1 }) {
  const c = getCart();
  const max = p.qty != null ? p.qty : 99;
  const hit = c.find(i => i.pid === p.id && i.colour === colour && i.size === size);
  if (hit) hit.qty = Math.min(max, hit.qty + qty);
  else c.push({ pid: p.id, name: p.name, colour, size, qty: Math.min(max, qty), price: unit(p), img: p.images?.[0] || '' });
  save(c);
}
function live(i) {
  const p = S.products.find(x => x.id === i.pid);
  return { ...i, p, price: p ? unit(p) : i.price, img: p ? (p.images?.[0] || '') : i.img, sold: p ? stock(p).sold : false };
}
export const cartLines = () => getCart().map(live);

export const F = { name: '', phone: '', notes: '', method: 'pickup', zone: '', address: '', busy: false };
let primed = false;

export function totals() {
  const lines = cartLines();
  const subtotal = lines.reduce((s, i) => s + (i.price || 0) * i.qty, 0);
  let fee = 0;
  if (F.method === 'delivery') {
    const z = (S.settings.delivery_zones || []).find(z => z.name === F.zone);
    fee = z ? Number(z.fee) : 0;
  }
  return { lines, subtotal, fee, total: subtotal + fee };
}

export function renderBag(el) {
  if (!primed || (S.profile && !F.name && !F.phone)) {
    primed = true;
    if (S.profile) { F.name = F.name || S.profile.name || ''; F.phone = F.phone || S.profile.phone || ''; F.address = F.address || S.profile.address || ''; }
  }
  const { lines, subtotal, fee, total } = totals();
  const zones = S.settings.delivery_zones || [];
  const closed = S.settings.orders_open === false;
  if (!lines.length) {
    el.innerHTML = `<div class="page"><h1>Your bag</h1><div class="empty"><p>Your bag is empty.</p><a class="btn" href="#home">Start shopping</a></div></div>`;
    return;
  }
  el.innerHTML = `<div class="page narrow"><h1>Your bag</h1>
  ${closed ? '<div class="banner warn">Orders are paused right now. Please check back soon.</div>' : ''}
  <div class="lines">${lines.map((i, n) => `
    <div class="line" data-n="${n}">
      <img src="${esc(imgUrl(i.img))}" onerror="${imgErr}" alt="">
      <div class="li"><b>${esc(i.name)}</b>
        <small class="muted">${[i.colour, i.size].filter(Boolean).map(esc).join(' · ')}</small>
        <div>${i.price == null ? '<span class="ask">Price on request</span>' : money(i.price)}${i.sold ? ' <span class="bd sold">Sold out</span>' : ''}</div>
        <div class="step"><button data-a="dec">−</button><span>${i.qty}</span><button data-a="inc">+</button>
        <button class="link" data-a="rm">Remove</button></div></div>
      <div class="lt">${i.price == null ? '' : money(i.price * i.qty)}</div></div>`).join('')}</div>

  <div class="box"><h3>Delivery</h3>
    <label class="radio"><input type="radio" name="m" value="pickup" ${F.method === 'pickup' ? 'checked' : ''}> Pickup</label>
    <label class="radio"><input type="radio" name="m" value="delivery" ${F.method === 'delivery' ? 'checked' : ''}> Delivery</label>
    ${F.method === 'delivery' ? `
      <select id="zone"><option value="">Choose zone…</option>${zones.map(z => `<option value="${esc(z.name)}" ${F.zone === z.name ? 'selected' : ''}>${esc(z.name)} — ${money(z.fee)}</option>`).join('')}</select>
      <input id="address" placeholder="Delivery address / landmark" value="${esc(F.address)}">` : ''}
    ${S.settings.delivery_note ? `<small class="muted">${esc(S.settings.delivery_note)}</small>` : ''}
  </div>

  <div class="box"><h3>Your details</h3>
    <input id="name" placeholder="Full name" value="${esc(F.name)}" autocomplete="name">
    <input id="phone" type="tel" placeholder="Phone e.g. 0778 799 099" value="${esc(F.phone)}" autocomplete="tel">
    <textarea id="notes" placeholder="Notes (optional)">${esc(F.notes)}</textarea></div>

  <div class="box sum">
    <div><span>Subtotal</span><b>${money(subtotal)}</b></div>
    ${F.method === 'delivery' ? `<div><span>Delivery${F.zone ? ' (' + esc(F.zone) + ')' : ''}</span><b>${money(fee)}</b></div>` : ''}
    <div class="tot"><span>Total</span><b>${money(total)}</b></div>
    ${S.settings.payment_info ? `<small class="muted">${esc(S.settings.payment_info)}</small>` : ''}
  </div>
  <button class="btn wa" id="checkout" ${closed ? 'disabled' : ''}>Checkout via WhatsApp</button>
  <p class="muted c">No online payment. We confirm your order and payment details on WhatsApp.</p></div>`;

  const rerender = () => renderBag(el);
  $$('.line', el).forEach(row => row.addEventListener('click', e => {
    const a = e.target.dataset.a; if (!a) return;
    const c = getCart(), it = c[+row.dataset.n]; if (!it) return;
    const p = S.products.find(x => x.id === it.pid), max = p && p.qty != null ? p.qty : 99;
    if (a === 'inc') it.qty = Math.min(max, it.qty + 1);
    if (a === 'dec') it.qty = Math.max(1, it.qty - 1);
    if (a === 'rm') c.splice(+row.dataset.n, 1);
    save(c); rerender();
  }));
  $$('input[name=m]', el).forEach(r => r.addEventListener('change', () => { F.method = r.value; rerender(); }));
  $('#zone', el)?.addEventListener('change', e => { F.zone = e.target.value; rerender(); });
  $('#address', el)?.addEventListener('input', e => F.address = e.target.value);
  $('#name', el).addEventListener('input', e => F.name = e.target.value);
  $('#phone', el).addEventListener('input', e => F.phone = e.target.value);
  $('#notes', el).addEventListener('input', e => F.notes = e.target.value);
  $('#checkout', el).addEventListener('click', placeOrder);
}
