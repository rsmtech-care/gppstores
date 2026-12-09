import { sb, S, $, $$, esc, money, when, normPhone, imgSrc, toast, fail, drawer, skeleton, logAct, debounce } from './utils.js';

let ORD = [], root = null, tab = 'new', badgeFn = () => {};
const T = { q: '', from: '', to: '' };
const STATUSES = ['new', 'confirmed', 'sent', 'done', 'cancelled'];

export async function initOrders(setBadge) {
  badgeFn = setBadge;
  const { data, error } = await sb.from('orders').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) return fail(error, 'Could not load orders');
  ORD = data; badgeFn(count('new'));
}
export const allOrders = () => ORD;
const count = s => s === 'all' ? ORD.length : ORD.filter(o => o.status === s).length;

let ctx;
function beep() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    [880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.25;
      o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.25);
    });
  } catch (e) { /* audio blocked until first tap */ }
}
document.addEventListener('click', () => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch { } }, { once: true });

export function onOrderChange(p) {
  if (p.eventType === 'INSERT') { ORD.unshift(p.new); beep(); toast(`New order ${p.new.ref}`); }
  else if (p.eventType === 'UPDATE') { const i = ORD.findIndex(o => o.id === p.new.id); if (i > -1) ORD[i] = p.new; else ORD.unshift(p.new); }
  else if (p.eventType === 'DELETE') ORD = ORD.filter(o => o.id !== p.old.id);
  badgeFn(count('new'));
  if (root && location.hash.startsWith('#orders') && $('#ol', root)) { tabs(); rows(); }
}

export function renderOrders(el) {
  root = el;
  el.innerHTML = `<div class="page"><h1>Orders</h1><div id="tabs" class="tabsr"></div>
  <div class="filters"><input id="q" type="search" placeholder="Search ref, phone or name…" value="${esc(T.q)}"><input id="df" type="date" value="${T.from}"><input id="dt" type="date" value="${T.to}"></div>
  <div id="ol">${skeleton()}</div></div>`;
  $('#q', el).oninput = debounce(e => { T.q = e.target.value; rows(); });
  $('#df', el).onchange = e => { T.from = e.target.value; rows(); };
  $('#dt', el).onchange = e => { T.to = e.target.value; rows(); };
  tabs(); rows();
}
function tabs() {
  const t = $('#tabs', root); if (!t) return;
  t.innerHTML = [...STATUSES, 'all'].map(s => `<button class="${tab === s ? 'on' : ''}" data-t="${s}">${s}<i>${count(s)}</i></button>`).join('');
  t.onclick = e => { const b = e.target.closest('[data-t]'); if (b) { tab = b.dataset.t; tabs(); rows(); } };
}
function rows() {
  const q = T.q.trim().toLowerCase();
  const from = T.from ? new Date(T.from + 'T00:00:00') : null, to = T.to ? new Date(T.to + 'T23:59:59') : null;
  const r = ORD.filter(o => (tab === 'all' || o.status === tab)
    && (!q || [o.ref, o.phone, o.customer_name].some(x => String(x).toLowerCase().includes(q)))
    && (!from || new Date(o.created_at) >= from) && (!to || new Date(o.created_at) <= to));
  const L = $('#ol', root); if (!L) return;
  L.innerHTML = r.length ? r.map(o => `<div class="orow2" data-id="${o.id}"><div><b>${esc(o.ref)}</b><div class="muted">${esc(o.customer_name)} · ${esc(o.phone)}</div></div>
    <div class="r"><b>${money(o.total)}</b><div class="muted">${when(o.created_at)}</div><span class="bd st-${o.status}">${o.status}</span></div></div>`).join('') : '<div class="empty">No orders here.</div>';
  L.onclick = e => { const row = e.target.closest('.orow2'); if (row) open(ORD.find(o => o.id === +row.dataset.id)); };
}

const waMsg = o => `Hi ${o.customer_name}, this is GPP Drip about your order ${o.ref} (total ${money(o.total)}). `;
export const waLink = (o, text) => `https://wa.me/${normPhone(o.phone)}?text=${encodeURIComponent(text ?? waMsg(o))}`;

function open(o) {
  if (!o) return;
  const d = drawer(`<h2>${esc(o.ref)}</h2><small class="muted">${when(o.created_at)}</small>
  <div class="box"><b>${esc(o.customer_name)}</b><div><a class="link" href="tel:+${normPhone(o.phone)}">${esc(o.phone)}</a>
   <a class="btn sm wa" target="_blank" rel="noopener" href="${waLink(o)}">Open in WhatsApp</a></div></div>
  <div class="box">${(o.items || []).map(i => `<div class="it"><img src="${esc(imgSrc(i.img))}" alt=""><div class="grow"><b>${esc(i.name)}</b><div class="muted">${[i.colour, i.size].filter(Boolean).map(esc).join(' · ')} × ${i.qty}</div></div><div>${i.price == null ? '—' : money(i.price)}</div></div>`).join('')}
   <div class="sumr"><span>Subtotal</span><b>${money(o.subtotal)}</b></div><div class="sumr"><span>Delivery</span><b>${money(o.delivery_fee)}</b></div><div class="sumr tot"><span>Total</span><b>${money(o.total)}</b></div></div>
  <div class="box"><b>${esc(o.method)}</b>${o.delivery_zone ? ' · ' + esc(o.delivery_zone) : ''}<div>${esc(o.address || '')}</div>${o.notes ? `<div class="muted">Customer note: ${esc(o.notes)}</div>` : ''}</div>
  <label>Internal notes<textarea id="in">${esc(o.internal_notes || '')}</textarea></label><button class="btn sm ghost" id="sn">Save note</button>
  <label>Status<select id="st">${STATUSES.map(s => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
  <div class="row"><button class="btn ghost" id="pr">Print receipt</button><button class="btn ghost" id="pk">Print picking slip</button></div>`);
  $('#sn', d.el).onclick = async () => {
    const { error } = await sb.from('orders').update({ internal_notes: $('#in', d.el).value, updated_at: new Date().toISOString() }).eq('id', o.id);
    error ? fail(error, 'Save failed') : (toast('Note saved'), logAct('order.note', o.ref));
  };
  $('#st', d.el).onchange = async e => {
    const s = e.target.value;
    const { error } = await sb.from('orders').update({ status: s, updated_at: new Date().toISOString() }).eq('id', o.id);
    if (error) { e.target.value = o.status; return fail(error, 'Status change failed'); }
    o.status = s; await logAct('order.status', `${o.ref} → ${s}`); toast(`Marked ${s}`);
    const i = ORD.findIndex(x => x.id === o.id); if (i > -1) ORD[i] = { ...ORD[i], status: s };
    badgeFn(count('new')); tabs(); rows();
  };
  $('#pr', d.el).onclick = () => printSlip(o, true);
  $('#pk', d.el).onclick = () => printSlip(o, false);
}

function printSlip(o, prices) {
  const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print', true);
  w.document.write(`<!doctype html><title>${esc(o.ref)}</title><style>body{font:14px sans-serif;max-width:380px;margin:20px auto}table{width:100%;border-collapse:collapse}td{padding:4px 0;border-bottom:1px dashed #999}.r{text-align:right}h2{margin:0}</style>
  <h2>GPP Drip Stores</h2><div>${prices ? 'Receipt' : 'Picking slip'} · ${esc(o.ref)}<br>${when(o.created_at)}</div><hr>
  <div><b>${esc(o.customer_name)}</b><br>${esc(o.phone)}<br>${esc(o.method)}${o.delivery_zone ? ' · ' + esc(o.delivery_zone) : ''}<br>${esc(o.address || '')}</div><hr>
  <table>${(o.items || []).map(i => `<tr><td>${esc(i.name)}<br><small>${[i.colour, i.size].filter(Boolean).map(esc).join(' / ')}</small></td><td class="r">×${i.qty}</td>${prices ? `<td class="r">${i.price == null ? '—' : money(i.price * i.qty)}</td>` : ''}</tr>`).join('')}</table>
  ${prices ? `<p class="r">Subtotal ${money(o.subtotal)}<br>Delivery ${money(o.delivery_fee)}<br><b>Total ${money(o.total)}</b></p>` : ''}
  ${o.notes ? `<p>Note: ${esc(o.notes)}</p>` : ''}<script>onload=()=>print()<\/script>`);
  w.document.close();
}
