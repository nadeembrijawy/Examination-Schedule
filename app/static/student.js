const KEY = 'exam-survey-draft';
const fresh = () => ({name: '', num: '', year: '', spec: '', sel: [], pre: '', ranked: '', notes: '', view: 'home', key: ''});
let S = fresh(), survey = null, list = {own: [], carried: []}, error = '', busy = false, opened = new Set();

// المسودة تبقى بالمتصفح حتى لا تضيع إذا انقطع النت
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const restore = () => { try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {} };
const clear = () => { try { localStorage.removeItem(KEY); } catch {} };

const steps = n => '<div class="steps">' + [1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('') + '</div>';
const errBox = () => `<div class="err" role="alert">${esc(error)}</div>`;
const byId = id => [...list.own, ...list.carried].find(c => c.id === id);
const box = c => `<label class="pick"><input type="checkbox" value="${c.id}" data-change="toggle" ${S.sel.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`;
const details = (key, cls, title, inner, hasPick) =>
  `<details class="${cls}" data-key="${key}" ${opened.has(key) || hasPick ? 'open' : ''}><summary>${title}</summary>${inner}</details>`;

const views = {
  home: () => `<div class="hero"><img class="logo" src="/static/img/logo.png" alt="كلية الهندسة المعلوماتية، الهيئة الطلابية، اتحاد طلبة حمص">
    <h1>أي مادة بدها أيام أكتر؟</h1><p class="sub">رتّب موادك، ورأيك بيساعد ببرنامج الامتحان النظري.</p>
    ${survey.accepting
      ? `<button class="btn" data-click="start">ابدأ الاستطلاع</button>${survey.closes_at ? `<p class="hint">مفتوح حتى <bdi>${esc(survey.closes_at)}</bdi></p>` : ''}`
      : '<div class="card"><h2>الاستطلاع مغلق</h2></div>'}</div>`,
  info: () => `${steps(1)}<h2>بياناتك</h2><div class="card">
    <label class="f" for="n">الاسم الثلاثي</label><input type="text" id="n" autocomplete="name" maxlength="120" data-input="field" value="${esc(S.name)}">
    <label class="f" for="u">الرقم الجامعي</label><input type="text" id="u" inputmode="numeric" maxlength="20" data-input="field" value="${esc(S.num)}">
    <label class="f" for="y">السنة</label><select id="y" data-change="year"><option value="">اختر السنة</option>${Y.map((t, i) => `<option value="${i + 1}" ${+S.year === i + 1 ? 'selected' : ''}>${t}</option>`).join('')}</select>
    ${needSpec(S.year) ? `<label class="f" for="p">الاختصاص</label><select id="p" data-change="field"><option value="">اختر الاختصاص</option>${SP.map(t => `<option ${S.spec === t ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}
    ${errBox()}</div>
    <div class="row"><button class="btn alt" data-click="home">رجوع</button><button class="btn" data-click="toPick">التالي</button></div>`,
  pick: () => {
    let h = steps(2) + `<h2>اختر المواد اللي رح تقدمها</h2><h3>مواد سنتك (${Y[S.year - 1]})</h3><p class="hint">محددة كلها، شيل يلي ما رح تقدمها.</p>` + list.own.map(box).join('');
    if (list.carried.length) {
      h += '<h3>مواد الحملة (إن وجدت)</h3>';
      for (let y = S.year - 1; y >= 1; y--) {
        const inYear = list.carried.filter(c => c.year === y);
        const terms = [1, 2].map(t => {
          const l = inYear.filter(c => c.semester === t);
          return l.length ? details(`${y}-${t}`, 'term', `الفصل ${t === 1 ? 'الأول' : 'الثاني'}`, l.map(box).join(''), l.some(c => S.sel.includes(c.id))) : '';
        }).join('');
        if (inYear.length) h += details(`${y}`, 'card', `السنة ${Y[y - 1]}`, terms, inYear.some(c => S.sel.includes(c.id)));
      }
    }
    return h + errBox() + '<div class="row"><button class="btn alt" data-click="info">رجوع</button><button class="btn" data-click="toRank">التالي</button></div>';
  },
  rank: () => {
    const many = S.sel.length > 1;
    return `${steps(3)}<h2>رتّب موادك</h2>${many ? '<p class="hint">اسحب المادة من ☰، أو استعمل الأسهم.</p><div class="end">▲ أكثر أيام</div>' : ''}
    <div id="list">${S.sel.map((id, i) => {
      const name = esc(byId(id).name);
      return `<div class="rank" data-id="${id}">${many ? '<i class="handle" aria-hidden="true">☰</i>' : ''}<b>${i + 1}</b><span>${name}</span>${many ? `<button aria-label="ارفع ${name}" data-click="up" data-i="${i}" ${i ? '' : 'disabled'}>▲</button><button aria-label="نزّل ${name}" data-click="down" data-i="${i}" ${i < S.sel.length - 1 ? '' : 'disabled'}>▼</button>` : ''}</div>`;
    }).join('')}</div>${many ? '<div class="end">▼ أقل أيام</div>' : ''}
    <label class="f" for="nt">ملاحظات على برنامج الامتحان بشكل عام (اختياري)</label><textarea id="nt" maxlength="500" data-input="note">${esc(S.notes)}</textarea>
    ${errBox()}<div class="row"><button class="btn alt" data-click="pick">رجوع</button><button class="btn" data-click="send" ${busy ? 'disabled' : ''}>${busy ? 'عم يرسل…' : 'إرسال'}</button></div>`;
  },
  done: () => `<div class="hero"><h1>وصل ترتيبك، شكراً!</h1></div>
    <div class="card"><h2>ملخص ترتيبك</h2><ol style="padding-inline-start:20px">${S.sel.map(id => `<li>${esc(byId(id).name)}</li>`).join('')}</ol></div>`
};

function render() {
  $('head').hidden = S.view === 'home';
  app.innerHTML = views[S.view]();
}
function go(view, message = '') {
  S.view = view; error = message;
  if (view !== 'done') save();
  render(); scrollTo(0, 0);
}
async function loadCourses() {
  list = await api(`/api/courses?year=${S.year}` + (needSpec(S.year) ? `&specialization=${encodeURIComponent(S.spec)}` : ''));
  S.sel = S.sel.filter(byId);
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
}
function move(from, to) {
  if (to < 0 || to >= S.sel.length) return;
  S.sel.splice(to, 0, S.sel.splice(from, 1)[0]); save(); render();
}

bind({
  home: () => go('home'), info: () => go('info'), pick: () => go('pick'),
  start: () => { S = fresh(); S.key = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'); go('info'); },
  field: el => { S[{n: 'name', u: 'num', p: 'spec'}[el.id]] = el.value; save(); },
  year: el => { S.year = el.value; S.spec = ''; S.sel = []; S.pre = ''; save(); render(); },
  toPick: async () => {
    S.num = S.num.trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776);
    let m = '';
    if (!S.name.trim() || !S.num || !S.year || (needSpec(S.year) && !S.spec)) m = 'كل الحقول مطلوبة';
    else if (S.name.trim().split(/\s+/).length < 3) m = 'اكتب اسمك الثلاثي';
    else if (!/^\d+$/.test(S.num)) m = 'الرقم الجامعي أرقام فقط';
    if (m) return go('info', m);
    try { await loadCourses(); } catch (e) { return go('info', e.message); }
    const combo = S.year + '|' + S.spec;
    if (S.pre !== combo) { S.sel = list.own.map(c => c.id); S.pre = combo; opened.clear(); }
    go('pick');
  },
  toggle: el => {
    const id = +el.value;
    S.sel = el.checked ? [...S.sel, id] : S.sel.filter(x => x !== id);
    save();
  },
  toRank: () => {
    if (!S.sel.length) return go('pick', 'اختر مادة واحدة على الأقل');
    const combo = [...S.sel].sort((a, b) => a - b).join();
    if (combo !== S.ranked) { shuffle(S.sel); S.ranked = combo; }
    go('rank');
  },
  up: el => move(+el.dataset.i, +el.dataset.i - 1),
  down: el => move(+el.dataset.i, +el.dataset.i + 1),
  note: el => { S.notes = el.value; save(); },
  send: async () => {
    if (busy) return;
    busy = true; error = ''; render();
    try {
      await api('/api/submissions', 'POST', {
        full_name: S.name, university_number: S.num, year: +S.year,
        specialization: needSpec(S.year) ? S.spec : null, course_ids: S.sel, notes: S.notes, client_key: S.key
      });
      busy = false; go('done'); clear();
    } catch (e) {
      busy = false;
      if (e.status === 409) go('info', e.message); else go('rank', e.message);
    }
  }
});

app.addEventListener('toggle', e => {
  const key = e.target.dataset.key;
  if (key) e.target.open ? opened.add(key) : opened.delete(key);
}, true);

// سحب وإفلات بالإصبع أو الماوس
app.addEventListener('pointerdown', e => {
  if (!e.target.closest('.handle')) return;
  e.preventDefault();
  const row = e.target.closest('.rank'), box = $('list');
  row.classList.add('dragging');
  const onMove = ev => {
    const after = [...box.children].find(r => r !== row && ev.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2);
    if (after !== row.nextElementSibling) box.insertBefore(row, after || null);
    if (ev.clientY < 60) scrollBy(0, -12); else if (ev.clientY > innerHeight - 60) scrollBy(0, 12);
  };
  const onUp = () => {
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    S.sel = [...box.children].map(r => +r.dataset.id); save(); render();
  };
  addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
});

(async () => {
  try {
    survey = await api('/api/survey/current');
    restore();
    if (!survey.accepting || S.view === 'done') S = fresh();
    if (S.view === 'pick' || S.view === 'rank') {
      await loadCourses();
      if (S.view === 'rank' && !S.sel.length) S.view = 'pick';
    }
    render();
  } catch (e) {
    app.innerHTML = `<div class="card"><p class="err">${esc(e.message)}</p></div>`;
  }
})();
