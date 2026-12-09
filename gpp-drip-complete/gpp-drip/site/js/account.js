import { S, sb, $, $$, esc, money, toast, jget, bus } from './utils.js';

export function renderAccount(el) {
  if (!S.user) {
    let signup = false;
    const draw = () => {
      el.innerHTML = `<div class="page narrow"><h1>${signup ? 'Create account' : 'Sign in'}</h1>
      <form id="af" class="box">
        ${signup ? '<input name="name" placeholder="Full name" required><input name="phone" type="tel" placeholder="Phone">' : ''}
        <input name="email" type="email" placeholder="Email" required autocomplete="email">
        <input name="password" type="password" placeholder="Password (min 6)" minlength="6" required autocomplete="${signup ? 'new-password' : 'current-password'}">
        <button class="btn" type="submit">${signup ? 'Create account' : 'Sign in'}</button></form>
      <button class="link" id="tg">${signup ? 'Have an account? Sign in' : 'New here? Create account'}</button>
      <p class="muted">You can also order without an account. <a href="#track">Track an order</a></p></div>`;
      $('#tg', el).onclick = () => { signup = !signup; draw(); };
      $('#af', el).onsubmit = async e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target)); const btn = $('button[type=submit]', el); btn.disabled = true;
        const res = signup
          ? await sb.auth.signUp({ email: f.email, password: f.password, options: { data: { name: f.name, phone: f.phone } } })
          : await sb.auth.signInWithPassword({ email: f.email, password: f.password });
        btn.disabled = false;
        if (res.error) return toast(res.error.message, true);
        if (signup && !res.data.session) return toast('Check your email to confirm your account');
        toast('Welcome!');
      };
    };
    return draw();
  }
  el.innerHTML = `<div class="page narrow"><h1>My account</h1><p class="muted">${esc(S.user.email)}</p>
  <form id="pf" class="box"><input name="name" placeholder="Name" value="${esc(S.profile?.name || '')}">
  <input name="phone" type="tel" placeholder="Phone" value="${esc(S.profile?.phone || '')}">
  <input name="address" placeholder="Address" value="${esc(S.profile?.address || '')}">
  <button class="btn" type="submit">Save details</button></form>
  <h2>Order history</h2><div id="oh" class="box"><div class="skel"></div></div>
  <button class="btn ghost" id="so">Sign out</button></div>`;
  $('#pf', el).onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const { error } = await sb.from('profiles').upsert({ id: S.user.id, ...f });
    if (error) return toast('Could not save', true);
    S.profile = { ...S.profile, ...f }; toast('Saved');
  };
  $('#so', el).onclick = () => sb.auth.signOut();
  sb.from('orders').select('ref,total,status,created_at').eq('user_id', S.user.id).order('created_at', { ascending: false }).then(({ data }) => {
    $('#oh', el).innerHTML = data?.length ? data.map(o => `<a class="orow" href="#track?ref=${o.ref}"><b>${o.ref}</b><span>${new Date(o.created_at).toLocaleDateString()}</span><span>${money(o.total)}</span><span class="st ${o.status}">${o.status}</span></a>`).join('') : '<p class="muted">No orders yet.</p>';
  });
}

let ch;
export const stopTrack = () => { if (ch) { sb.removeChannel(ch); ch = null; } };
const STEPS = [['new', 'Received'], ['confirmed', 'Confirmed'], ['sent', 'Sent'], ['done', 'Done']];

export async function renderTrack(el, params) {
  stopTrack();
  const ref = (params.get('ref') || '').trim().toUpperCase();
  el.innerHTML = `<div class="page narrow"><h1>Track order</h1>
  <form id="tf" class="box row"><input id="tr" class="grow" placeholder="Order ref e.g. GPP-1206-A4F2K" value="${esc(ref)}"><button class="btn">Track</button></form><div id="tv"></div></div>`;
  $('#tf', el).onsubmit = e => { e.preventDefault(); location.hash = `#track?ref=${encodeURIComponent($('#tr', el).value.trim())}`; };
  if (!ref) return;
  const out = $('#tv', el);
  out.innerHTML = '<div class="skel"></div>';
  const local = jget('gpp_orders', []).find(o => o.ref === ref);
  let o = null;
  if (S.user) { const { data } = await sb.from('orders').select('*').eq('ref', ref).maybeSingle(); o = data; }
  const fromDb = !!o; o = o || local;
  if (!o) { out.innerHTML = '<div class="empty"><p>We could not find that order here. Guest orders can only be tracked on the phone that placed them. Message us on WhatsApp for an update.</p></div>'; return; }
  const draw = o => {
    const idx = STEPS.findIndex(s => s[0] === o.status);
    const fresh = o.fresh && Date.now() - new Date(o.created_at) < 36e5;
    out.innerHTML = `${fresh ? `<div class="confirm"><h2>Order sent ✓</h2><p>Your reference — screenshot it:</p><div class="ref">${esc(o.ref)}</div>
      <p class="muted">Finish by sending the WhatsApp message. We reply to confirm.</p>
      ${o.wa ? `<a class="btn wa" href="${esc(o.wa)}">Open WhatsApp again</a>` : ''}
      <button class="btn ghost" id="sv">Save this link</button></div>` : ''}
    <div class="box"><h3>${esc(o.ref)}</h3>
    ${o.status === 'cancelled' ? '<div class="banner warn">This order was cancelled.</div>' : `<ol class="tl">${STEPS.map((s, i) => `<li class="${i <= idx ? 'on' : ''}"><i></i>${s[1]}</li>`).join('')}</ol>`}
    ${!fromDb ? '<small class="muted">Live status updates need a signed-in account. Message us on WhatsApp for the latest.</small>' : ''}</div>
    <div class="box"><h3>Details</h3>${(o.items || []).map(i => `<div class="orow"><span>${esc(i.name)} ${[i.colour, i.size].filter(Boolean).map(esc).join(' · ')} ×${i.qty}</span><b>${i.price == null ? '—' : money(i.price * i.qty)}</b></div>`).join('')}
    <div class="orow"><span>Delivery${o.delivery_zone ? ' (' + esc(o.delivery_zone) + ')' : ''}</span><b>${money(o.delivery_fee)}</b></div>
    <div class="orow tot"><span>Total</span><b>${money(o.total)}</b></div>
    <small class="muted">${esc(o.method)}${o.address ? ' · ' + esc(o.address) : ''}</small></div>`;
    $('#sv', out)?.addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}#track?ref=${o.ref}`;
      try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link', url); }
    });
  };
  draw(o);
  if (fromDb) {
    ch = sb.channel('track-' + ref).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `ref=eq.${ref}` }, p => draw(p.new)).subscribe();
  }
}
