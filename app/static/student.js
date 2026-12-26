const KEY = 'exam-survey-draft';
const fresh = () => ({name: '', num: '', year: '', spec: '', sel: [], pre: '', carry: '', ranked: '', notes: '', view: 'home', key: '', token: '', at: 0});
let S = fresh(), survey = null, list = {own: [], carried: []}, busy = false, opened = new Set();
const ORDER = ['home', 'info', 'pick', 'carry', 'rank', 'done'];
const STEP = {info: 'البيانات', pick: 'المواد', carry: 'الحملة', rank: 'الترتيب'};
// خطوة الحملة تظهر فقط لمن سنته فيها مواد حملة
const hasCarry = () => S.pre === S.year + '|' + S.spec && list.own.length ? list.carried.length > 0 : !(+S.year === 1 && survey.semester === 1);
const steps = () => Object.keys(STEP).filter(v => v !== 'carry' || hasCarry());
const carriedPicked = () => list.carried.filter(c => S.sel.includes(c.id)).length;

// المسودة تبقى بالمتصفح حتى لا تضيع إذا انقطع النت
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const restore = () => { try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {} };
const clear = () => { try { localStorage.removeItem(KEY); } catch {} };

const all = q => [...document.querySelectorAll(q)];
const byId = id => [...list.own, ...list.carried].find(c => c.id === id);
const comboOf = ids => [...ids].sort((a, b) => a - b).join();
const mawad = n => n === 1 ? 'مادة واحدة' : n === 2 ? 'مادتان' : n <= 10 ? `${n} مواد` : `${n} مادة`;
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const msg = '<div class="msg" role="alert"><span></span></div>';
const box = c => `<label class="pick"><input type="checkbox" value="${c.id}" data-change="toggle" ${S.sel.includes(c.id) ? 'checked' : ''}>${icon('M5 12.5l5 5 9-10')}<span>${esc(c.name)}</span></label>`;
const chips = (items, current, action) => `<div class="chips">${items.map(([v, t]) =>
  `<button type="button" data-click="${action}" data-v="${v}" aria-pressed="${String(v) === String(current)}" class="${String(v) === String(current) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const fold = (key, title, items, inner) => {
  const n = items.filter(c => S.sel.includes(c.id)).length, open = opened.has(key);
  return `<div class="acc"><button type="button" aria-expanded="${open}" data-click="fold" data-key="${key}">${title}<em data-ids="${items.map(c => c.id)}" ${n ? '' : 'hidden'}>${n}</em><span class="ch"></span></button>
    <div class="open ${open ? 'yes' : ''}"><div><div class="in">${inner}</div></div></div></div>`;
};

const views = {
  home: () => `<div class="hero"><div class="em"></div><img class="wd" src="/static/img/wordmark.png" width="720" height="130" alt="كلية الهندسة المعلوماتية، الهيئة الطلابية، اتحاد طلبة حمص">
    ${survey.accepting
      ? `<h1>ما المواد الأصعب برأيك؟</h1><p class="sub">رتّب موادك من الأصعب إلى الأسهل، للمساهمة في إعداد برنامج الامتحان النظري.</p>
        <button class="btn" data-click="start">ابدأ الاستطلاع</button>${survey.closes_at ? `<p class="hint" style="margin-top:12px">مفتوح حتى <bdi>${esc(survey.closes_at)}</bdi></p>` : ''}`
      : '<h1>الاستطلاع مغلق</h1><p class="sub">لا يتم استقبال الردود حالياً.</p>'}</div>`,
  info: () => `<h2 tabindex="-1">بيانات الطالب</h2><p class="sub">يُستخدم الرقم الجامعي لضمان مشاركة واحدة لكل طالب.</p>
    <div class="fld" id="fn"><label class="f" for="n">الاسم الثلاثي</label><input type="text" id="n" autocomplete="name" maxlength="120" data-input="field" value="${esc(S.name)}">${msg}</div>
    <div class="fld" id="fu"><label class="f" for="u">الرقم الجامعي</label><input type="text" id="u" inputmode="numeric" autocomplete="off" maxlength="20" data-input="field" value="${esc(S.num)}">${msg}</div>
    <div class="hp" aria-hidden="true"><label>اترك هذه الخانة فارغة<input type="text" id="extra" tabindex="-1" autocomplete="off"></label></div>
    <div class="fld" id="fy" role="group" aria-label="السنة"><span class="lb">السنة</span>${chips(Y.map((t, i) => [i + 1, t]), S.year, 'year')}${msg}</div>
    <div class="open ${needSpec(S.year) ? 'yes' : ''}" id="os"><div><div class="fld" id="fs" role="group" aria-label="الاختصاص"><span class="lb">الاختصاص</span>${chips(SP.map(t => [t, t]), S.spec, 'spec')}${msg}</div></div></div>`,
  pick: () => `<h2 tabindex="-1">المواد التي ستتقدم لها</h2><p class="sub">مواد السنة ${Y[S.year - 1]} محددة مسبقاً. ألغِ تحديد المواد التي لن تتقدم لها.</p>${list.own.map(box).join('')}`,
  carry: () => {
    const years = Y.map((t, i) => [i + 1, t, list.carried.filter(c => c.year === i + 1)]).filter(y => y[2].length).reverse();
    const choice = (v, t) => `<button type="button" data-click="answer" data-v="${v}" aria-pressed="${S.carry === v}" class="${S.carry === v ? 'on' : ''}">${t}</button>`;
    return `<h2 tabindex="-1" class="mid">هل لديك مواد حملة؟</h2><p class="sub mid">مواد من سنوات سابقة ستتقدم لها في هذا الامتحان.</p>
    <div class="chips yn" role="group" aria-label="هل لديك مواد حملة؟">${choice('yes', 'نعم')}${choice('no', 'لا')}</div>
    <div class="open ${S.carry === 'yes' ? 'yes' : ''}" id="oc"><div><p class="hint">اختر السنة ثم الفصل لعرض المواد.</p>${years.map(([y, t, inYear]) =>
      fold(`${y}`, `السنة ${t}`, inYear, [1, 2].map(k => {
        const inTerm = inYear.filter(c => c.semester === k);
        return inTerm.length ? fold(`${y}-${k}`, `الفصل ${k === 1 ? 'الأول' : 'الثاني'}`, inTerm, inTerm.map(box).join('')) : '';
      }).join(''))).join('')}</div></div>`;
  },
  rank: () => {
    const many = S.sel.length > 1;
    return `<h2 tabindex="-1">${many ? 'رتّب المواد من الأصعب إلى الأسهل' : 'المادة المختارة'}</h2><p class="sub">${many ? 'اسحب المادة من النقاط، أو استخدم الأسهم.' : 'اخترت مادة واحدة، ولا حاجة للترتيب.'}</p>
    ${many ? '<div class="edge h">الأصعب</div>' : ''}<div id="list">${S.sel.map(id => {
      const name = esc(byId(id).name);
      return `<div class="rank" data-id="${id}">${many ? `<i class="grip" aria-hidden="true">${'<i></i>'.repeat(6)}</i>` : ''}<b></b><span>${name}</span>${many
        ? `<button type="button" data-click="move" data-v="-1" aria-label="ارفع ${name}">${icon('M5 15l7-7 7 7')}</button><button type="button" data-click="move" data-v="1" aria-label="أنزل ${name}">${icon('M5 9l7 7 7-7')}</button>` : ''}</div>`;
    }).join('')}</div>${many ? '<div class="edge">الأسهل</div>' : ''}
    <label class="f" for="nt">ملاحظات على البرنامج بشكل عام (اختياري)</label><textarea id="nt" maxlength="500" data-input="note">${esc(S.notes)}</textarea>`;
  },
  done: () => `<svg class="ok" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="40"/><path d="M25 43l12 12 23-25"/></svg><h1 tabindex="-1">تم استلام ترتيبك، شكراً لمشاركتك</h1>
    <div class="card"><h2>ملخص ترتيبك</h2><ol>${S.sel.map((id, i) => `<li style="animation-delay:${Math.min(350 + i * 55, 1000)}ms"><b>${i + 1}</b><span>${esc(byId(id).name)}</span></li>`).join('')}</ol></div>`
};
// الأزرار الثابتة تحت: [رجوع إلى، نص الزر الأساسي، عمله]
const foot = {
  info: () => ['home', busy ? '<span class="spin"></span>جارٍ التحقق' : 'التالي', 'toPick'],
  pick: () => {
    const own = S.sel.length - carriedPicked();
    return ['info', own ? `التالي، ${mawad(own)}` : hasCarry() ? 'التالي' : 'اختر مادة واحدة على الأقل', hasCarry() ? 'toCarry' : 'toRank', !own && !hasCarry()];
  },
  carry: () => {
    const wait = !S.carry ? 'اختر نعم أو لا' : S.carry === 'yes' && !carriedPicked() ? 'اختر مادة حملة واحدة على الأقل' : !S.sel.length ? 'لم تختر أي مادة' : '';
    return ['pick', wait || `التالي، ${mawad(S.sel.length)}`, 'toRank', !!wait];
  },
  rank: () => [hasCarry() ? 'carry' : 'pick', busy ? '<span class="spin"></span>جارٍ الإرسال' : 'إرسال', 'send']
};

function fail(text = '') { $('err').textContent = text; $('err').hidden = !text; }
function mark(id, text) {
  $(id).classList.toggle('bad', !!text);
  if (text) $(id).querySelector('.msg span').textContent = text;
  return !!text;
}
function footer() {
  const f = foot[S.view];
  $('act').hidden = !f;
  if (!f) return;
  const [back, label, action, stop] = f();
  $('act').innerHTML = `<button type="button" class="btn alt" data-click="back" data-v="${back}" ${busy ? 'disabled' : ''}>رجوع</button>
    <button type="button" class="btn" data-click="${action}" ${busy || stop ? 'disabled' : ''}>${label}</button>`;
}
function numbers() {
  all('.rank').forEach((r, i, a) => {
    r.querySelector('b').textContent = i + 1;
    const [up, down] = r.querySelectorAll('button');
    if (up) { up.disabled = !i; down.disabled = i === a.length - 1; }
  });
}
function render() {
  app.innerHTML = views[S.view]();
  app.className = S.view === 'pick' || S.view === 'rank' ? 'tall' : '';
  $('mark').hidden = S.view === 'home';
  progress(); fail(); footer(); numbers();
}
function progress() {
  const names = steps(), at = names.indexOf(S.view), bar = $('steps');
  bar.hidden = at < 0;
  if (at < 0) return;
  if (bar.children.length !== names.length + 1) {
    bar.querySelectorAll('span').forEach(x => x.remove());
    bar.insertAdjacentHTML('beforeend', names.map((v, i) => `<span><b>${i + 1}</b>${STEP[v]}</span>`).join(''));
    bar.style.setProperty('--n', names.length);
  }
  bar.style.setProperty('--p', at / (names.length - 1));
  bar.querySelectorAll('span').forEach((x, i) => { x.className = (i <= at ? 'on' : '') + (i === at ? ' now' : ''); });
}

let moving = false;
async function go(view) {
  if (moving || view === S.view) return;
  moving = true;
  const side = ORDER.indexOf(view) > ORDER.indexOf(S.view) ? 1 : -1, fromHome = S.view === 'home';
  const swap = () => { S.view = view; if (view !== 'done') save(); render(); scrollTo(0, 0); };
  try {
    if (fromHome) await fly(swap);
    else {
      await anim(app, [{opacity: 1}, {opacity: 0, transform: `translateX(${22 * side}px)`}], 150, {easing: 'ease-in', fill: 'forwards'});
      swap();
      if (app.getAnimations) app.getAnimations().forEach(a => a.cancel());
      if (view !== 'done') await anim(app, [{opacity: 0, transform: `translateX(${-30 * side}px)`}, {opacity: 1, transform: 'none'}], 340);
    }
  } finally { moving = false; }
  const title = app.querySelector('[tabindex="-1"]');
  if (title) title.focus({preventScroll: true});
}
// شعار البداية نفسه يصغر ويطير إلى مكانه بالهيدر
async function fly(swap) {
  if (calm || !app.animate) return swap();
  const from = app.querySelector('.em').getBoundingClientRect(), textFrom = $('bt').getBoundingClientRect();
  await Promise.all([...app.querySelectorAll('.hero > *:not(.em)')].map(el =>
    anim(el, [{opacity: 1}, {opacity: 0, transform: 'translateY(-14px)'}], 210, {fill: 'forwards'})));
  swap();
  const to = $('mark').getBoundingClientRect(), textTo = $('bt').getBoundingClientRect(), bird = document.createElement('div');
  bird.id = 'fly';
  bird.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px`;
  document.body.append(bird);
  $('mark').style.visibility = 'hidden';
  const k = from.width / (to.width * .83);
  const dx = from.left + from.width / 2 - to.width * k / 2 - to.left, dy = from.top + from.height / 2 - to.height * k / 2 - to.top;
  anim($('bt'), [{transform: `translateX(${textFrom.left - textTo.left}px)`}, {transform: 'none'}], 560);
  [$('steps'), app, $('act')].forEach((el, i) =>
    anim(el, [{opacity: 0, transform: 'translateY(22px)'}, {opacity: 1, transform: 'none'}], 420, {delay: 330 + i * 60, fill: 'backwards'}));
  await anim(bird, [{transform: `translate(${dx}px,${dy}px) scale(${k})`}, {transform: 'none'}], 620, {easing: 'cubic-bezier(.45,.05,.2,1)'});
  $('mark').style.visibility = '';
  bird.remove();
}

let extra = '';
// يفحص الرقم ويأخذ رمز الإرسال
async function register() {
  S.token = (await api('/api/submissions/check', 'POST', {university_number: S.num, client_key: S.key})).token;
  S.at = Date.now(); save();
}
// السيرفر يرفض ما يصل قبل 3 ثوانٍ من الرمز، فننتظر الباقي بدل إزعاج الطالب
const settle = () => new Promise(done => setTimeout(done, Math.min(3500, Math.max(0, S.at + 3500 - Date.now()))));
async function loadCourses() {
  list = await api(`/api/courses?year=${S.year}` + (needSpec(S.year) ? `&specialization=${encodeURIComponent(S.spec)}` : ''));
  S.sel = S.sel.filter(byId);
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
}
// يغيّر الترتيب ويحرّك باقي المواد إلى أماكنها الجديدة
function reorder(change, held) {
  const before = all('.rank').map(r => [r, r.getBoundingClientRect().top]);
  change();
  before.forEach(([r, top]) => {
    const d = top - r.getBoundingClientRect().top;
    if (d && r !== held) anim(r, [{transform: `translateY(${d}px)`}, {transform: 'none'}], 260);
  });
  numbers();
  S.sel = all('.rank').map(r => +r.dataset.id);
  save();
}
function choose(el) {
  el.parentElement.querySelectorAll('button').forEach(b => {
    b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el);
  });
}

// بعد اختيار السنة: تنزل الصفحة مع فتح الاختصاص ليصير فوق الأزرار الثابتة، وتلمع خياراته مرة
function showSpec() {
  const until = performance.now() + 600;
  const step = now => {
    if (S.view !== 'info' || !needSpec(S.year)) return;
    const hidden = $('fs').getBoundingClientRect().bottom + 14 - $('bot').getBoundingClientRect().top;
    if (hidden > 0) scrollBy(0, calm || now >= until ? hidden : Math.ceil(hidden * .18));
    if (now < until) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  all('#fs .chips button').forEach(b => anim(b, [{boxShadow: '0 0 0 0 rgba(232,91,13,0)'}, {boxShadow: '0 0 0 4px rgba(232,91,13,.45)'}, {boxShadow: '0 0 0 0 rgba(232,91,13,0)'}], 900, {delay: 350}));
}

bind({
  back: el => go(el.dataset.v),
  start: () => { if (moving) return; const view = S.view; S = fresh(); S.view = view; S.key = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'); go('info'); },
  field: el => { S[{n: 'name', u: 'num'}[el.id]] = el.value; mark('f' + el.id, ''); save(); },
  year: el => {
    S.year = el.dataset.v; S.spec = ''; S.sel = []; S.pre = ''; S.carry = ''; save(); progress();
    choose(el); all('#fs button').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', false); });
    $('os').classList.toggle('yes', needSpec(S.year)); mark('fy', ''); mark('fs', '');
    if (needSpec(S.year)) showSpec();
  },
  spec: el => { S.spec = el.dataset.v; choose(el); mark('fs', ''); save(); },
  toPick: async () => {
    if (busy || moving) return;
    S.num = S.num.trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776);
    const wrong = [
      mark('fn', S.name.trim().split(/\s+/).length < 3 ? 'يرجى إدخال الاسم الثلاثي' : ''),
      mark('fu', !S.num ? 'يرجى إدخال الرقم الجامعي' : /^\d+$/.test(S.num) ? '' : 'يجب أن يتكون الرقم الجامعي من أرقام فقط'),
      mark('fy', S.year ? '' : 'يرجى اختيار السنة الدراسية'),
      mark('fs', needSpec(S.year) && !S.spec ? 'يرجى اختيار الاختصاص' : '')
    ];
    fail();
    if (wrong.some(Boolean)) return app.querySelector('.bad input, .bad button').focus();
    busy = true; footer();
    try {
      await register();
      extra = $('extra') ? $('extra').value : extra;
      await loadCourses();
    } catch (e) {
      busy = false; footer();
      if (e.status !== 409) return fail(e.message);
      mark('fu', e.message); return $('u').focus();
    }
    busy = false; footer();
    const combo = S.year + '|' + S.spec;
    if (S.pre !== combo) { S.sel = list.own.map(c => c.id); S.pre = combo; S.carry = ''; opened.clear(); }
    go('pick');
  },
  toggle: el => {
    const id = +el.value;
    S.sel = el.checked ? [...S.sel, id] : S.sel.filter(x => x !== id);
    all('[data-ids]').forEach(b => {
      const n = b.dataset.ids.split(',').filter(x => S.sel.includes(+x)).length;
      b.textContent = n; b.hidden = !n;
    });
    footer(); save();
  },
  fold: el => {
    const open = !opened.has(el.dataset.key);
    open ? opened.add(el.dataset.key) : opened.delete(el.dataset.key);
    el.setAttribute('aria-expanded', open);
    el.nextElementSibling.classList.toggle('yes', open);
  },
  toCarry: () => go('carry'),
  answer: el => {
    S.carry = el.dataset.v; choose(el);
    if (S.carry === 'no') {  // تراجع عن الحملة: نزيل ما اختاره منها
      const carried = new Set(list.carried.map(c => c.id));
      S.sel = S.sel.filter(id => !carried.has(id));
      all('#oc input').forEach(b => { b.checked = false; });
      all('#oc [data-ids]').forEach(b => { b.hidden = true; });
    }
    $('oc').classList.toggle('yes', S.carry === 'yes');
    footer(); save();
  },
  toRank: () => {
    if (moving || !S.sel.length) return;
    const combo = comboOf(S.sel);
    if (combo !== S.ranked) { shuffle(S.sel); S.ranked = combo; }
    go('rank');
  },
  move: el => {
    const row = el.closest('.rank'), up = el.dataset.v < 0, other = up ? row.previousElementSibling : row.nextElementSibling;
    if (!other) return;
    reorder(() => up ? other.before(row) : other.after(row));
    if (el.disabled) row.querySelector('button:not(:disabled)').focus(); else el.focus();
  },
  note: el => { S.notes = el.value; save(); },
  send: async () => {
    if (busy || moving || $('ask').open) return;
    fail();
    if (!await ask('تأكيد الإرسال', `سيُرسل الترتيب باسم ${S.name.trim()}، والرقم الجامعي ${S.num}. لا يمكن التعديل بعد الإرسال.`, 'تأكيد', 'رجوع')) return;
    busy = true; footer();
    try {
const post = () => api('/api/submissions', 'POST', {
        full_name: S.name, university_number: S.num, year: +S.year,
        specialization: needSpec(S.year) ? S.spec : null, course_ids: S.sel, notes: S.notes, client_key: S.key,
        token: S.token, extra
      });
      if (!S.token) await register();
      await settle();
      try { await post(); } catch (e) {
        if (e.status !== 428) throw e;  // انتهى الرمز: نجدده مرة واحدة
        await register(); await settle(); await post();
      }
      busy = false; clear(); go('done');
    } catch (e) {
      busy = false; footer();
      if (e.status === 409) { await go('info'); mark('fu', e.message); $('u').focus(); } else fail(e.message);
    }
  }
});

app.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('#n, #u')) { e.preventDefault(); $('act').lastElementChild.click(); }
});

// سحب وإفلات بالإصبع أو الماوس
app.addEventListener('pointerdown', e => {
  const grip = e.target.closest('.grip');
  if (!grip || busy || moving || app.querySelector('.drag')) return;
  e.preventDefault();
  const row = grip.closest('.rank'), rows = $('list');
  const home = () => { row.style.transform = ''; return row.getBoundingClientRect().top; };
  const hold = e.clientY - home(), pointer = e.pointerId;
  row.classList.add('drag');
  const onMove = ev => {
    if (ev.pointerId !== pointer) return;
    if (ev.clientY < 90) scrollBy(0, -9); else if (ev.clientY > innerHeight - 130) scrollBy(0, 9);
    const mid = ev.clientY - hold + row.offsetHeight / 2, reach = row.offsetHeight * .35;
    const prev = row.previousElementSibling, next = row.nextElementSibling;
    const middle = r => r.offsetTop + r.offsetHeight / 2 + rows.getBoundingClientRect().top;
    if (prev && mid - reach < middle(prev)) reorder(() => prev.before(row), row);
    else if (next && mid + reach > middle(next)) reorder(() => next.after(row), row);
    row.style.transform = `translateY(${ev.clientY - hold - home()}px) scale(1.02)`;
  };
  const onUp = ev => {
    if (ev.pointerId !== pointer) return;
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    const last = row.style.transform;
    row.style.transform = '';
    anim(row, [{transform: last || 'none'}, {transform: 'none'}], 220).then(() => row.classList.remove('drag'));
  };
  addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
});

(async () => {
  try {
    survey = await api('/api/survey/current');
    restore();
    if (!survey.accepting || S.view === 'done' || !views[S.view]) S = fresh();
    if (['pick', 'carry', 'rank'].includes(S.view)) {
      await loadCourses();
      if (!S.carry && carriedPicked()) S.carry = 'yes';
      if (S.view === 'rank' && !S.sel.length) S.view = 'pick';
      if (S.view === 'rank' && hasCarry() && !S.carry) S.view = 'carry';  // مسودة من قبل إضافة الخطوة
    }
    render();
  } catch (e) {
    app.innerHTML = `<h1>تعذّر فتح الاستطلاع</h1><p class="sub" style="text-align:center;margin-top:8px">${esc(e.message)}</p>`;
  }
})();
