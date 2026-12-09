import { S, sb, $, $$, jget, toast } from './utils.js';

export async function loadWish() {
  if (S.user) {
    const { data } = await sb.from('wishlists').select('product_id');
    S.wish = new Set((data || []).map(r => r.product_id));
  } else S.wish = new Set(jget('gpp_wish', []));
}
export async function toggleWish(id) {
  const on = S.wish.has(id);
  on ? S.wish.delete(id) : S.wish.add(id);
  try {
    if (S.user) {
      if (on) await sb.from('wishlists').delete().eq('user_id', S.user.id).eq('product_id', id);
      else await sb.from('wishlists').insert({ user_id: S.user.id, product_id: id });
    } else localStorage.setItem('gpp_wish', JSON.stringify([...S.wish]));
  } catch (e) { toast('Could not save', true); }
  $$(`.card[data-id="${id}"] .heart, .heart[data-id="${id}"]`).forEach(h => h.classList.toggle('on', !on));
  return !on;
}
export async function mergeWish() {
  const local = jget('gpp_wish', []).filter(id => S.products.some(p => p.id === id));
  if (S.user && local.length) {
    await sb.from('wishlists').upsert(local.map(product_id => ({ user_id: S.user.id, product_id })), { onConflict: 'user_id,product_id', ignoreDuplicates: true });
  }
  if (S.user) localStorage.removeItem('gpp_wish');
  await loadWish();
}
export async function renderSaved(el, card) {
  const items = S.products.filter(p => S.wish.has(p.id));
  el.innerHTML = `<div class="page"><h1>Saved</h1>${S.user ? '' : '<p class="muted">Sign in to keep your saved items on every device.</p>'}
  ${items.length ? `<div class="grid">${items.map(card).join('')}</div>` : '<div class="empty"><p>Nothing saved yet. Tap ♥ on any product.</p><a class="btn" href="#home">Browse</a></div>'}</div>`;
}
