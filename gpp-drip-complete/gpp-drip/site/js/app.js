import { sb, S, bus, $, $$, esc, toast, jget, jset } from './utils.js';
import { renderHome, renderSearch, bindActions, card } from './shop.js';
import { renderProduct } from './product.js';
import { renderBag, cartCount } from './cart.js';
import { renderAccount, renderTrack, stopTrack } from './account.js';
import { loadWish, mergeWish, renderSaved } from './wishlist.js';

const view = $('#view');
bindActions(view);

async function loadProducts() {
  const { data, error } = await sb.from('products').select('*').eq('status', 'published').is('deleted_at', null)
    .order('sort', { ascending: true }).order('created_at', { ascending: false });
  if (error) { console.error(error); toast('Could not load products', true); return; }
  S.products = data;
}
async function loadSettings() {
  const { data } = await sb.from('shop_settings').select('*').eq('id', 1).maybeSingle();
  if (data) S.settings = data;
}
async function loadProfile() {
  if (!S.user) { S.profile = null; return; }
  const { data } = await sb.from('profiles').select('*').eq('id', S.user.id).maybeSingle();
  S.profile = data;
}

function renderChrome() {
  const s = S.settings;
  const key = 'gpp_ann_' + (s.announcement || '').length + (s.announcement || '').slice(0, 20);
  const a = $('#ann');
  if (s.announcement_on && s.announcement && !localStorage.getItem(key)) {
    a.hidden = false; a.innerHTML = `<span>${esc(s.announcement)}</span><button aria-label="Dismiss">✕</button>`;
    $('button', a).onclick = () => { localStorage.setItem(key, '1'); a.hidden = true; };
  } else a.hidden = true;
  const c = $('#closed'); c.hidden = s.orders_open !== false;
  const n = cartCount();
  $$('.bagc').forEach(b => { b.textContent = n; b.hidden = !n; });
  $$('[data-r]').forEach(l => l.classList.toggle('on', l.dataset.r === current));
}

let current = 'home';
function route() {
  const raw = location.hash.slice(1) || 'home';
  const [path, qs] = raw.split('?');
  const [name, arg] = path.split('/');
  const params = new URLSearchParams(qs || '');
  current = ['home', 'search', 'saved', 'bag', 'account', 'product', 'track'].includes(name) ? name : 'home';
  if (current !== 'track') stopTrack();
  view.onclick = null;
  ({
    home: () => renderHome(view),
    search: () => renderSearch(view, params),
    saved: () => renderSaved(view, card),
    bag: () => renderBag(view),
    account: () => renderAccount(view),
    product: () => renderProduct(view, arg),
    track: () => renderTrack(view, params)
  })[current]();
  renderChrome();
}

let lastKey = '';
const refresh = () => {
  if (['track'].includes(current)) return renderChrome();
  const active = document.activeElement;
  if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return renderChrome();
  const y = scrollY; route(); scrollTo(0, y);
};
window.addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
bus.addEventListener('cart', renderChrome);
bus.addEventListener('refresh', refresh);

function onProduct(p) {
  const ok = r => r && r.status === 'published' && !r.deleted_at;
  if (p.eventType === 'DELETE') S.products = S.products.filter(x => x.id !== p.old.id);
  else {
    const r = p.new, i = S.products.findIndex(x => x.id === r.id);
    if (!ok(r)) { if (i > -1) S.products.splice(i, 1); }
    else if (i > -1) S.products[i] = r; else S.products.unshift(r);
  }
  bus.dispatchEvent(new Event('refresh'));
}
sb.channel('shop-live')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, onProduct)
  .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shop_settings', filter: 'id=eq.1' }, p => { S.settings = p.new; bus.dispatchEvent(new Event('refresh')); })
  .subscribe();

// Safety net: soft-deleted rows stop being visible to anon, so realtime cannot announce them.
const resync = async () => { await loadProducts(); bus.dispatchEvent(new Event('refresh')); };
setInterval(resync, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resync(); });

sb.auth.onAuthStateChange((ev, session) => {
  setTimeout(async () => {
    const was = S.user?.id; S.user = session?.user ?? null;
    if (S.user?.id === was && ev !== 'SIGNED_IN') return;
    await loadProfile();
    S.user ? await mergeWish() : await loadWish();
    if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') { if (current === 'account') route(); else refresh(); }
  }, 0);
});

(async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  S.user = session?.user ?? null;
  await Promise.all([loadSettings(), loadProducts(), loadProfile()]);
  await loadWish();
  $('#boot')?.remove();
  route();
})();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
let deferred;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferred = e;
  if (jget('gpp_noinstall', false)) return;
  const b = $('#install'); b.hidden = false;
  $('#ib', b).onclick = async () => { b.hidden = true; deferred.prompt(); };
  $('#ix', b).onclick = () => { b.hidden = true; jset('gpp_noinstall', true); };
});
