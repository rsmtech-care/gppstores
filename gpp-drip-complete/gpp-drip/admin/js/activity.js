import { sb, S, $, esc, when, fail, skeleton } from './utils.js';

let page = 0, filter = '';
export async function renderActivity(el) {
  if (!S.isOwner) return el.innerHTML = '<div class="page"><div class="empty">Owner only.</div></div>';
  el.innerHTML = `<div class="page"><h1>Activity</h1>${skeleton(3)}</div>`;
  let q = sb.from('activity').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(page * 50, page * 50 + 49);
  if (filter) q = q.like('action', filter + '.%');
  const { data, count, error } = await q;
  if (error) return fail(error, 'Could not load activity');
  const pages = Math.max(1, Math.ceil((count || 0) / 50));
  el.innerHTML = `<div class="page"><h1>Activity</h1>
  <select id="f">${['', 'product', 'order', 'settings', 'team'].map(f => `<option value="${f}" ${filter === f ? 'selected' : ''}>${f || 'all'}</option>`).join('')}</select>
  ${data.length ? `<div class="box"><table class="tbl"><tr><th>Time</th><th>User</th><th>Action</th><th>Detail</th></tr>${data.map(a => `<tr><td>${when(a.created_at)}</td><td>${esc(a.user_email)}</td><td>${esc(a.action)}</td><td>${esc(a.detail)}</td></tr>`).join('')}</table></div>` : '<div class="empty">No activity yet</div>'}
  <div class="row"><button class="btn sm ghost" id="pv" ${page ? '' : 'disabled'}>Prev</button><span class="muted">Page ${page + 1} of ${pages}</span><button class="btn sm ghost" id="nx" ${page + 1 >= pages ? 'disabled' : ''}>Next</button></div></div>`;
  $('#f', el).onchange = e => { filter = e.target.value; page = 0; renderActivity(el); };
  $('#pv', el).onclick = () => { page--; renderActivity(el); };
  $('#nx', el).onclick = () => { page++; renderActivity(el); };
}
