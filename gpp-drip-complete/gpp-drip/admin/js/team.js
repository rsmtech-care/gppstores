import { sb, S, $, $$, esc, when, toast, fail, confirmBox, skeleton, logAct } from './utils.js';

export async function renderTeam(el) {
  if (!S.isOwner) return el.innerHTML = '<div class="page"><div class="empty">Owner only.</div></div>';
  el.innerHTML = `<div class="page"><h1>Team</h1>${skeleton(2)}</div>`;
  const { data, error } = await sb.from('admins').select('*').order('created_at');
  if (error) return fail(error, 'Could not load team');
  el.innerHTML = `<div class="page"><h1>Team</h1>
  <div class="box"><table class="tbl"><tr><th>Email</th><th>Role</th><th>Added</th><th></th></tr>${data.map(a => `<tr data-u="${a.user_id}" data-e="${esc(a.email)}"><td>${esc(a.email)}</td>
   <td><select data-role>${['owner', 'staff'].map(r => `<option ${a.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td><td>${when(a.created_at)}</td>
   <td><button class="btn sm danger" data-rm ${a.user_id === S.user.id ? 'disabled title="You cannot remove yourself"' : ''}>Remove</button></td></tr>`).join('')}</table></div>
  <form id="af" class="box"><h3>Add member</h3><input name="email" type="email" placeholder="Email (they must have signed up already)" required>
   <select name="role"><option>staff</option><option>owner</option></select><button class="btn">Add member</button>
   <p class="muted">New members must sign out and sign back in to get their role.</p></form></div>`;
  $$('[data-role]', el).forEach(s => s.onchange = async () => {
    const tr = s.closest('tr');
    try { const { data: msg, error } = await sb.rpc('add_admin', { p_email: tr.dataset.e, p_role: s.value }); if (error) throw error; await logAct('team.role', `${tr.dataset.e} → ${s.value}`); toast(msg); }
    catch (e) { fail(e); renderTeam(el); }
  });
  $$('[data-rm]', el).forEach(b => b.onclick = async () => {
    const tr = b.closest('tr');
    if (!await confirmBox(`Remove ${tr.dataset.e} from the team?`)) return;
    try { const { data: msg, error } = await sb.rpc('drop_admin', { p_user: tr.dataset.u }); if (error) throw error; await logAct('team.removed', tr.dataset.e); toast(msg); renderTeam(el); }
    catch (e) { fail(e); }
  });
  $('#af', el).onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try { const { data: msg, error } = await sb.rpc('add_admin', { p_email: f.email, p_role: f.role }); if (error) throw error; await logAct('team.added', `${f.email} (${f.role})`); toast(msg); renderTeam(el); }
    catch (err) { fail(err); }
  };
}
