import { sb, S, $, $$, esc, toast, closeTop, hasLayer } from './utils.js';
import { renderProducts, onProductChange } from './products.js';
import { renderOrders, initOrders, onOrderChange } from './orders.js';
import { renderOverview } from './overview.js';
import { renderSettings } from './settings.js';
import { renderTeam } from './team.js';
import { renderActivity } from './activity.js';

const view = $('#view');
const { data: { session } } = await sb.auth.getSession();
if (!session) { location.replace('signin.html'); throw new Error('redirect'); }
S.user = session.user;

async function gate() {
  const { data: ok, error } = await sb.rpc('is_admin');
  if (error || !ok) {
    document.body.innerHTML = `<div class="gate"><h1>No admin access</h1><p class="muted">${esc(S.user.email)} is not on the team.</p><button class="btn" id="so">Sign out</button></div>`;
    $('#so').onclick = async () => { await sb.auth.signOut(); location.replace('signin.html'); };
    throw new Error('not admin');
  }
  const { data: own } = await sb.rpc('is_owner');
  S.isOwner = window.isOwner = !!own;
}
await gate();

const PAGES = {
  products: { label: 'Products', icon: '▦', fn: renderProducts },
  orders: { label: 'Orders', icon: '✉', fn: renderOrders },
  overview: { label: 'Overview', icon: '◔', fn: renderOverview },
  settings: { label: 'Settings', icon: '⚙', fn: renderSettings, owner: true },
  team: { label: 'Team', icon: '☺', fn: renderTeam, owner: true },
  activity: { label: 'Activity', icon: '≡', fn: renderActivity, owner: true }
};
const visible = Object.entries(PAGES).filter(([, p]) => !p.owner || S.isOwner);
$('#nav').innerHTML = visible.map(([k, p]) => `<a href="#${k}" data-r="${k}"><b>${p.icon}</b><span>${p.label}</span>${k === 'orders' ? '<i id="ob" hidden>0</i>' : ''}</a>`).join('');
$('#who').textContent = `${S.user.email} · ${S.isOwner ? 'owner' : 'staff'}`;
$('#so').onclick = async () => { await sb.auth.signOut(); location.replace('signin.html'); };

const setBadge = n => { const b = $('#ob'); if (b) { b.textContent = n; b.hidden = !n; } };

function route() {
  const k = (location.hash.slice(1).split('/')[0]) || 'products';
  const pg = PAGES[k] && (!PAGES[k].owner || S.isOwner) ? k : 'products';
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === pg));
  PAGES[pg].fn(view);
}
window.addEventListener('hashchange', route);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeTop();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (!location.hash.startsWith('#products') && location.hash !== '') location.hash = '#products';
    setTimeout(() => $('#q')?.focus(), 80);
  }
});

const dot = $('#live');
sb.channel('admin-live')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onOrderChange)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, onProductChange)
  .subscribe(st => { dot.className = 'dot ' + (st === 'SUBSCRIBED' ? 'on' : 'off'); dot.title = st === 'SUBSCRIBED' ? 'Live' : 'Reconnecting…'; });

sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') location.replace('signin.html'); });
await initOrders(setBadge);
route();
