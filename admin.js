// 팀장 관리 화면
(() => {
  const $ = id => document.getElementById(id);
  document.querySelectorAll('[data-year]').forEach(e => (e.textContent = CONFIG.YEAR));
  document.querySelectorAll('[data-org]').forEach(e => (e.textContent = CONFIG.ORG));

  let entries = [], members = [];
  let canManage = false; // 보기만 하는 사람은 목록과 엑셀 받기만
  const work = document.createElement('canvas'); // 큰 카드를 그리는 보이지 않는 종이
  const FIELDS = ['name', 'title', 'goal', 'i1', 'i2', 'i3'];
  const fileName = e => `일강삼목카드_${e.name.replace(/[\\/:*?"<>|]/g, '')}.png`;
  function setStatus(text, cls) { const s = $('status'); s.textContent = text; s.className = 'status ' + (cls || ''); }

  function el(tag, props, ...kids) {
    const n = Object.assign(document.createElement(tag), props || {});
    kids.forEach(k => n.append(k));
    return n;
  }

  async function cardBlob(e) {
    await Card.render(work, entryToCard(e), await Photos.pick(e));
    return Card.toBlob(work);
  }

  async function paintTile(e, canvas, mark) {
    const photo = await Photos.pick(e);
    await Card.show(canvas, entryToCard(e), photo);
    const chose = { 2024: '2024년 사진', 2026: '2026년 사진', send: '따로 보낸 사진' }[e.photo] || (photo && /#\d+$/.test(photo.key) ? photo.key.slice(-4) + '년 사진 (기본)' : '따로 넣은 사진');
    mark.textContent = !canManage ? '' : !photo ? (e.photo === 'send' ? '메신저로 사진 받을 차례' : '사진 없음') : chose + (photo.cut ? '' : ' · 배경 안 지움');
  }

  // 제출자 / 미제출자 / 전체 골라 보기 (보기만 하는 사람은 제출한 카드만 받으므로 늘 전체)
  let show = 'sent', turn = 0;
  const PICK = { sent: e => e.updated, unsent: e => !e.updated, all: () => true };
  const LABEL = { sent: '제출자', unsent: '미제출자', all: '전체 보기' };
  const EMPTY = { sent: '아직 제출한 사람이 없습니다.', unsent: '모두 제출했습니다.', all: '아직 카드가 없습니다.' };
  const buttons = [...document.querySelectorAll('#filter button')];
  buttons.forEach(b => (b.onclick = () => { show = b.dataset.show; renderGrid(); }));

  async function renderGrid() {
    const mine = ++turn; // 그리는 도중에 다른 버튼을 누르면 앞의 것은 멈춤
    const kind = canManage ? show : 'all';
    const list = entries.filter(PICK[kind]);
    buttons.forEach(b => {
      b.textContent = `${LABEL[b.dataset.show]} ${entries.filter(PICK[b.dataset.show]).length}`;
      b.setAttribute('aria-pressed', b.dataset.show === show);
    });
    const grid = $('grid');
    grid.textContent = '';
    $('empty').textContent = canManage ? EMPTY[kind] : '아직 제출한 카드가 없습니다.';
    $('empty').hidden = list.length > 0;
    const sent = entries.filter(e => e.updated).length;
    $('count').textContent = canManage ? `제출 ${sent}명 · 미제출 ${entries.length - sent}명` : `제출한 카드 ${sent}명`;
    const jobs = [];
    for (const e of list) {
      const canvas = el('canvas', { className: 'card' });
      const mark = el('span', { className: 'nophoto' });
      const when = e.updated ? new Date(e.updated).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      const bEdit = el('button', { className: 'ghost small', textContent: '고치기 · 사진' });
      const bDown = el('button', { className: 'small', textContent: '내려받기' });
      const bDel = el('button', { className: 'ghost small', textContent: '지우기' });
      bEdit.onclick = () => openEdit(e);
      bDown.onclick = async () => download(await cardBlob(e), fileName(e));
      bDel.onclick = async () => {
        if (!confirm(`${e.name} 님의 카드를 지울까요? 되돌릴 수 없습니다.`)) return;
        const r = await Api.call('delete', { id: e.id });
        if (!r.ok) return setStatus(r.error, 'err');
        for (const k of ['', '#2024', '#2026', '#send']) await Photos.remove(e.id + k);
        await load();
      };
      const nameBox = el('b', { textContent: e.name });
      if (canManage) nameBox.append(el('span', { className: 'state ' + (e.updated ? 'sent' : 'unsent'), textContent: e.updated ? '제출' : '미제출' }));
      nameBox.append(mark);
      grid.append(el('div', { className: 'tile' }, canvas,
        el('div', { className: 'meta' }, nameBox, el('span', { textContent: [e.title, when].filter(Boolean).join(' · ') })),
        ...(canManage ? [el('div', { className: 'actions' }, bEdit, bDown, bDel)] : [])));
      jobs.push([e, canvas, mark]);
    }
    painted = jobs;
    // 석 장씩 그림 (저장소에서 사진을 받을 때 오래 걸리지 않게)
    const rest = jobs.slice();
    const painter = async () => { for (let j; mine === turn && (j = rest.shift());) await paintTile(...j); };
    await Promise.all([painter(), painter(), painter()]);
  }

  // 창 크기가 바뀌면 카드를 그 크기에 맞춰 다시 또렷하게 그림
  let painted = [], resizing;
  addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(async () => { for (const j of painted.slice()) await paintTile(...j); }, 300);
  });

  async function load() {
    setStatus('불러오는 중…');
    const r = await Api.call('list');
    if (!r.ok) return setStatus(r.error, 'err');
    Photos.recheck(r.photoVers);
    entries = r.entries.map((e, i) => Object.assign(e, { order: i })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    members = r.members || [];
    const notYet = entries.filter(e => !e.updated).map(e => e.name);
    $('waiting').textContent = canManage && notYet.length ? `미제출: ${notYet.join(', ')}` : '';
    setStatus('');
    await renderGrid();
  }

  /* ---------- 고치기 창 ---------- */
  let editing = null, editKey = '', editPhoto = null, photoChanged = false, editPick = '', timer;
  const readEdit = () => Object.fromEntries(FIELDS.map(k => [k, $('e_' + k).value.trim()]));
  function drawEdit() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (editPhoto) Object.assign(editPhoto, { zoom: +$('p_zoom').value, x: +$('p_x').value, y: +$('p_y').value });
      Card.show($('e_card'), entryToCard(readEdit()), editPhoto);
    }, 80);
  }
  function usePhoto(saved) {
    editKey = saved ? saved.key : '';
    editPhoto = saved ? Object.assign({}, saved) : null;
    $('p_zoom').value = editPhoto ? editPhoto.zoom || 1 : 1;
    $('p_x').value = editPhoto && editPhoto.x != null ? editPhoto.x : 0.5;
    $('p_y').value = editPhoto && editPhoto.y != null ? editPhoto.y : 0.3;
  }
  // 2024년 · 2026년 · 따로 받은 사진 중에서 고르기. 없는 사진은 나오지 않음
  async function drawPicks() {
    const box = $('e_picks'), e = editing;
    if (!e) { box.textContent = ''; return; }
    const kinds = [['2024', '2024년 사진'], ['2026', '2026년 사진'], ['send', '따로 받은 사진']];
    const got = await Promise.all(kinds.map(([k]) => Photos.pick(Object.assign({}, e, { photo: k }))));
    if (editing !== e) return;
    box.textContent = '';
    const now = editKey.includes('#') ? editKey.split('#')[1] : editPhoto ? 'send' : '';
    kinds.forEach(([k, label], i) => {
      const p = got[i];
      if (!p) return;
      const c = el('canvas', { width: 300, height: 260 }), g = c.getContext('2d');
      const s = Math.min(300 / p.img.width, 260 / p.img.height), w = p.img.width * s, h = p.img.height * s;
      g.imageSmoothingQuality = 'high'; g.drawImage(p.img, (300 - w) / 2, 260 - h, w, h);
      const b = el('button', { type: 'button' }, el('span', { className: 'pic' }, c), el('span', { className: 'cap', textContent: label }));
      b.dataset.pick = k; b.setAttribute('aria-pressed', now === k);
      b.onclick = () => { editPick = k; photoChanged = false; usePhoto(p); $('e_status').textContent = ''; drawPicks(); drawEdit(); };
      box.append(b);
    });
  }
  async function openEdit(e) {
    editing = e; photoChanged = false; editPick = '';
    $('dlgTitle').textContent = e ? `${e.name} 님 카드 고치기` : '직접 추가';
    FIELDS.forEach(k => ($('e_' + k).value = e ? e[k] || '' : ''));
    usePhoto(e ? await Photos.pick(e) : null);
    $('e_picks').textContent = '';
    drawPicks();
    $('e_status').textContent = '';
    $('dlg').showModal();
    drawEdit();
  }
  FIELDS.forEach(k => $('e_' + k).addEventListener('input', drawEdit));
  ['p_zoom', 'p_x', 'p_y'].forEach(k => $(k).addEventListener('input', () => { photoChanged = true; drawEdit(); }));
  $('pickPhoto').onclick = () => $('photoFile').click();
  $('photoFile').onchange = async ev => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try { editPhoto = await Photos.fromFile(f); } catch (e) { $('e_status').textContent = '이 사진 파일은 열 수 없습니다.'; return; }
    $('p_zoom').value = 1; $('p_x').value = 0.5; $('p_y').value = 0.3;
    // 새로 넣은 사진은 따로 받은 사진 자리에 둠 (2024·2026 사진은 그대로)
    editKey = editing ? editing.id : ''; editPick = 'send';
    document.querySelectorAll('#e_picks button').forEach(b => b.setAttribute('aria-pressed', false));
    photoChanged = true; drawEdit();
    $('e_status').textContent = editPhoto.cut ? '' : '배경이 남아 있는 사진입니다. 배경을 지운 PNG 를 넣어야 디자인대로 나옵니다.';
  };
  $('dropPhoto').onclick = () => {
    if (editKey.includes('#')) { $('e_status').textContent = '올려 둔 사진은 뺄 수 없습니다. 다른 사진을 골라 주세요.'; return; }
    editPhoto = null; photoChanged = true; drawEdit(); };
  $('cancel').onclick = () => $('dlg').close();
  async function putPhoto(who, year, p) {
    const data = await Photos.thumb(p), big = await Photos.big(p);
    return data ? Api.call('setphoto', { who, year, data, big }) : { ok: false };
  }
  $('edit').addEventListener('submit', async ev => {
    ev.preventDefault();
    $('save').disabled = true;
    $('e_status').textContent = '저장하는 중…';
    const entry = readEdit();
    if (editing) entry.id = editing.id;
    if (editPick) entry.photo = editPick;
    const r = await Api.call('submit', { entry, asAdmin: true });
    $('save').disabled = false;
    if (!r.ok) { $('e_status').textContent = r.error; return; }
    if (photoChanged) {
      const key = editKey || r.entry.id;
      if (!editPhoto) await Photos.remove(key);
      else if (/#20\d\d$/.test(key)) await Photos.set(key, editPhoto);
      else {
        // 따로 받은 사진은 저장소에도 올려 본인과 보기 권한에게도 보이게 함
        const p = editPhoto.cut ? await Photos.fromFile(await Card.bake(editPhoto)) : editPhoto;
        await Photos.set(r.entry.id + '#send', p); await Photos.remove(r.entry.id);
        const up = await putPhoto(r.entry.name, 'send', p);
        if (!up.ok) { $('e_status').textContent = '글은 저장했지만 사진을 올리지 못했습니다. 저장을 다시 눌러 주세요.'; return; }
      }
    }
    $('dlg').close();
    await load();
  });

  /* ---------- 위쪽 단추들 ---------- */
  function wire() {
    $('refresh').onclick = load;
    $('add').onclick = () => openEdit(null);
    $('reset').onclick = async () => {
      const who = (prompt('비밀번호를 잊은 사람의 이름을 적어 주세요.\n초기화하면 다음에 들어올 때 새 숫자 네 자리를 정합니다. 카드 내용은 그대로 남습니다.\n\n비밀번호를 정한 사람: ' + (members.join(', ') || '없음')) || '').trim();
      if (!who) return;
      const r = await Api.call('reset', { who });
      setStatus(r.ok ? `${who} 님의 비밀번호를 초기화했습니다. 다음에 들어올 때 새 숫자 네 자리를 정하면 됩니다.` : r.error, r.ok ? 'ok' : 'err');
      if (r.ok) load();
    };
    $('bulk').onclick = () => $('bulkFiles').click();
    $('bulkFiles').onchange = async ev => {
      const picked = [...ev.target.files], files = [];
      ev.target.value = '';
      let hit = 0; const miss = [], up = [];
      for (const f of picked) {
        if (!/\.zip$/i.test(f.name)) { files.push(f); continue; }
        try { files.push(...await Zip.open(f)); } catch (err) { miss.push(f.name); }
      }
      // 긴 이름부터 맞춰 봄 (이름이 겹칠 때 엉뚱한 짝을 막음)
      const byLen = entries.slice().sort((a, b) => b.name.length - a.name.length);
      for (const f of files) {
        const base = f.name.normalize('NFC').replace(/\.[^.]+$/, '');
        const e = byLen.find(x => x.name && base.includes(x.name.replace(/\s+/g, '')) || base.includes(x.name));
        if (!e) { miss.push(f.name); continue; }
        // 파일 이름에 2024 나 2026 이 있으면 그 해 사진으로, 없으면 따로 받은 사진으로 넣음
        const year = (base.match(/2024|2026/) || ['send'])[0];
        try {
          const p = await Photos.fromFile(f);
          await Photos.set(e.id + '#' + year, p); hit++;
          up.push([e.name, year, p]);
        } catch (err) { miss.push(f.name); }
      }
      // 직원이 보고 고를 수 있게 작은 사진을 저장소에도 올림
      let done = 0; const fail = [], queue = up.slice();
      const worker = async () => {
        for (let j; (j = queue.shift());) {
          const [who, year, p] = j, r = await putPhoto(who, year, p);
          if (!r.ok) fail.push(`${year === 'send' ? '따로 받은 사진' : year} ${who}`);
          setStatus(`직원이 고를 사진 올리는 중… ${++done} / ${up.length}`);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      setStatus(`사진 ${hit}장을 넣었습니다.` + (up.length ? ` 그중 ${up.length - fail.length}장은 직원이 고를 수 있습니다.` : '')
        + (miss.length ? ` 짝을 못 찾은 파일: ${miss.join(', ')}` : '') + (fail.length ? ` 올리지 못한 사진(다시 넣어 주세요): ${fail.join(', ')}` : ''), miss.length || fail.length ? 'err' : 'ok');
      await renderGrid();
    };
    $('csv').onclick = async () => {
      let logo = null;
      try { const r = await fetch('excel-logo.jpg'); if (r.ok) logo = new Uint8Array(await r.arrayBuffer()); } catch (e) { /* 로고 없이 만듦 */ }
      const T = Card.tools;
      const runs = (text, item) => T.parseRuns(text, item ? T.autoItem : null);
      const list = entries.slice().sort((a, b) => a.order - b.order); // 시트에 적힌 차례 (직급 순)
      download(Sheet.make(list, CONFIG.YEAR, logo, runs), `한백 임직원 ${CONFIG.YEAR} 일강삼목.xlsx`);
    };
    $('zip').onclick = async () => {
      if (!entries.length) return;
      $('zip').disabled = true;
      const files = [];
      for (let i = 0; i < entries.length; i++) {
        setStatus(`카드 만드는 중… ${i + 1} / ${entries.length}`);
        const blob = await cardBlob(entries[i]);
        files.push({ name: fileName(entries[i]), data: new Uint8Array(await blob.arrayBuffer()) });
      }
      download(Zip.make(files), `일강삼목카드_${CONFIG.YEAR}.zip`);
      setStatus(`카드 ${entries.length}장을 한 묶음으로 내려받았습니다.`, 'ok');
      $('zip').disabled = false;
    };
  }

  Gate.open('admin', who => {
    $('who').textContent = who.name;
    canManage = who.role === 'admin';
    Photos.remote = true; // 보기만 하는 사람도 카드에 사진이 보여야 함
    document.querySelectorAll('.manage').forEach(n => (n.hidden = !canManage));
    if (!canManage) { $('heading').textContent = '일강삼목 카드 모두 보기'; $('csv').className = 'primary'; }
    $('logout').onclick = ev => { ev.preventDefault(); Gate.logout(); };
    wire(); load();
  });
})();
