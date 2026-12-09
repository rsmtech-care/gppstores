import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { config } from './config.js';

export const sb = createClient(config.supabaseUrl, config.supabaseAnonKey);
export const S = { settings: {}, products: [], user: null, profile: null, wish: new Set() };
export const bus = new EventTarget();

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => (n == null || n === '') ? '' : 'K' + Number(n).toLocaleString('en-ZM', { maximumFractionDigits: 2 });
export const unit = p => p.sale_price != null ? Number(p.sale_price) : (p.price != null ? Number(p.price) : null);
export const onSale = p => p.sale_price != null && p.price != null && Number(p.sale_price) < Number(p.price);
export const list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const jset = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const BRANDS = {
  gpp:   { name: 'GPP Drip',          color: '#F2B84B' },
  '2fly': { name: '2FLY Labels',       color: '#CFC6E8' },
  saints: { name: 'Elevated Saints',   color: '#7FA3BF' },
  beauty: { name: 'Saints Beauty',     color: '#B8893A' }
};
export const brandName = b => (BRANDS[b] || { name: b }).name;
export const brandColor = b => (BRANDS[b] || { color: '#F2B84B' }).color;

export function imgUrl(n) {
  if (!n) return 'images/placeholder.svg';
  if (/^https?:/i.test(n)) return n;
  if (/\.[a-z0-9]{2,5}$/i.test(n)) return `${config.supabaseUrl}/storage/v1/object/public/products/${encodeURIComponent(n)}`;
  return `images/${n}.svg`;
}
export const imgErr = "this.onerror=null;this.src='images/placeholder.svg'";

export const sectionName = s => String(s || '').split('/').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' › ');
export function catOf(p) {
  const s = p.section || '';
  if (s.startsWith('clothes/street')) return 'street';
  if (s.startsWith('clothes/smart')) return 'smart';
  if (s.startsWith('shoes')) return 'shoes';
  if (s.startsWith('makeup')) return 'makeup';
  return 'other';
}
export function stock(p) {
  const sold = !p.in_stock || (p.qty != null && p.qty <= 0);
  const low = !sold && p.qty != null && p.qty <= 3;
  return { sold, low };
}
export function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('260')) return d;
  if (d.startsWith('0')) d = d.slice(1);
  return '260' + d;
}

export function toast(msg, bad = false) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

const modals = [];
export function modal(html, cls = '') {
  const el = document.createElement('div');
  el.className = 'modal ' + cls;
  el.innerHTML = `<div class="sheet" role="dialog"><button class="x" aria-label="Close">✕</button>${html}</div>`;
  const close = () => { el.remove(); const i = modals.indexOf(close); if (i > -1) modals.splice(i, 1); };
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('.x')) close(); });
  document.body.appendChild(el);
  modals.push(close);
  return { el, close };
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modals.length) modals[modals.length - 1](); });

export function sizeGuide() {
  modal(`<h2>Size guide</h2>
  <table class="tbl"><tr><th>Size</th><th>Chest (cm)</th><th>Waist (cm)</th></tr>
  <tr><td>S</td><td>88–94</td><td>73–79</td></tr><tr><td>M</td><td>95–101</td><td>80–86</td></tr>
  <tr><td>L</td><td>102–108</td><td>87–93</td></tr><tr><td>XL</td><td>109–115</td><td>94–100</td></tr>
  <tr><td>XXL</td><td>116–122</td><td>101–107</td></tr></table>
  <p class="muted">Shoes: UK 6–12. Between sizes? WhatsApp us and we will help.</p>`);
}
