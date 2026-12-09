import { S, sb, toast, money, normPhone, jget, jset } from './utils.js';
import { totals, F, clearCart } from './cart.js';

const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeRef() {
  const d = new Date();
  const mmdd = String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  let r = ''; const a = new Uint32Array(5); crypto.getRandomValues(a);
  a.forEach(n => r += ALNUM[n % ALNUM.length]);
  return `GPP-${mmdd}-${r}`;
}

export function buildMessage(o) {
  const lines = o.items.map(i => {
    const v = [i.colour, i.size].filter(Boolean).join(', ');
    return `- ${i.name}${v ? ` (${v})` : ''} x${i.qty} — ${i.price == null ? 'price on request' : money(i.price)}`;
  }).join('\n');
  return `Hi GPP Drip! New order.

Ref: ${o.ref}
Name: ${o.customer_name}
Phone: ${o.phone}

Items:
${lines}

Subtotal: ${money(o.subtotal)}
${o.method === 'delivery' ? `Delivery (${o.delivery_zone}): ${money(o.delivery_fee)}\n` : ''}TOTAL: ${money(o.total)}

Method: ${o.method}
Address: ${o.address || '-'}
Notes: ${o.notes || '-'}

Please confirm.`;
}

export async function placeOrder() {
  if (F.busy) return;
  const { lines, subtotal, fee, total } = totals();
  if (S.settings.orders_open === false) return toast('Orders are paused right now', true);
  if (!lines.length) return toast('Your bag is empty', true);
  if (lines.some(l => l.sold)) return toast('Remove sold-out items first', true);
  if (F.name.trim().length < 2) return toast('Enter your name', true);
  const phone = normPhone(F.phone);
  if (phone.length < 12) return toast('Enter a valid phone number', true);
  if (F.method === 'delivery' && !F.zone) return toast('Choose a delivery zone', true);
  if (F.method === 'delivery' && !F.address.trim()) return toast('Enter your delivery address', true);

  F.busy = true;
  const btn = document.getElementById('checkout'); if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
  const items = lines.map(l => ({ pid: l.pid, name: l.name, colour: l.colour, size: l.size, qty: l.qty, price: l.price, img: l.img }));
  const base = {
    user_id: S.user?.id ?? null, customer_name: F.name.trim(), phone, items, subtotal, delivery_fee: fee, total,
    method: F.method, delivery_zone: F.method === 'delivery' ? F.zone : null,
    address: F.method === 'delivery' ? F.address.trim() : null, notes: F.notes.trim() || null
  };
  try {
    let order, err;
    for (let n = 0; n < 3; n++) {
      order = { ...base, ref: makeRef() };
      ({ error: err } = await sb.from('orders').insert(order));
      if (!err || err.code !== '23505') break;
    }
    if (err) throw err;
    const number = String(S.settings.whatsapp || '260778799099').replace(/\D/g, '');
    const url = `https://wa.me/${number}?text=${encodeURIComponent(buildMessage(order))}`;
    const mine = jget('gpp_orders', []);
    mine.unshift({ ...order, status: 'new', created_at: new Date().toISOString(), wa: url, fresh: true });
    jset('gpp_orders', mine.slice(0, 20));
    clearCart();
    F.notes = '';
    location.hash = `#track?ref=${order.ref}`;
    setTimeout(() => { window.location.href = url; }, 350);
  } catch (e) {
    console.error(e);
    toast('Could not place order: ' + (e.message || 'network error'), true);
    if (btn) { btn.disabled = false; btn.textContent = 'Checkout via WhatsApp'; }
  } finally { F.busy = false; }
}
