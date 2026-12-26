const Y = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
const SP = ['برمجيات', 'ذكاء', 'شبكات'];
const app = document.getElementById('app');
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const needSpec = y => [1, 4, 5].includes(+y);

// نصوص الطالب فصحى، ولوحة الأدمن بأسلوبها
const SAY = $('nav')
  ? {offline: 'ما في اتصال بالإنترنت. جرّب مرة تانية.', failed: 'صار خطأ. جرّب مرة تانية.'}
  : {offline: 'لا يوجد اتصال بالإنترنت. يرجى المحاولة مرة أخرى.', failed: 'حدث خطأ. يرجى المحاولة مرة أخرى.'};

async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(path, {method, headers: body ? {'Content-Type': 'application/json'} : {}, body: body && JSON.stringify(body)});
  } catch {
    throw Object.assign(new Error(SAY.offline), {status: 0});
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.detail || SAY.failed), {status: res.status});
  return data;
}

// الأحداث عبر data-do بدل onclick (سياسة CSP تمنع السكربت المضمّن)
function bind(actions) {
  for (const type of ['click', 'change', 'input']) {
    document.addEventListener(type, e => {
      const el = e.target.closest(`[data-${type}]`);
      if (el) actions[el.dataset[type]](el, e);
    });
  }
}

const EASE = 'cubic-bezier(.22,.8,.24,1)';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const anim = (el, frames, ms, more = {}) => calm || !el.animate ? Promise.resolve()
  : el.animate(frames, {duration: ms, easing: EASE, ...more}).finished.catch(() => {});

// نافذة تأكيد؛ ترجع true إذا وافق
function ask(head, text, yes, no = 'إلغاء', danger = false) {
  $('askt').textContent = head; $('askp').textContent = text; $('asky').textContent = yes; $('askn').textContent = no;
  $('asky').className = danger ? 'btn red' : 'btn';
  const box = $('ask');
  box.returnValue = '';
  $('askn').onclick = () => box.close('');
  $('asky').onclick = () => box.close('yes');
  box.showModal(); $('askt').focus();
  return new Promise(done => box.addEventListener('close', () => done(box.returnValue === 'yes'), {once: true}));
}
