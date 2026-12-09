import { sb, S, $, esc, money, when, skeleton, fail, normPhone } from './utils.js';
import { waLink } from './orders.js';

let chart;
export async function renderOverview(el) {
  el.innerHTML = `<div class="page"><h1>Overview</h1>${skeleton(3)}</div>`;
  try {
    const since30 = new Date(Date.now() - 30 * 864e5).toISOString(), d7 = Date.now() - 7 * 864e5;
    const [{ data: orders, error: e1 }, { data: prods, error: e2 }] = await Promise.all([
      sb.from('orders').select('*').gte('created_at', since30).order('created_at', { ascending: false }).limit(1000),
      sb.from('products').select('id,qty,in_stock').is('deleted_at', null)
    ]);
    if (e1 || e2) throw e1 || e2;
    const { data: newOnes } = await sb.from('orders').select('id,ref,customer_name,phone,total,created_at,status').eq('status', 'new').order('created_at', { ascending: false });
    const good = o => ['confirmed', 'sent', 'done'].includes(o.status);
    const w = orders.filter(o => good(o) && new Date(o.created_at) >= d7);
    const low = prods.filter(p => p.in_stock && p.qty != null && p.qty <= 3).length;
    const cards = [];
    if (S.isOwner) cards.push(['Revenue (7 days)', money(w.reduce((s, o) => s + Number(o.total), 0))], ['Orders (7 days)', w.length]);
    cards.push(['New orders', (newOnes || []).length], ['Low stock', low]);
    const stale = (newOnes || []).filter(o => Date.now() - new Date(o.created_at) > 864e5);
    let html = `<div class="page"><h1>Overview</h1><div class="stats">${cards.map(([l, v]) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`).join('')}</div>`;
    if (S.isOwner) html += `<div class="box"><h3>Revenue — last 30 days</h3><canvas id="ch" height="140"></canvas></div><div class="box"><h3>Top 5 products (30 days)</h3><div id="top"></div></div><div class="box"><h3>Recent activity</h3><div id="act"></div></div>`;
    html += `<div class="box"><h3>Abandoned orders (new, older than 24h)</h3>${stale.length ? stale.map(o => `<div class="orow2"><div><b>${esc(o.ref)}</b><div class="muted">${esc(o.customer_name)} · ${money(o.total)} · ${when(o.created_at)}</div></div>
      <a class="btn sm wa" target="_blank" rel="noopener" href="${waLink(o, `Hi ${o.customer_name}, we saw your order ${o.ref} at GPP Drip. Would you like to go ahead?`)}">Open WhatsApp</a></div>`).join('') : '<div class="muted">None. Nice.</div>'}</div></div>`;
    el.innerHTML = html;
    if (!S.isOwner) return;

    const days = [...Array(30)].map((_, i) => { const d = new Date(Date.now() - (29 - i) * 864e5); return d.toISOString().slice(0, 10); });
    const byDay = Object.fromEntries(days.map(d => [d, 0]));
    orders.filter(good).forEach(o => { const k = new Date(o.created_at).toISOString().slice(0, 10); if (k in byDay) byDay[k] += Number(o.total); });
    if (chart) chart.destroy();
    if (window.Chart) chart = new Chart($('#ch', el), { type: 'line', data: { labels: days.map(d => d.slice(5)), datasets: [{ label: 'Revenue (K)', data: days.map(d => byDay[d]), borderColor: '#F2B84B', backgroundColor: '#F2B84B33', fill: true, tension: .3 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#8a7d70' }, grid: { color: '#3a2c22' } }, y: { ticks: { color: '#8a7d70' }, grid: { color: '#3a2c22' }, beginAtZero: true } } } });

    const agg = {};
    orders.filter(good).forEach(o => (o.items || []).forEach(i => { const a = agg[i.name] ||= { q: 0, r: 0 }; a.q += i.qty; a.r += (i.price || 0) * i.qty; }));
    const top = Object.entries(agg).sort((a, b) => b[1].q - a[1].q).slice(0, 5);
    $('#top', el).innerHTML = top.length ? top.map(([n, a]) => `<div class="sumr"><span>${esc(n)}</span><b>${a.q} sold · ${money(a.r)}</b></div>`).join('') : '<div class="muted">No confirmed sales yet.</div>';

    const { data: acts } = await sb.from('activity').select('*').order('created_at', { ascending: false }).limit(10);
    $('#act', el).innerHTML = acts?.length ? acts.map(a => `<div class="sumr"><span>${esc(a.action)} — ${esc(a.detail || '')}</span><small class="muted">${when(a.created_at)}</small></div>`).join('') : '<div class="muted">No activity yet</div>';
  } catch (e) { fail(e, 'Overview failed'); }
}
