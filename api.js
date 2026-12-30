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
    const isAdminName = DEMO.admins.includes(name);
    if (b.action === 'signup') {
      if (!name) return { ok: false, error: '이름을 적어 주세요.' };
      if (!/^\d{4}$/.test(pin)) return { ok: false, error: '비밀번호는 숫자 네 자리로 정해 주세요.' };
      if (isAdminName) return { ok: false, error: '관리자는 가입하지 않고 바로 로그인합니다.' };
      if (db.members[name]) return { ok: false, error: '이미 가입된 이름입니다. 로그인해 주세요.' };
      db.members[name] = pin; save();
      return { ok: true, role: DEMO.viewers.includes(name) ? 'viewer' : 'staff', name };
    }
    const role = isAdminName ? (pin === DEMO.adminPw ? 'admin' : null) : (pin && db.members[name] === pin ? (DEMO.viewers.includes(name) ? 'viewer' : 'staff') : null);
    if (!role) return { ok: false, error: '이름이나 비밀번호가 맞지 않습니다.' };
    const clean = e => ({
      name: String(e.name || '').trim(), title: String(e.title || '').trim(), goal: String(e.goal || '').trim(),
      i1: String(e.i1 || '').trim(), i2: String(e.i2 || '').trim(), i3: String(e.i3 || '').trim(),
    });
    const list = db.list;
    switch (b.action) {
      case 'login': return { ok: true, role, name };
      case 'mine': return { ok: true, entry: list.find(x => x.name === name) || null };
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
    const pin = mk('input', { type: 'password', placeholder: admin ? '비밀번호' : '비밀번호 (숫자 네 자리)', required: true });
    pin.setAttribute('aria-label', '비밀번호');
    if (!admin) pin.inputMode = 'numeric';
    const bLogin = mk('button', { className: 'primary', textContent: '로그인' });
    const bJoin = mk('button', { type: 'button', className: 'ghost', textContent: '처음이면 가입하기' });
    const row = mk('div', { className: 'actions' });
    row.append(bLogin);
    if (!admin) row.append(bJoin);
    const msg = mk('p', { className: 'msg' });
    form.append(name, pin, row, msg);
    box.append(form);
    if (!admin) box.append(mk('p', { className: 'tip', textContent: '아이디는 본인 이름, 비밀번호는 본인이 정한 숫자 네 자리입니다. 비밀번호를 잊으면 담당자에게 알려 주세요.' }));
    else {
      const first = mk('p', { className: 'tip', textContent: '처음 들어오는 분은 ' });
      first.append(mk('a', { href: 'index.html#home', textContent: '메인 화면' }), '에서 비밀번호를 정해 가입한 뒤 들어오세요.');
      box.append(first);
    }
    if (Api.demo) box.append(mk('p', {
      className: 'demo',
      textContent: admin
        ? `연습 모드입니다. 관리자 이름(${Api.DEMO.admins.join(', ')}) 중 하나와 연습용 비밀번호 ${Api.DEMO.adminPw} 로 들어갑니다.`
        : '연습 모드입니다. 아직 저장소가 연결되지 않아 이 컴퓨터에만 저장됩니다. 아무 이름과 숫자 네 자리로 가입해 보세요.',
    }));

    const enter = (r, auto) => { gate.hidden = true; app.hidden = false; onOk({ name: r.name, role: r.role, auto: !!auto }); };
    const go = async action => {
      const creds = { name: name.value.trim(), pin: pin.value };
      if (!creds.name || !creds.pin) { msg.textContent = '이름과 비밀번호를 적어 주세요.'; return; }
      msg.textContent = '확인하는 중…';
      const r = await Api.call(action, {}, creds);
      if (!r.ok) { msg.textContent = r.error; return; }
      if (admin && r.role === 'staff') { msg.textContent = '관리자만 들어갈 수 있습니다.'; return; }
      Api.setAuth(creds);
      msg.textContent = '';
      enter(r);
    };
    form.addEventListener('submit', ev => { ev.preventDefault(); go('login'); });
    bJoin.addEventListener('click', () => go('signup'));

    // 이미 로그인해 둔 경우 바로 들어감
    if (Api.auth()) Api.call('login').then(r => {
      if (r.ok && (!admin || r.role !== 'staff')) enter(r, true);
      else if (!r.ok) Api.setAuth(null);
    });
  },
  logout() { Api.setAuth(null); location.href = 'index.html'; },
};
