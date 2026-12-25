let tab = 'results', year = 4, spec = 'برمجيات', kind = 'all', term = 1, error = '', data = {};
app.className = 'wide';
const spec$ = () => needSpec(year) ? `&specialization=${encodeURIComponent(spec)}` : '';
const tabs = (items, current, action) => '<div class="tabs">' + items.map(([v, t]) =>
  `<button class="${String(v) === String(current) ? 'on' : ''}" data-click="${action}" data-v="${v}">${t}</button>`).join('') + '</div>';
const yearTabs = () => tabs(Y.map((t, i) => [i + 1, t]), year, 'year') + (needSpec(year) ? tabs(SP.map(s => [s, s]), spec, 'spec') : '');
const tag = r => r.small_sample ? '<span class="tag">عينة صغيرة</span>' : '';
const card = (title, r, color) => `<div class="card">${title}<strong style="color:var(${color})">${r ? esc(r.name) : '—'}</strong>${r ? 'المؤشر ' + r.index : 'العينة صغيرة'}</div>`;

function results() {
  const {res, subs} = data;
  return `<p class="hint">مجموع الردود: <b>${res.total}</b>. حسب السنة: ${Y.map((t, i) => `${t} ${res.by_year[i + 1]}`).join('، ')}.</p>
  ${yearTabs()}${tabs([['all', 'الكل'], ['new', 'المستجدون'], ['carried', 'الحملة']], kind, 'kind')}
  <div class="kpi">${card('أصعب مادة', res.hardest, '--red')}${card('أسهل مادة', res.easiest, '--green')}</div>
  <div class="card" style="margin-top:14px"><h3>مؤشر الصعوبة (0–100)</h3>${res.courses.map((r, i) => `<div class="bar"><span>${esc(r.name)}</span><span><div data-w="${r.index || 0}" data-top="${i ? '' : 1}"></div></span><b>${r.index ?? '—'}</b></div>`).join('')}</div>
  <div class="card scroll"><table><tr><th>المادة</th><th>الفصل</th><th>الصعوبة من 100</th><th>كم طالب عم يقدمها</th></tr>${res.courses.map(r => `<tr><td>${esc(r.name)} ${tag(r)}</td><td>${r.semester}</td><td>${r.index ?? '—'}</td><td>${r.chosen}</td></tr>`).join('')}</table>
  <p class="hint">كل ما زاد الرقم من 100 كانت المادة أصعب برأي الطلاب. «عينة صغيرة» يعني أقل من 10 طلاب.</p></div>
  <div class="card"><h3>ملاحظات الطلاب على البرنامج بشكل عام</h3>${res.notes.map(n => `<p class="note">«${esc(n)}»</p>`).join('') || '<p class="hint">ما في ملاحظات بعد.</p>'}</div>
  <div class="actions"><a class="btn" href="/api/admin/export?file=statistics">تنزيل ملف الإحصائيات الكامل</a><a class="btn alt" href="/api/admin/export?file=students">تنزيل ملف بيانات الطلاب</a></div>
  <div class="card scroll"><h3>الردود المرسلة</h3><p class="hint">احذف الرد الوهمي أو المرسل برقم طالب آخر، ليعبي صاحب الرقم من جديد.</p>
  <input type="text" id="q" placeholder="ابحث بالاسم أو الرقم" aria-label="بحث" data-input="search"><div class="actions" style="margin-top:8px"><button class="btn small alt" data-click="selectAll">تحديد الظاهر</button><button class="btn small" data-click="removeMany">حذف المحدد</button></div>
  <table id="subs"><tr><th></th><th>الاسم</th><th>الرقم</th><th>السنة</th><th></th></tr>${subs.map(s => `<tr><td><input type="checkbox" class="sel" value="${s.id}" aria-label="تحديد"></td><td>${esc(s.full_name)}</td><td>${esc(s.university_number)}</td><td>${Y[s.year - 1]}${s.specialization ? ' · ' + s.specialization : ''}</td><td><button class="btn small alt" data-click="remove" data-id="${s.id}" data-name="${esc(s.full_name)}">حذف</button></td></tr>`).join('')}</table></div>`;
}

function manage() {
  const p = data.period;
  const shown = data.courses.filter(c => c.year === year && c.semester === term && (!needSpec(year) || !c.specialization || c.specialization === spec));
  return `<h2>فترة الاستطلاع</h2><div class="card"><p>الفترة: <b>${esc(p.title)}</b> · الفصل <b>${p.semester === 1 ? 'الأول' : 'الثاني'}</b></p>
  <p>الحالة: <b style="color:var(${p.accepting ? '--green' : '--red'})">${p.accepting ? 'مفتوح' : 'مغلق'}</b></p>
  <label class="f" for="cl">تاريخ الإغلاق (اختياري)</label><input type="date" id="cl" data-change="closes" value="${p.closes_at || ''}"><br><br>
  <button class="btn" data-click="toggleOpen" data-v="${p.is_open ? '' : 1}">${p.is_open ? 'إغلاق الاستطلاع' : 'فتح الاستطلاع'}</button>
  <details><summary>بدء فترة جديدة</summary><label class="f" for="pt">اسم الفترة</label><input type="text" id="pt" maxlength="100"><label class="f" for="ps">الفصل</label><select id="ps"><option value="1">الأول</option><option value="2">الثاني</option></select><br><br><button class="btn alt" data-click="newPeriod">إنشاء الفترة</button></details></div>
  <h2>المواد</h2>${yearTabs()}${tabs([[1, 'الفصل الأول'], [2, 'الفصل الثاني']], term, 'term')}
  <div class="card">${shown.map(c => `<div class="crow ${c.is_active ? '' : 'off'}"><input type="text" aria-label="اسم المادة" maxlength="120" value="${esc(c.name)}" data-change="rename" data-id="${c.id}"><button class="btn small alt" data-click="hide" data-id="${c.id}" data-v="${c.is_active ? '' : 1}">${c.is_active ? 'إخفاء' : 'إظهار'}</button></div>`).join('')}
  <label class="f" for="new">مادة جديدة</label><input type="text" id="new" maxlength="120">
  ${needSpec(year) ? `<label class="f" for="ns">لمين؟</label><select id="ns"><option value="${spec}">${spec} فقط</option><option value="">كل الاختصاصات</option></select>` : ''}
  <label class="f" for="nc">المنهج</label><select id="nc"><option value="new">جديد</option><option value="old">قديم</option></select><br><br>
  <button class="btn small" data-click="add">إضافة</button><p class="hint">لتعديل اسم مادة اكتب فوقه. التعديل والإخفاء يشملان المادة بكل الاختصاصات المشتركة فيها.</p></div>`;
}

function login() {
  $('head').hidden = false;
  app.innerHTML = `<h2>دخول الأدمن</h2><div class="card"><label class="f" for="au">اسم المستخدم</label><input type="text" id="au" autocomplete="username">
  <label class="f" for="ap">كلمة السر</label><input type="password" id="ap" autocomplete="current-password"><div class="err" role="alert">${esc(error)}</div></div>
  <button class="btn" data-click="login">دخول</button>`;
}

async function refresh() {
  try {
    if (tab === 'results') {
      [data.res, data.subs] = await Promise.all([api(`/api/admin/results?year=${year}&kind=${kind}${spec$()}`), api('/api/admin/submissions')]);
    } else {
      [data.courses, data.period] = await Promise.all([api('/api/admin/courses'), api('/api/survey/current')]);
    }
  } catch (e) {
    if (e.status === 401) return login();
    error = e.message;
  }
  app.innerHTML = tabs([['results', 'النتائج'], ['manage', 'المواد والفترة'], ['out', 'خروج']], tab, 'tab') +
    `<div class="err" role="alert">${esc(error)}</div>` + (tab === 'results' ? (data.res ? results() : '') : (data.courses ? manage() : ''));
  app.querySelectorAll('[data-w]').forEach(el => {
    el.style.width = el.dataset.w + '%';
    if (el.dataset.top) el.style.background = 'var(--red)';
  });
}

async function act(work) {
  error = '';
  try { await work(); } catch (e) { if (e.status === 401) return login(); error = e.message; }
  refresh();
}

bind({
  login: async () => {
    try {
      await api('/api/admin/login', 'POST', {username: $('au').value.trim(), password: $('ap').value});
      error = ''; refresh();
    } catch (e) { error = e.message; login(); }
  },
  tab: async el => {
    if (el.dataset.v === 'out') { await api('/api/admin/logout', 'POST'); data = {}; error = ''; return login(); }
    tab = el.dataset.v; error = ''; refresh();
  },
  year: el => { year = +el.dataset.v; refresh(); },
  spec: el => { spec = el.dataset.v; refresh(); },
  kind: el => { kind = el.dataset.v; refresh(); },
  term: el => { term = +el.dataset.v; refresh(); },
  remove: el => { if (confirm(`حذف رد "${el.dataset.name}" نهائياً؟`)) act(() => api('/api/admin/submissions/' + el.dataset.id, 'DELETE')); },
  search: el => {
    const q = el.value.trim();
    app.querySelectorAll('#subs tr').forEach((tr, i) => { if (i) tr.hidden = !tr.textContent.includes(q); });
  },
  selectAll: () => app.querySelectorAll('#subs tr:not([hidden]) .sel').forEach(b => { b.checked = true; }),
  removeMany: () => {
    const ids = [...app.querySelectorAll('.sel:checked')].map(b => +b.value);
    if (ids.length && confirm(`حذف ${ids.length} رد نهائياً؟`)) act(() => api('/api/admin/submissions/delete', 'POST', {ids}));
  },
  toggleOpen: el => act(() => api('/api/admin/periods', 'PATCH', {is_open: !!el.dataset.v})),
  closes: el => act(() => api('/api/admin/periods', 'PATCH', {closes_at: el.value || null})),
  newPeriod: () => {
    const title = $('pt').value.trim(), semester = +$('ps').value;
    if (!title) return act(async () => { throw new Error('اكتب اسم الفترة'); });
    if (confirm('بدء فترة جديدة؟ نتائج اللوحة والتصدير رح تبدأ من الصفر.')) act(() => api('/api/admin/periods', 'POST', {title, semester}));
  },
  rename: el => act(() => api('/api/admin/courses/' + el.dataset.id, 'PATCH', {name: el.value})),
  hide: el => act(() => api('/api/admin/courses/' + el.dataset.id, 'PATCH', {is_active: !!el.dataset.v})),
  add: () => {
    const body = {name: $('new').value, year, semester: term, curriculum: $('nc').value, specialization: $('ns') ? $('ns').value || null : null};
    act(() => api('/api/admin/courses', 'POST', body));
  }
});
app.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.id === 'ap' || e.target.id === 'au')) app.querySelector('[data-click=login]').click(); });
refresh();
