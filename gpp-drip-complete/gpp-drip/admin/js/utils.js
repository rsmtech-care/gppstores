import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { config } from './config.js';

export const sb = createClient(config.supabaseUrl, config.supabaseAnonKey);
export const S = { user: null, isOwner: false };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => n == null || n === '' ? '—' : 'K' + Number(n).toLocaleString('en-ZM', { maximumFractionDigits: 2 });
export const when = d => new Date(d).toLocaleString('en-ZM', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const hhmm = () => new Date().toLocaleTimeString('en-ZM', { hour: '2-digit', minute: '2-digit' });
export const list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const unit = p => p.sale_price != null ? Number(p.sale_price) : (p.price != null ? Number(p.price) : null);
export function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('260')) return d;
  if (d.startsWith('0')) d = d.slice(1);
  return '260' + d;
}
export const SECTIONS = ['clothes/street/tees', 'clothes/street/joggers', 'clothes/street/jeans', 'clothes/street/jackets', 'clothes/smart/suits', 'clothes/smart/knits', 'shoes', 'makeup'];
export const BRANDS = ['gpp', '2fly', 'saints', 'beauty'];

export function imgSrc(n) {
  if (!n) return ph('none');
  if (/^https?:/i.test(n)) return n;
  if (/\.[a-z0-9]{2,5}$/i.test(n)) return `${config.supabaseUrl}/storage/v1/object/public/products/${encodeURIComponent(n)}`;
  return ph(n);
}
function ph(k) {
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#251913"/><text x="50" y="54" font-size="11" fill="#F2B84B" text-anchor="middle" font-family="sans-serif">${k}</text></svg>`);
}
export const isUploaded = n => /\.[a-z0-9]{2,5}$/i.test(n || '') && !/^https?:/i.test(n);

export function toast(msg, bad = false) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  box.appendChild(t); setTimeout(() => t.remove(), 3500);
}
export const fail = (e, ctx = '') => { console.error(ctx, e); toast((ctx ? ctx + ': ' : '') + (e?.message || 'Something went wrong'), true); };
export const skeleton = (n = 4) => Array.from({ length: n }, () => '<div class="skel"></div>').join('');

const stack = [];
function layer(html, cls) {
  const el = document.createElement('div'); el.className = cls;
  el.innerHTML = html; document.body.appendChild(el);
  const close = () => { el.remove(); const i = stack.indexOf(close); if (i > -1) stack.splice(i, 1); };
  stack.push(close);
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) close(); });
  return { el, close };
}
export const modal = (html, cls = '') => layer(`<div class="sheet ${cls}"><button class="x" data-close aria-label="Close">✕</button>${html}</div>`, 'modal');
export const drawer = html => layer(`<div class="panel"><button class="x" data-close aria-label="Close">✕</button>${html}</div>`, 'drawer');
export const closeTop = () => { if (stack.length) { stack[stack.length - 1](); return true; } return false; };
export const hasLayer = () => stack.length > 0;
export function confirmBox(msg) {
  return new Promise(res => {
    const m = modal(`<p>${esc(msg)}</p><div class="row"><button class="btn ghost" id="cn">Cancel</button><button class="btn danger" id="cy">Confirm</button></div>`, 'small');
    $('#cn', m.el).onclick = () => { m.close(); res(false); };
    $('#cy', m.el).onclick = () => { m.close(); res(true); };
  });
}

export async function logAct(action, detail) {
  try { await sb.from('activity').insert({ user_id: S.user.id, user_email: S.user.email, action, detail: String(detail ?? '') }); }
  catch (e) { console.error('activity', e); }
}
