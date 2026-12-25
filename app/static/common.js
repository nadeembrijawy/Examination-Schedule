const Y = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
const SP = ['برمجيات', 'ذكاء', 'شبكات'];
const app = document.getElementById('app');
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const needSpec = y => [1, 4, 5].includes(+y);

async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(path, {method, headers: body ? {'Content-Type': 'application/json'} : {}, body: body && JSON.stringify(body)});
  } catch {
    throw Object.assign(new Error('ما في اتصال بالإنترنت. جرّب مرة تانية.'), {status: 0});
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.detail || 'صار خطأ. جرّب مرة تانية.'), {status: res.status});
  return data;
}

// الأحداث عبر data-do بدل onclick (سياسة CSP تمنع السكربت المضمّن)
function bind(actions) {
  for (const type of ['click', 'change', 'input']) {
    app.addEventListener(type, e => {
      const el = e.target.closest(`[data-${type}]`);
      if (el) actions[el.dataset[type]](el, e);
    });
  }
}
