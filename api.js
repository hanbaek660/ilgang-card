/* 저장소와 이야기하는 부분 + 가입·로그인 */

const Api = (() => {
  const demo = !CONFIG.API_URL;
  // 연습 모드에서만 쓰는 값 (실제 관리자 이름과 비밀번호는 구글 시트 쪽에 따로 정합니다)
  const DEMO = { admins: ['한주아'], viewers: ['이주현', '김진한'], adminPw: 'admin1234' };
  const KEY = 'ilgang_demo2', AUTH = 'ilgang_auth';

  const auth = () => { try { return JSON.parse(sessionStorage.getItem(AUTH)) || null; } catch (e) { return null; } };
  const setAuth = a => (a ? sessionStorage.setItem(AUTH, JSON.stringify(a)) : sessionStorage.removeItem(AUTH));

  function demoCall(b) {
    const db = JSON.parse(localStorage.getItem(KEY) || '{"members":{},"list":[]}');
    const save = () => localStorage.setItem(KEY, JSON.stringify(db));
    const name = String(b.name || '').trim(), pin = String(b.pin || '');
    const isAdminName = DEMO.admins.includes(name), isViewer = DEMO.viewers.includes(name);
    if (!name) return { ok: false, error: '이름을 적어 주세요.' };
    if (b.action === 'signup' && isViewer) {
      if (!/^\d{4}$/.test(pin)) return { ok: false, error: '비밀번호는 숫자 네 자리로 정해 주세요.' };
      if (db.members[name]) return { ok: false, error: '이미 비밀번호를 정한 이름입니다. 그 비밀번호로 들어와 주세요.' };
      db.members[name] = pin; save();
      return { ok: true, role: 'viewer', name };
    }
    if ((isAdminName || isViewer) && !pin) return { ok: false, needPin: true, first: isViewer && !db.members[name], error: '비밀번호를 적어 주세요.' };
    const role = isAdminName ? (pin === DEMO.adminPw ? 'admin' : null) : isViewer ? (db.members[name] === pin ? 'viewer' : null) : 'staff';
    if (!role) return { ok: false, error: '비밀번호가 맞지 않습니다.' };
    const clean = e => ({
      name: String(e.name || '').trim(), title: String(e.title || '').trim(), goal: String(e.goal || '').trim(),
      i1: String(e.i1 || '').trim(), i2: String(e.i2 || '').trim(), i3: String(e.i3 || '').trim(),
      ...(['2024', '2026', 'send'].includes(e.photo) ? { photo: e.photo } : {}),
    });
    const list = db.list;
    switch (b.action) {
      case 'login': return { ok: true, role, name };
      case 'mine': return { ok: true, entry: list.find(x => x.name === name) || null };
      case 'myphotos': return { ok: true, photos: (db.photos || {})[name] || {} };
      case 'submit': {
        const e = clean(b.entry || {});
        const byAdmin = role === 'admin' && b.asAdmin;
        if (!byAdmin) e.name = name; // 본인 카드만 고칠 수 있음
        if (!e.name) return { ok: false, error: '이름을 적어 주세요.' };
        let row = byAdmin && b.entry.id ? list.find(x => x.id === b.entry.id) : list.find(x => x.name === e.name);
        if (!row) { row = { id: 'd' + Date.now() + Math.floor(Math.random() * 1000) }; list.push(row); }
        Object.assign(row, e, { updated: byAdmin ? row.updated || '' : new Date().toISOString() });
        save();
        return { ok: true, entry: row };
      }
    }
    if (b.action === 'list' && role === 'viewer') return { ok: true, entries: list.filter(x => x.updated), members: [] };
    if (b.action === 'list' && role === 'admin') return { ok: true, entries: list, members: Object.keys(db.members) };
    if (role !== 'admin') return { ok: false, error: '관리자만 할 수 있습니다.' };
    switch (b.action) {
      case 'setphoto': {
        db.photos = db.photos || {};
        (db.photos[b.who] = db.photos[b.who] || {})[b.year] = b.data; save();
        return { ok: true };
      }
      case 'bigphoto': return { ok: true, data: ((db.photos || {})[b.who] || {})[b.year] || '' };
      case 'noop': {
        return { ok: true };
      }
      case 'delete': {
        const i = list.findIndex(x => x.id === b.id);
        if (i >= 0) { list.splice(i, 1); save(); }
        return { ok: true };
      }
      case 'reset': {
        const who = String(b.who || '').trim();
        if (!db.members[who]) return { ok: false, error: '그 이름으로 가입한 사람이 없습니다.' };
        delete db.members[who]; save();
        return { ok: true };
      }
    }
    return { ok: false, error: '알 수 없는 요청입니다.' };
  }

  // creds 를 주면 그것으로, 아니면 로그인해 둔 이름·비밀번호로 보냄
  async function call(action, data = {}, creds) {
    const a = creds || auth() || {};
    const body = Object.assign({ action, name: a.name || '', pin: a.pin || '' }, data);
    if (demo) return demoCall(body);
    try {
      // 글자 그대로 보내야 구글 쪽에서 막히지 않습니다 (따로 머리말을 붙이지 않음)
      const r = await fetch(CONFIG.API_URL, { method: 'POST', body: JSON.stringify(body) });
      return await r.json();
    } catch (e) {
      return { ok: false, error: '저장소에 닿지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.' };
    }
  }

  return { call, demo, DEMO, auth, setAuth };
})();

/* 로그인 문. need 가 'admin' 이면 관리자와 보기만 하는 사람만 통과. #login 안에 칸을 만들어 넣음 */
const Gate = {
  open(need, onOk) {
    const gate = document.getElementById('gate'), app = document.getElementById('app'), box = document.getElementById('login');
    const admin = need === 'admin';
    const mk = (tag, props) => Object.assign(document.createElement(tag), props || {});
    const form = mk('form', { autocomplete: 'off' });
    const name = mk('input', { type: 'text', placeholder: '이름 (예: 홍길동)', maxLength: 20, required: true });
    name.setAttribute('aria-label', '이름');
    // 관리 화면은 비밀번호 칸을 처음부터 보여 주고, 메인 화면은 비밀번호가 필요한 사람이 이름을 넣었을 때만 보여 줌
    const pin = mk('input', { type: 'password', placeholder: '비밀번호', hidden: !admin });
    pin.setAttribute('aria-label', '비밀번호');
    const row = mk('div', { className: 'actions' });
    row.append(mk('button', { className: 'primary', textContent: '들어가기' }));
    const msg = mk('p', { className: 'msg' });
    form.append(name, pin, row, msg);
    box.append(form);
    if (!admin) box.append(mk('p', { className: 'tip', textContent: '본인 이름을 적고 들어가기를 누르세요.' }));
    if (Api.demo) box.append(mk('p', { className: 'demo', textContent: `연습 모드입니다. 이 컴퓨터에만 저장됩니다. 관리자(${Api.DEMO.admins.join(', ')}) 연습용 비밀번호는 ${Api.DEMO.adminPw} 입니다.` }));

    let first = false; // 처음 비밀번호를 정하는 중인지
    const hidePin = () => { first = false; pin.placeholder = '비밀번호'; if (!admin) { pin.hidden = true; pin.value = ''; } };
    name.addEventListener('input', () => { hidePin(); msg.textContent = ''; });
    const enter = (r, auto) => { gate.hidden = true; app.hidden = false; onOk({ name: r.name, role: r.role, auto: !!auto }); };
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const creds = { name: name.value.trim(), pin: pin.value };
      if (!creds.name) { msg.textContent = '이름을 적어 주세요.'; return; }
      msg.textContent = '확인하는 중…';
      let r = await Api.call(first && creds.pin ? 'signup' : 'login', {}, creds);
      // 아직 비밀번호를 정하지 않은 사람이 비밀번호까지 적었으면, 틀렸다고 하지 않고 정하도록 안내
      if (admin && !first && creds.pin && !r.ok && !r.needPin) {
        const again = await Api.call('login', {}, { name: creds.name });
        if (again.needPin && again.first) { r = again; pin.value = ''; }
      }
      if (r.needPin) {
        first = !!r.first;
        pin.hidden = false;
        pin.placeholder = first ? '새 비밀번호 (숫자 네 자리)' : '비밀번호';
        msg.textContent = first ? '처음이시네요. 앞으로 쓸 숫자 네 자리를 정해 적고 들어가기를 눌러 주세요.' : '비밀번호를 적어 주세요.';
        pin.focus();
        return;
      }
      if (!r.ok) { msg.textContent = r.error; return; }
      if (admin && r.role === 'staff') { msg.textContent = '이 화면은 담당자만 볼 수 있습니다. 내 카드는 메인 화면에서 써 주세요.'; return; }
      Api.setAuth(creds);
      hidePin(); msg.textContent = '';
      enter(r);
    });

    // 이미 로그인해 둔 경우 바로 들어감
    if (Api.auth()) Api.call('login').then(r => {
      if (r.ok && (!admin || r.role !== 'staff')) enter(r, true);
      else if (!r.ok) Api.setAuth(null);
    });
  },
  logout() { Api.setAuth(null); location.href = 'index.html'; },
};
