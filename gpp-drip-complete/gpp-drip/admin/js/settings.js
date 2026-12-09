import { sb, S, $, $$, esc, toast, fail, hhmm, skeleton, logAct } from './utils.js';

export async function renderSettings(el) {
  if (!S.isOwner) return el.innerHTML = '<div class="page"><div class="empty">Owner only.</div></div>';
  el.innerHTML = `<div class="page"><h1>Settings</h1>${skeleton(3)}</div>`;
  const { data: s, error } = await sb.from('shop_settings').select('*').eq('id', 1).maybeSingle();
  if (error || !s) return fail(error || { message: 'Settings row missing' }, 'Could not load settings');
  const dt = s.drop_at ? new Date(new Date(s.drop_at) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  const sec = (id, title, body, open = false) => `<details class="box" ${open ? 'open' : ''}><summary>${title}</summary><form data-s="${id}">${body}<button class="btn sm">Save</button> <small class="muted" data-msg></small></form></details>`;
  el.innerHTML = `<div class="page"><h1>Settings</h1>
  ${sec('info', 'Shop info', `<label>WhatsApp number (e.g. 260778799099)<input name="whatsapp" value="${esc(s.whatsapp || '')}"></label>
    <label>Phone display<input name="phone_display" value="${esc(s.phone_display || '')}"></label>
    <label>Payment info<textarea name="payment_info">${esc(s.payment_info || '')}</textarea></label>
    <label>Delivery note<input name="delivery_note" value="${esc(s.delivery_note || '')}"></label>`, true)}
  ${sec('ann', 'Announcement', `<label>Text<input name="announcement" value="${esc(s.announcement || '')}"></label><label class="sw"><input type="checkbox" name="announcement_on" ${s.announcement_on ? 'checked' : ''}> Show on shop</label>`)}
  ${sec('orders', 'Orders', `<label class="sw"><input type="checkbox" name="orders_open" ${s.orders_open ? 'checked' : ''}> Accepting orders</label><small class="muted">Off shows a banner and disables checkout.</small>`)}
  ${sec('drop', 'Drop', `<label>Drop title<input name="drop_title" value="${esc(s.drop_title || '')}"></label><label>Drop date &amp; time<input type="datetime-local" name="drop_at" value="${dt}"></label>`)}
  ${sec('zones', 'Delivery zones (advanced)', `<label>JSON array of {"name","fee"}<textarea name="delivery_zones" rows="10" spellcheck="false">${esc(JSON.stringify(s.delivery_zones || [], null, 2))}</textarea></label>`)}</div>`;
  $$('form[data-s]', el).forEach(f => f.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(f), g = k => (fd.get(k) ?? '').toString().trim(), id = f.dataset.s;
    let patch = {};
    try {
      if (id === 'info') patch = { whatsapp: g('whatsapp').replace(/\D/g, ''), phone_display: g('phone_display'), payment_info: g('payment_info'), delivery_note: g('delivery_note') };
      if (id === 'ann') patch = { announcement: g('announcement') || null, announcement_on: fd.has('announcement_on') };
      if (id === 'orders') patch = { orders_open: fd.has('orders_open') };
      if (id === 'drop') patch = { drop_title: g('drop_title') || null, drop_at: g('drop_at') ? new Date(g('drop_at')).toISOString() : null };
      if (id === 'zones') {
        const z = JSON.parse(g('delivery_zones'));
        if (!Array.isArray(z) || z.some(x => !x.name || isNaN(Number(x.fee)))) throw new Error('Each zone needs a name and numeric fee');
        patch = { delivery_zones: z };
      }
      const { error } = await sb.from('shop_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1);
      if (error) throw error;
      await logAct('settings.' + id, Object.keys(patch).join(', '));
      toast('Saved at ' + hhmm());
    } catch (err) { fail(err, 'Save failed'); }
  });
}
