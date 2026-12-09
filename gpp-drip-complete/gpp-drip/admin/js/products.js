import { sb, S, $, $$, esc, money, list, unit, imgSrc, isUploaded, SECTIONS, BRANDS, toast, fail, modal, confirmBox, skeleton, logAct, debounce } from './utils.js';

let ALL = [], root = null;
const F = { q: '', section: '', brand: '', status: 'all', stock: '', sort: 'new' };
const SEL = new Set();

async function load() {
  const { data, error } = await sb.from('products').select('*').is('deleted_at', null).order('created_at', { ascending: false });
  if (error) throw error;
  ALL = data;
}
export async function renderProducts(el) {
  root = el; SEL.clear();
  el.innerHTML = `<div class="page"><div class="bar"><h1>Products</h1><button class="btn" id="add">+ Add product</button></div>${skeleton()}</div>`;
  try { await load(); } catch (e) { return fail(e, 'Could not load products'); }
  draw();
}
export function onProductChange(p) {
  if (!root || !ALL.length && p.eventType !== 'INSERT') return;
  if (p.eventType === 'DELETE') ALL = ALL.filter(x => x.id !== p.old.id);
  else {
    const r = p.new, i = ALL.findIndex(x => x.id === r.id);
    if (r.deleted_at) { if (i > -1) ALL.splice(i, 1); }
    else if (i > -1) ALL[i] = r; else ALL.unshift(r);
  }
  if (location.hash.startsWith('#products') && $('#pg', root)) grid();
}

function draw() {
  const sections = [...new Set([...SECTIONS, ...ALL.map(p => p.section)])].sort();
  const brands = [...new Set([...BRANDS, ...ALL.map(p => p.brand)])];
  root.innerHTML = `<div class="page"><div class="bar"><h1>Products</h1><button class="btn" id="add">+ Add product</button></div>
  <div class="filters"><input id="q" type="search" placeholder="Search name…  (Ctrl+K)" value="${esc(F.q)}">
   <select id="fs"><option value="">All sections</option>${sections.map(s => `<option ${F.section === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
   <select id="fb"><option value="">All brands</option>${brands.map(b => `<option ${F.brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
   <select id="fst">${['all', 'draft', 'published', 'archived'].map(s => `<option value="${s}" ${F.status === s ? 'selected' : ''}>${s === 'all' ? 'Any status' : s}</option>`).join('')}</select>
   <select id="fk"><option value="">Any stock</option><option value="in" ${F.stock === 'in' ? 'selected' : ''}>In stock</option><option value="out" ${F.stock === 'out' ? 'selected' : ''}>Sold out</option></select>
   <select id="so"><option value="new">Newest</option><option value="price" ${F.sort === 'price' ? 'selected' : ''}>Price</option><option value="name" ${F.sort === 'name' ? 'selected' : ''}>Name</option></select></div>
  <div id="bulk" class="bulk" hidden></div><div id="pg" class="pgrid"></div></div>`;
  $('#add', root).onclick = () => openForm();
  const on = (id, k, ev = 'onchange') => $(id, root)[ev] = e => { F[k] = e.target.value; grid(); };
  $('#q', root).oninput = debounce(e => { F.q = e.target.value; grid(); });
  on('#fs', 'section'); on('#fb', 'brand'); on('#fst', 'status'); on('#fk', 'stock'); on('#so', 'sort');
  grid();
}

function filtered() {
  const q = F.q.trim().toLowerCase();
  const r = ALL.filter(p => (!q || p.name.toLowerCase().includes(q)) && (!F.section || p.section === F.section) && (!F.brand || p.brand === F.brand)
    && (F.status === 'all' || p.status === F.status) && (!F.stock || (F.stock === 'in') === p.in_stock));
  if (F.sort === 'price') r.sort((a, b) => (unit(a) ?? 1e9) - (unit(b) ?? 1e9));
  else if (F.sort === 'name') r.sort((a, b) => a.name.localeCompare(b.name));
  return r;
}

function grid() {
  const g = $('#pg', root); if (!g) return;
  const items = filtered();
  g.innerHTML = items.length ? items.map(p => `<div class="pc ${SEL.has(p.id) ? 'sel' : ''}" data-id="${p.id}">
    <label class="ck"><input type="checkbox" ${SEL.has(p.id) ? 'checked' : ''}></label>
    <img src="${esc(imgSrc(p.images?.[0]))}" alt="" loading="lazy">
    <div class="pi"><b>${esc(p.name)}</b>
     <div>${p.sale_price != null ? `<span class="gold">${money(p.sale_price)}</span> <s class="muted">${money(p.price)}</s>` : p.price != null ? money(p.price) : '<span class="muted">Ask us</span>'}</div>
     <div class="bds"><span class="bd ${p.in_stock ? 'ok' : 'bad'}">${p.in_stock ? (p.qty != null ? 'Stock ' + p.qty : 'In stock') : 'Sold'}</span><span class="bd st-${p.status}">${p.status}</span>${p.is_new ? '<span class="bd">new</span>' : ''}</div>
     <div class="acts"><button data-a="edit">Edit</button><button data-a="dup">Duplicate</button>${S.isOwner ? '<button data-a="del" class="d">Delete</button>' : ''}</div></div></div>`).join('')
    : '<div class="empty">No products match.</div>';
  g.onclick = e => {
    const c = e.target.closest('.pc'); if (!c) return; const id = +c.dataset.id;
    if (e.target.matches('input[type=checkbox]')) { e.target.checked ? SEL.add(id) : SEL.delete(id); c.classList.toggle('sel', e.target.checked); return bulkBar(); }
    const a = e.target.dataset.a; if (!a) return;
    const p = ALL.find(x => x.id === id);
    if (a === 'edit') openForm(p); if (a === 'dup') duplicate(p); if (a === 'del') remove([p]);
  };
  bulkBar();
}

function bulkBar() {
  const b = $('#bulk', root); if (!b) return;
  b.hidden = !SEL.size;
  if (!SEL.size) return;
  b.innerHTML = `<b>${SEL.size} selected</b><button data-b="sold">Mark sold</button><button data-b="pub">Mark published</button><button data-b="sale">Apply sale %</button>${S.isOwner ? '<button data-b="del" class="d">Delete</button>' : ''}<button data-b="clr">Clear</button>`;
  b.onclick = async e => {
    const k = e.target.dataset.b; if (!k) return;
    const ps = ALL.filter(p => SEL.has(p.id)), ids = ps.map(p => p.id), now = new Date().toISOString();
    try {
      if (k === 'clr') { SEL.clear(); return grid(); }
      if (k === 'del') return remove(ps);
      if (k === 'sold') { const { error } = await sb.from('products').update({ in_stock: false, updated_at: now }).in('id', ids); if (error) throw error; await logAct('product.updated', `Marked ${ids.length} sold`); }
      if (k === 'pub') { const { error } = await sb.from('products').update({ status: 'published', updated_at: now }).in('id', ids); if (error) throw error; await logAct('product.updated', `Published ${ids.length}`); }
      if (k === 'sale') {
        const pct = parseFloat(prompt('Sale percentage off (e.g. 20). Enter 0 to clear sale prices:'));
        if (isNaN(pct) || pct < 0 || pct >= 100) return;
        for (const p of ps) {
          if (p.price == null) continue;
          const sale = pct === 0 ? null : Math.round(Number(p.price) * (1 - pct / 100) * 100) / 100;
          const { error } = await sb.from('products').update({ sale_price: sale, updated_at: now }).eq('id', p.id); if (error) throw error;
        }
        await logAct('product.updated', `Sale ${pct}% on ${ids.length}`);
      }
      toast('Done'); SEL.clear(); await load(); draw();
    } catch (err) { fail(err, 'Bulk action failed'); }
  };
}

async function duplicate(p) {
  try {
    const { id, created_at, updated_at, deleted_at, ...rest } = p;
    const { error } = await sb.from('products').insert({ ...rest, name: 'Copy of ' + p.name, status: 'draft', in_stock: false });
    if (error) throw error;
    await logAct('product.duplicated', p.name); toast('Duplicated as draft'); await load(); grid();
  } catch (e) { fail(e, 'Duplicate failed'); }
}

async function remove(ps) {
  if (!S.isOwner) return toast('Only the owner can delete', true);
  if (!await confirmBox(ps.length === 1 ? `Delete "${ps[0].name}"? It disappears from the shop.` : `Delete ${ps.length} products?`)) return;
  try {
    for (const p of ps) {
      const { error } = await sb.from('products').update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', p.id);
      if (error) throw error;
      const files = (p.images || []).filter(isUploaded);
      if (files.length) await sb.storage.from('products').remove(files);
      await logAct('product.deleted', p.name);
    }
    toast('Deleted'); SEL.clear(); await load(); draw();
  } catch (e) { fail(e, 'Delete failed'); }
}

function openForm(p) {
  const edit = !!p; p = p || { name: '', description: '', price: null, sale_price: null, section: SECTIONS[0], brand: 'gpp', colours: '', sizes: '', qty: null, images: [], in_stock: true, is_new: false, status: 'draft', sort: 0 };
  let imgs = (p.images || []).map(n => ({ name: n, url: imgSrc(n) }));
  const removed = [];
  const m = modal(`<div class="crumb"><a href="#products" data-close>Products</a> › ${esc(edit ? p.name : 'New product')}</div>
  <h2>${edit ? 'Edit product' : 'Add product'}</h2>
  <form id="pf" class="form">
   <label>Name *<input name="name" required value="${esc(p.name)}"></label>
   <label>Description<textarea name="description">${esc(p.description || '')}</textarea></label>
   <div class="two"><label>Price (K) — blank = "Ask us"<input name="price" type="number" step="0.01" min="0" value="${p.price ?? ''}"></label>
   <label>Sale price (K)<input name="sale_price" type="number" step="0.01" min="0" value="${p.sale_price ?? ''}"></label></div>
   <div class="two"><label>Section (pick or type a path)<input name="section" list="secs" required value="${esc(p.section)}"><datalist id="secs">${SECTIONS.map(s => `<option value="${s}">`).join('')}</datalist></label>
   <label>Brand<select name="brand">${BRANDS.map(b => `<option ${p.brand === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label></div>
   <div class="two"><label>Colours (comma separated)<input name="colours" value="${esc(p.colours || '')}"></label>
   <label>Sizes (comma separated)<input name="sizes" value="${esc(p.sizes || '')}"></label></div>
   <div class="two"><label>Quantity (blank = unlimited)<input name="qty" type="number" min="0" value="${p.qty ?? ''}"></label>
   <label>Sort order<input name="sort" type="number" value="${p.sort ?? 0}"></label></div>
   <div class="row"><label class="sw"><input type="checkbox" name="in_stock" ${p.in_stock ? 'checked' : ''}> In stock</label>
   <label class="sw"><input type="checkbox" name="is_new" ${p.is_new ? 'checked' : ''}> Mark as new</label></div>
   <div class="row">${['draft', 'published', 'archived'].map(s => `<label class="sw"><input type="radio" name="status" value="${s}" ${p.status === s ? 'checked' : ''}> ${s}</label>`).join('')}</div>
   <label>Photos (compressed before upload — first photo is the cover)<input id="files" type="file" accept="image/*" multiple></label>
   <div id="imgs" class="imgs"></div>
   <button class="btn" id="sv" type="submit">Save product</button></form>`, 'full');

  const drawImgs = () => {
    $('#imgs', m.el).innerHTML = imgs.map((im, i) => `<div class="im" draggable="true" data-i="${i}"><img src="${esc(im.url)}" alt="">
      <div><button type="button" data-m="-1">◀</button><button type="button" data-m="1">▶</button><button type="button" data-m="x" class="d">✕</button></div></div>`).join('') || '<small class="muted">No photos yet.</small>';
  };
  drawImgs();
  const box = $('#imgs', m.el);
  box.onclick = e => {
    const mv = e.target.dataset.m, i = +e.target.closest('.im')?.dataset.i; if (mv === undefined || isNaN(i)) return;
    if (mv === 'x') { const [r] = imgs.splice(i, 1); if (r.name) removed.push(r.name); }
    else { const j = i + +mv; if (j < 0 || j >= imgs.length) return; [imgs[i], imgs[j]] = [imgs[j], imgs[i]]; }
    drawImgs();
  };
  let drag = null;
  box.ondragstart = e => { drag = +e.target.closest('.im')?.dataset.i; };
  box.ondragover = e => e.preventDefault();
  box.ondrop = e => { e.preventDefault(); const to = +e.target.closest('.im')?.dataset.i; if (drag == null || isNaN(to) || drag === to) return; const [x] = imgs.splice(drag, 1); imgs.splice(to, 0, x); drag = null; drawImgs(); };
  $('#files', m.el).onchange = e => {
    [...e.target.files].forEach(f => imgs.push({ file: f, url: URL.createObjectURL(f) }));
    e.target.value = ''; drawImgs();
  };

  $('#pf', m.el).onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target), g = k => fd.get(k), num = k => g(k) === '' || g(k) == null ? null : Number(g(k));
    const btn = $('#sv', m.el); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const names = [];
      for (const im of imgs) {
        if (!im.file) { names.push(im.name); continue; }
        let f = im.file;
        try { if (window.imageCompression) f = await window.imageCompression(f, { maxSizeMB: 0.4, maxWidthOrHeight: 1400, useWebWorker: true, fileType: 'image/jpeg' }); } catch (c) { console.warn('compress', c); }
        const fn = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error } = await sb.storage.from('products').upload(fn, f, { contentType: 'image/jpeg', cacheControl: '31536000' });
        if (error) throw error;
        names.push(fn);
      }
      const row = {
        name: g('name').trim(), description: g('description').trim() || null, price: num('price'), sale_price: num('sale_price'),
        section: g('section').trim(), brand: g('brand'), colours: g('colours').trim() || null, sizes: g('sizes').trim() || null,
        qty: num('qty'), sort: num('sort') ?? 0, in_stock: fd.has('in_stock'), is_new: fd.has('is_new'), status: g('status'),
        images: names, updated_at: new Date().toISOString()
      };
      const res = edit ? await sb.from('products').update(row).eq('id', p.id) : await sb.from('products').insert(row);
      if (res.error) throw res.error;
      if (S.isOwner) { const dead = removed.filter(isUploaded); if (dead.length) await sb.storage.from('products').remove(dead); }
      await logAct(edit ? 'product.updated' : 'product.created', row.name);
      toast('Saved'); m.close(); await load(); grid();
    } catch (err) { fail(err, 'Save failed'); btn.disabled = false; btn.textContent = 'Save product'; }
  };
}
