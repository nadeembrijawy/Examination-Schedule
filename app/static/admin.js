const PAGE = 20;
const TABS = [['results', 'النتائج', 'M5 20V10M12 20V4M19 20v-7'], ['subs', 'الردود', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1-4 4-6 8-6s7 2 8 6'],
  ['notes', 'الملاحظات', 'M4 5h16v11H10l-5 4v-4H4z'], ['manage', 'المواد والفترة', 'M5 4h14v16H5zM9 9h6M9 13h6']];
let tab = 'results', year = 1, spec = '', kind = 'all', term = 1, data = {}, turn = 0;
let totals = {};  // الأعداد جنب أسماء الأقسام
let query = '', onlyYear = '', onlyOdd = '', shown = PAGE, picked = new Set();

const options = (items, current) => items.map(([v, t]) => `<option value="${v}" ${String(v) === String(current) ? 'selected' : ''}>${t}</option>`).join('');
const select = (label, action, items, current) => `<label>${label}<select data-change="${action}">${options(items, current)}</select></label>`;
const YEARS = Y.map((t, i) => [i + 1, t]);
const yearFilters = () => select('السنة', 'year', YEARS, year) + (needSpec(year) ? select('الاختصاص', 'spec', [['', 'جميع الاختصاصات'], ['common', 'المواد المشتركة'], ...SP.map(s => [s, s])], spec) : '');
const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
// لمين المادة: فارغة إذا السنة بلا اختصاصات
const whose = specs => !needSpec(year) ? '' : !specs.length || specs.length === SP.length ? '، مشتركة للكل' : '، ' + specs.join(' و');
const people = n => count(n, 'طالب واحد', 'طالبين', 'طلاب', 'طالب');
const replies = n => count(n, 'رد واحد', 'ردين', 'ردود', 'رد');
const more = left => left > 0 ? `<button type="button" class="btn alt more" data-click="more">عرض المزيد (باقي ${left})</button>` : '';
const title = (name, sub, action = '') => `<div class="head"><div><h1 tabindex="-1">${name}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${action}</div>`;

const views = {
  results() {
    const r = data.results;
    const top = (label, c, cls) => `<div class="box k ${cls}"><span>${label}</span><strong>${c ? esc(c.name) : 'ما في ردود كافية بهالفلتر'}</strong>${c
      ? `<p>الصعوبة ${c.index} من 100 ${c.small_sample ? `<span class="tag">نتيجة مبدئية، ${people(c.chosen)}</span>` : ''}</p>` : ''}</div>`;
    return title('النتائج', r.total ? `${people(r.total)} ${r.total === 1 ? 'شارك' : 'شاركوا'} لهلق` : 'ما في ردود بعد', '<a class="btn" href="/api/admin/export?file=statistics">تنزيل ملف الإحصائيات</a>') +
      `<div class="filters">${yearFilters()}${select('الطلاب', 'kind', [['all', 'الكل'], ['new', 'المستجدون'], ['carried', 'الحملة']], kind)}</div>
      <div class="two">${top('أصعب مادة', r.hardest, 'h')}${top('أسهل مادة', r.easiest, '')}</div>
      <div class="box"><div class="c tt"><span>المادة</span><span>الصعوبة من 100</span><span></span><span>عدد الطلاب</span></div>
      ${r.courses.map((c, i) => `<div class="c ${!i && c.index !== null ? 'top' : ''}"><span class="nm">${esc(c.name)}<small>الفصل ${c.semester}${whose(c.specs)}</small></span><span class="tr"><i style="width:${c.index || 0}%;animation-delay:${Math.min(i * 45, 500)}ms"></i></span><b>${c.index ?? '—'}</b><small>${c.chosen ? people(c.chosen) : 'ما حدا'}</small></div>`).join('')}
      <p class="note-foot">كل ما زاد الرقم كانت المادة أصعب برأي الطلاب. "نتيجة مبدئية" يعني أقل من 10 طلاب.</p></div>`;
  },
  subs: () => title('الردود', 'إذا في رد وهمي أو برقم غلط، احذفه ليقدر صاحب الرقم يعبي من جديد.', '<a class="btn" href="/api/admin/export?file=students">تنزيل بيانات الطلاب</a>') +
    `<div class="filters"><label class="big">بحث<input type="search" placeholder="اسم الطالب أو رقمه" data-input="search" value="${esc(query)}"></label>${select('السنة', 'onlyYear', [['', 'كل السنين'], ...YEARS], onlyYear)}${select('عرض', 'onlyOdd', [['', 'كل الردود'], ['1', `المشبوهة (${data.subs.filter(s => s.flags.length).length})`]], onlyOdd)}</div><div id="rows">${rows()}</div>`,
  notes: () => title('ملاحظات الطلاب', 'عن البرنامج بشكل عام، بلا أسماء.') +
    `<div class="filters"><label>بحث<input type="search" placeholder="كلمة بالملاحظة" data-input="search" value="${esc(query)}"></label></div><div id="rows">${rows()}</div>`,
  manage() {
    const p = data.period;
    const byId = new Map();  // المادة المشتركة إلها سطر لكل اختصاص، نجمعهن بسطر واحد
    data.courses.filter(c => c.year === year && c.semester === term).forEach(c => {
      if (!byId.has(c.id)) byId.set(c.id, {...c, specs: []});
      if (c.specialization) byId.get(c.id).specs.push(c.specialization);
    });
    const list = [...byId.values()].filter(c => !needSpec(year) || !spec || (spec === 'common' ? c.specs.length !== 1 : !c.specs.length || c.specs.includes(spec)));
    return title('المواد والفترة', '') + `<div class="box"><div class="head" style="margin-bottom:12px"><div><h2 style="color:var(${p.accepting ? '--green' : '--red'})">الاستطلاع ${p.accepting ? 'مفتوح' : 'مغلق'}</h2><p class="sub">${esc([...new Set([p.title, `الفصل ${p.semester === 1 ? 'الأول' : 'الثاني'}`])].join('، '))}</p></div>
      <button type="button" class="btn ${p.is_open ? 'alt' : ''}" data-click="toggleOpen" data-v="${p.is_open ? '' : 1}">${p.is_open ? 'إغلاق الاستطلاع' : 'فتح الاستطلاع'}</button></div>
      <label class="f" style="margin:0">تاريخ الإغلاق (اختياري، وبيضل مفتوح لآخر هاليوم)<input type="date" data-change="closes" value="${p.closes_at || ''}"></label>
      <details><summary>بدء فترة جديدة</summary><div class="filters"><label class="big">اسم الفترة<input type="text" id="pt" maxlength="100"></label><label>الفصل<select id="ps">${options([[1, 'الأول'], [2, 'الثاني']], 1)}</select></label></div><button type="button" class="btn alt" data-click="newPeriod">إنشاء الفترة</button></details></div>
      <h2>المواد</h2><p class="sub" style="margin-bottom:10px">لتعديل اسم مادة اكتب فوقه. التعديل والإخفاء بيشملوا المادة بكل الاختصاصات المشتركة فيها.</p>
      <div class="filters">${yearFilters()}${select('الفصل', 'term', [[1, 'الأول'], [2, 'الثاني']], term)}</div>
      <div class="box">${list.map(c => `<div class="crow ${c.is_active ? '' : 'off'}"><input type="text" aria-label="اسم المادة" maxlength="120" value="${esc(c.name)}" data-change="rename" data-id="${c.id}">${needSpec(year) ? `<small>${whose(c.specs).slice(2)}</small>` : ''}<button type="button" class="btn alt" data-click="hide" data-id="${c.id}" data-v="${c.is_active ? '' : 1}">${c.is_active ? 'إخفاء' : 'إظهار'}</button></div>`).join('') || '<p class="empty">ما في مواد هون.</p>'}
      <details><summary>إضافة مادة</summary><div class="filters"><label class="big">اسم المادة<input type="text" id="new" maxlength="120"></label>${needSpec(year) ? `<label>لمين؟<select id="ns">${options([['', 'كل الاختصاصات'], ...SP.map(s => [s, s + ' فقط'])], spec === 'common' ? '' : spec)}</select></label>` : ''}
      <label>المنهج<select id="nc"><option value="new">جديد</option><option value="old">قديم</option></select></label></div><button type="button" class="btn" data-click="add">إضافة</button></details></div>`;
  }
};
const found = () => tab === 'notes' ? data.notes.filter(n => n.includes(query))
  : data.subs.filter(s => (s.full_name + ' ' + s.university_number).includes(query) && (!onlyYear || s.year === +onlyYear) && (!onlyOdd || s.flags.length));
function rows() {
  const list = found(), page = list.slice(0, shown);
  if (tab === 'notes') return page.map(n => `<div class="n">${esc(n)}</div>`).join('') + more(list.length - shown) ||
    `<div class="box empty">${data.notes.length ? 'ما في ملاحظة فيها هالكلمة.' : 'ما في ملاحظات بعد.'}</div>`;
  if (!list.length) return `<div class="box empty">${data.subs.length ? onlyOdd && !query && !onlyYear ? 'ما في ردود مشبوهة.' : 'ما في رد بهالبحث.' : 'ما في ردود بعد.'}</div>`;
  const every = list.every(s => picked.has(s.id));
  return `<div class="box"><div class="r tt"><label><input type="checkbox" data-change="pickAll" ${every ? 'checked' : ''}>اختيار الكل (${list.length})</label><span>الرقم</span><span>السنة</span><span></span></div>
    ${page.map(s => `<div class="r ${picked.has(s.id) ? 'sel' : ''}"><input type="checkbox" data-change="pickOne" value="${s.id}" aria-label="اختيار ${esc(s.full_name)}" ${picked.has(s.id) ? 'checked' : ''}><span class="nm">${esc(s.full_name)}${s.flags.map(f => ` <span class="tag">${esc(f)}</span>`).join('')}</span><span class="u">${esc(s.university_number)}</span><span class="y">${Y[s.year - 1]}${s.specialization ? '، ' + esc(s.specialization) : ''}</span><button type="button" data-click="remove" data-id="${s.id}" data-name="${esc(s.full_name)}" aria-label="حذف رد ${esc(s.full_name)}">حذف</button></div>`).join('')}</div>${more(list.length - shown)}
    <div id="selbar" ${picked.size ? '' : 'hidden'}><b></b><button type="button" class="btn alt" data-click="unpick">إلغاء</button><button type="button" class="btn red" data-click="removeMany">حذف الردود المختارة</button></div>`;
}
function picks() {
  const bar = $('selbar');
  if (!bar) return;
  bar.hidden = !picked.size;
  bar.querySelector('b').textContent = `اخترت ${picked.size}`;
  app.querySelectorAll('[data-change=pickOne]').forEach(b => { b.checked = picked.has(+b.value); b.parentElement.classList.toggle('sel', b.checked); });
  app.querySelector('[data-change=pickAll]').checked = found().every(s => picked.has(s.id));
}
function redraw() { $('rows').innerHTML = rows(); picks(); }

function toast(text) {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 2600);
}
function indicator() {
  const on = $('nav').querySelector('.on'), i = $('ind');
  if (!on) return;
  i.style.width = on.offsetWidth + 'px'; i.style.height = on.offsetHeight + 'px';
  i.style.transform = `translate(${on.offsetLeft}px,${on.offsetTop}px)`;
}
function nav() {
  $('nav').querySelectorAll('button').forEach(b => {
    b.classList.toggle('on', b.dataset.v === tab);
    b.toggleAttribute('aria-current', b.dataset.v === tab);
    b.querySelector('em').textContent = totals[b.dataset.v] || '';
  });
  indicator();
}
$('nav').insertAdjacentHTML('beforeend', TABS.map(([v, t, d]) =>
  `<button type="button" data-click="tab" data-v="${v}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${t}<em></em></button>`).join(''));
addEventListener('resize', indicator);
if (document.fonts) document.fonts.ready.then(indicator);

function inside(yes) {
  document.body.classList.toggle('login', !yes);
  $('nav').hidden = $('out').hidden = !yes;
}
function login(error = '') {
  turn++; data = {}; totals = {}; picked.clear(); inside(false);
  app.innerHTML = `<h1>دخول الأدمن</h1><div class="box"><label class="f">اسم المستخدم<input type="text" id="au" autocomplete="username" autocapitalize="none"></label>
    <label class="f">كلمة السر<input type="password" id="ap" autocomplete="current-password"></label><p class="err" role="alert" ${error ? '' : 'hidden'}>${esc(error)}</p>
    <button type="button" class="btn" data-click="login">دخول</button></div>`;
}
async function load() {
  if (tab === 'results') {
    data.results = await api(`/api/admin/results?year=${year}&kind=${kind}${needSpec(year) && spec ? `&specialization=${encodeURIComponent(spec)}` : ''}`);
    totals = {subs: data.results.total, notes: data.results.notes_count};
  } else if (tab === 'subs' || tab === 'notes') {
    [data.subs, data.notes] = await Promise.all([api('/api/admin/submissions'), api('/api/admin/notes')]);
    totals = {subs: data.subs.length, notes: data.notes.length};
  } else [data.courses, data.period] = await Promise.all([api('/api/admin/courses'), api('/api/survey/current')]);
}
// side: جهة الدخول عند الانتقال بين الأقسام؛ 0 يعني تحديث القسم نفسه بلا حركة
async function refresh(side = 0) {
  const mine = ++turn;
  if (side) anim(app, [{opacity: 1}, {opacity: 0}], 130, {fill: 'forwards'});
  let error = '';
  try { await load(); } catch (e) {
    if (e.status === 401) { if (mine === turn) { still(); login(); } return; }
    error = e.message;
  }
  if (mine !== turn) return;  // وصل طلب أحدث
  const ready = {results: data.results, subs: data.subs, notes: data.notes, manage: data.courses && data.period}[tab];
  inside(true); nav();
  app.innerHTML = (error ? `<p class="err" role="alert">${esc(error)}</p>` : '') + (ready ? views[tab]() : '<button type="button" class="btn" data-click="again">جرّب مرة تانية</button>');
  picks(); still();
  if (side) {
    scrollTo(0, 0);
    const h = app.querySelector('h1');
    if (h) h.focus({preventScroll: true});
    anim(app, [{opacity: 0, transform: `translateX(${side * 34}px)`}, {opacity: 1, transform: 'none'}], 340);
  }
}
const still = () => { if (app.getAnimations) app.getAnimations().forEach(a => a.cancel()); };

async function act(work, done) {
  try { await work(); } catch (e) { if (e.status === 401) return login(); toast(e.message); return refresh(); }
  toast(done); refresh();
}

// إذا انقطع جواب السيرفر بعد ما تم الحذف، منتأكد من القائمة نفسها قبل ما نقول صار خطأ
async function erase(ids, done) {
  act(async () => {
    try {
      for (let i = 0; i < ids.length; i += 5000) await api('/api/admin/submissions/delete', 'POST', {ids: ids.slice(i, i + 5000)});
    } catch (e) {
      if (e.status === 401) throw e;
      const left = await api('/api/admin/submissions').catch(() => { throw e; });
      if (left.some(s => ids.includes(s.id))) throw e;
    }
  }, done);
}

bind({
  login: async () => {
    const name = $('au').value.trim();
    try { await api('/api/admin/login', 'POST', {username: name, password: $('ap').value}); }
    catch (e) { login(e.message); $('au').value = name; return $('ap').focus(); }
    tab = 'results'; refresh(-1);
  },
  logout: async () => { try { await api('/api/admin/logout', 'POST'); } catch (e) { return toast(e.message); } login(); },
  tab: el => {
    if (el.dataset.v === tab) return;
    const at = v => TABS.findIndex(t => t[0] === v), side = at(el.dataset.v) > at(tab) ? -1 : 1;
    tab = el.dataset.v; query = ''; onlyYear = ''; onlyOdd = ''; shown = PAGE; picked.clear(); nav();
    refresh(side);
  },
  again: () => refresh(),
  year: el => { year = +el.value; refresh(); },
  spec: el => { spec = el.value; refresh(); },
  kind: el => { kind = el.value; refresh(); },
  term: el => { term = +el.value; refresh(); },
  search: el => { query = el.value.trim(); shown = PAGE; picked.clear(); redraw(); },
  onlyOdd: el => { onlyOdd = el.value; shown = PAGE; picked.clear(); redraw(); },
  onlyYear: el => { onlyYear = el.value; shown = PAGE; picked.clear(); redraw(); },
  more: () => { shown += PAGE; redraw(); },
  pickOne: el => { el.checked ? picked.add(+el.value) : picked.delete(+el.value); picks(); },
  pickAll: el => { picked = new Set(el.checked ? found().map(s => s.id) : []); picks(); },
  unpick: () => { picked.clear(); picks(); },
  remove: async el => {
    if (await ask('حذف الرد؟', `رد ${el.dataset.name} رح ينحذف نهائياً، وما فيك ترجعه.`, 'حذف', 'إلغاء', true)) {
      picked.delete(+el.dataset.id);
      erase([+el.dataset.id], 'انحذف الرد');
    }
  },
  removeMany: async () => {
    const ids = [...picked];
    if (!ids.length || !await ask(`حذف ${replies(ids.length)}؟`, 'رح ينحذفوا نهائياً، وما فيك ترجعهن.', 'حذف', 'إلغاء', true)) return;
    picked.clear();
    erase(ids, `انحذف ${replies(ids.length)}`);
  },
  toggleOpen: async el => {
    const open = !!el.dataset.v;
    if (open || await ask('إغلاق الاستطلاع؟', 'ما حدا رح يقدر يرسل رد لحتى تفتحه من جديد.', 'إغلاق', 'إلغاء', true)) act(() => api('/api/admin/periods', 'PATCH', {is_open: open}), open ? 'انفتح الاستطلاع' : 'انغلق الاستطلاع');
  },
  closes: el => act(() => api('/api/admin/periods', 'PATCH', {closes_at: el.value || null}), 'انحفظ التاريخ'),
  newPeriod: async () => {
    const name = $('pt').value.trim(), semester = +$('ps').value;
    if (!name) { toast('اكتب اسم الفترة'); return $('pt').focus(); }
    if (await ask('بدء فترة جديدة؟', 'النتائج والملفات رح تبلش من الصفر، والفترة الجديدة بتبلش مغلقة.', 'إنشاء')) act(() => api('/api/admin/periods', 'POST', {title: name, semester}), 'انعملت الفترة');
  },
  rename: el => act(() => api('/api/admin/courses/' + el.dataset.id, 'PATCH', {name: el.value}), 'انحفظ الاسم'),
  hide: el => act(() => api('/api/admin/courses/' + el.dataset.id, 'PATCH', {is_active: !!el.dataset.v}), el.dataset.v ? 'ظهرت المادة' : 'انخفت المادة'),
  add: () => {
    if (!$('new').value.trim()) { toast('اكتب اسم المادة'); return $('new').focus(); }
    const body = {name: $('new').value, year, semester: term, curriculum: $('nc').value, specialization: $('ns') ? $('ns').value || null : null};
    act(() => api('/api/admin/courses', 'POST', body), 'انضافت المادة');
  }
});
app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('#au, #ap')) app.querySelector('[data-click=login]').click(); });
refresh();
