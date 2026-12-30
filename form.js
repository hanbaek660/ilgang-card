// 메인 화면(예시 카드 + 로그인)과 내 카드 쓰는 화면
(() => {
  const $ = id => document.getElementById(id);
  document.querySelectorAll('[data-year]').forEach(e => (e.textContent = CONFIG.YEAR));
  document.querySelectorAll('[data-org]').forEach(e => (e.textContent = CONFIG.ORG));

  const SAMPLE = {
    name: '홍길동', title: 'Project Designer', goal: '기본기가 탄탄한 설계자가 된다.',
    i1: '월·수·금 오전 7시에 30분씩 운동하여 체력과 집중력을 기른다.',
    i2: '점심시간에 15분씩 주 3회 독서하여 사고력을 키운다.',
    i3: '도면 출력 후 2회 이상 검토하여 설계 오류를 줄인다.',
  };
  const FIELDS = ['title', 'goal', 'i1', 'i2', 'i3'];
  let me = '';
  let photo = '', photos = {}; // 고른 사진('2024' | '2026' | 'send')과 내 사진들
  const read = () => Object.assign({ name: me, photo: chosen() }, Object.fromEntries(FIELDS.map(k => [k, $(k).value.trim()])));

  // 메인 화면의 작성 예시 ([대괄호]는 강조)
  const PEOPLE = [
    { name: '김연경', title: '배구 · Volleyball', goal: '비교하지 않고\n내 배구에 집중한다.', items: ['[팀 훈련이 끝난 뒤 매일 30분씩] 혼자 리시브 연습을 하여 기본기를 다진다.', '[주 1회] 잘하는 선수의 경기를 보고 배울 점 1가지를 적어 내 것으로 만든다.', '[매일 자기 전 5분 동안] 오늘 나아진 점 1가지를 훈련 일지에 적는다.'] },
    { name: '이영표', title: '축구 · Football', goal: '노력으로 재능을 이기는\n선수가 된다.', items: ['[월·수·금 새벽 6시에 40분씩] 혼자 드리블과 크로스 연습을 한다.', '[매 경기 후] 내 실수 장면 3개를 다시 보고 고칠 점을 적는다.', '[주 1회 훈련 뒤 10분 동안] 동료와 우리 팀이 더 잘할 방법 1가지를 이야기한다.'] },
    { name: '김병현', title: '야구 · Baseball', goal: '가장 좋았던\n내 공을 되찾는다.', items: ['[매일 투구 전 5분 동안] 내가 왜 던지는지 한 줄로 적는다.', '[주 3회 50개씩] 던지며 공의 회전수를 기록한다.', '[월 1회] 가장 좋았던 때의 투구 영상과 지금의 투구를 비교한다.'] },
    { name: '김우진', title: '양궁 · Archery', goal: '지금 내 위치를 인정하고\n다시 올라간다.', items: ['[매일 훈련 후 10분 동안] 오늘의 기록을 숨김없이 적는다.', '[활을 들기 전 매번] 물 한 모금과 심호흡 3번으로 긴장을 받아들인다.', '[주 1회] 후배 1명과 함께 쏘며 서로 배울 점 1가지를 나눈다.'] },
  ];
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  PEOPLE.forEach((p, i) => {
    const box = mk('article', 'person'), ul = mk('ol');
    p.items.forEach(t => {
      const li = mk('li'), tx = mk('span');
      Card.tools.parseRuns(t).forEach(r => tx.append(r.hl ? mk('b', '', r.t) : r.t));
      li.append(tx); ul.append(li);
    });
    const who = mk('p', 'pname', p.name); who.append(mk('span', '', p.title));
    const a = mk('a'), img = mk('img'), words = mk('div', 'words');
    a.href = img.src = `examples/${i + 1}.jpg`; a.className = 'pop';
    img.alt = p.name + ' 예시 카드 (누르면 크게 보기)'; img.width = 1360; img.height = 832; img.loading = 'lazy';
    a.append(img);
    words.append(mk('h3', '', p.goal), ul, who);
    box.append(a, words);
    $('people').append(box);
  });

  // 작성 화면의 예시: 이름을 누르면 바뀜
  function showExample(i) {
    const p = PEOPLE[i];
    [...$('tabs').children].forEach((t, k) => t.setAttribute('aria-pressed', k === i));
    $('exImg').src = $('exLink').href = `examples/${i + 1}.jpg`;
    $('exBig').href = $('exImg').src;
    $('exGoal').textContent = p.goal.replace('\n', ' ');
    $('exItems').textContent = '';
    p.items.forEach(t => {
      const li = mk('li'), tx = mk('span');
      Card.tools.parseRuns(t).forEach(r => tx.append(r.hl ? mk('b', '', r.t) : r.t));
      li.append(tx); $('exItems').append(li);
    });
    $('exImg').alt = p.name + ' 예시 카드 (누르면 크게 보기)';
    document.querySelectorAll('[data-ex]').forEach(n => {
      const k = n.dataset.ex, text = k === 'goal' ? p.goal.replace('\n', ' ') : p.items[k];
      const next = mk('button', '', '다른 예시'); next.type = 'button';
      next.onclick = () => showExample((i + 1) % PEOPLE.length);
      n.textContent = '';
      n.append(mk('span', '', p.name + ' 예시 '), text.replace(/[[\]]/g, ''), ' ', next);
    });
  }
  PEOPLE.forEach((p, i) => { const t = mk('button', '', p.name); t.type = 'button'; t.onclick = () => showExample(i); $('tabs').append(t); });
  showExample(0);

  // 예시 카드 크게 보기: 새 창 대신 그 자리에 팝업 (닫기, 바깥, 그림을 누르거나 Esc 로 닫힘)
  document.addEventListener('click', ev => {
    const a = ev.target.closest('a.pop');
    if (!a) return;
    ev.preventDefault();
    $('popImg').src = a.href;
    $('popup').showModal();
  });
  $('popup').addEventListener('click', () => $('popup').close());

  // 메인 화면의 예시 카드
  // 사진은 이 저장소(공개)에 두지 않고 구글 시트에서 받아 옴. 못 받으면 사람 그림자가 나옴
  const FACE = { name: '정대봉', year: '2024' };
  let face = null;
  const drawSample = () => Card.show($('sample'), entryToCard(SAMPLE), face);
  drawSample();
  Api.call('myphotos', {}, { name: FACE.name }).then(async r => {
    const src = r.ok && r.photos && r.photos[FACE.year];
    if (!src) return;
    face = await Photos.fromFile(await (await fetch(src)).blob());
    if (!$('gate').hidden) drawSample();
  }).catch(() => {});
  addEventListener('resize', () => { if ($('gate').hidden) draw(); else drawSample(); });

  let timer;
  function draw() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const v = read();
      // 아직 안 적은 칸은 예시 글로 보여 줌
      const shown = Object.assign({ name: me }, Object.fromEntries(FIELDS.map(k => [k, v[k] || SAMPLE[k]])));
      Card.show($('card'), entryToCard(shown), photos[chosen()] || null);
      $('goalHint').textContent = v.goal && !/다\.?$/.test(v.goal) ? '문장 끝을 "~한다."로 맺어 주세요.' : '';
      const noNum = ['i1', 'i2', 'i3'].filter(k => v[k] && !/\d/.test(v[k])).map(k => k[1]);
      $('itemHint').textContent = noNum.length ? `실천 ${noNum.join(', ')}번에 숫자(언제·얼마나·몇 번)를 넣으면 더 좋아요.` : '';
    }, 150);
  }

  // 아직 고르지 않았으면 2024년 사진(없으면 2026년)이 기본
  const chosen = () => photo || (photos['2024'] ? '2024' : photos['2026'] ? '2026' : '');

  // 사진 고르기: 2024년, 2026년, 다른 사진 보내기. 없는 해의 사진은 나오지 않음
  function drawPicks() {
    const box = $('picks');
    box.textContent = '';
    [['2024', '2024년 사진'], ['2026', '2026년 사진'], ['send', '다른 사진 보내기']].forEach(([key, label]) => {
      if (key !== 'send' && !photos[key]) return;
      const b = mk('button'), pic = mk('span', 'pic'), ask = key === 'send' && !photos.send;
      b.type = 'button'; b.dataset.pick = key; b.setAttribute('aria-pressed', chosen() === key);
      if (ask) { pic.className = 'pic words'; pic.textContent = '제출한 뒤 한주아 팀장한테 메신저로 보내주세요'; }
      else { const im = mk('img'); im.src = photos[key].src; im.alt = ''; pic.append(im); }
      b.append(pic, mk('span', 'cap', key === 'send' && !ask ? '다른 사진' : label));
      b.onclick = () => { photo = key; drawPicks(); draw(); };
      box.append(b);
    });
    $('photoHint').textContent = photo === 'send' && !photos.send ? '제출한 뒤 원하는 사진을 한주아 팀장한테 메신저로 보내주세요.' : '';
  }

  function setStatus(text, cls) { const s = $('status'); s.textContent = text; s.className = 'status ' + (cls || ''); }

  Gate.open('staff', async who => {
    me = who.name;
    // 로고를 누르면 홈(#home), 이어서 쓰기를 누르면 작성 화면. 적던 글은 그대로 남음
    $('backName').textContent = me;
    $('login').hidden = true; $('back').hidden = false;
    if (!who.auto) history.replaceState(null, '', '#write');
    const view = () => {
      const home = location.hash === '#home';
      $('gate').hidden = !home; $('app').hidden = home;
      if (home) drawSample(); else draw();
      scrollTo(0, 0);
    };
    addEventListener('hashchange', view);
    view();
    $('who').textContent = me;
    $('toAdmin').hidden = who.role === 'staff';
    if (who.role === 'viewer') $('toAdmin').textContent = '모든 카드 보기 · ';
    $('logout').onclick = $('logoutHome').onclick = ev => { ev.preventDefault(); Gate.logout(); };
    FIELDS.forEach(k => $(k).addEventListener('input', draw));
    draw();

    drawPicks();
    // 내 사진은 카드 글과 따로 불러옴 (늦게 와도 글은 먼저 쓸 수 있음)
    Api.call('myphotos').then(async p => {
      for (const [y, src] of Object.entries((p.ok && p.photos) || {})) {
        try { photos[y] = Object.assign(await Photos.fromFile(await (await fetch(src)).blob()), { src }); } catch (e) { /* 못 여는 사진은 건너뜀 */ }
      }
      drawPicks(); draw();
    });

    // 전에 보낸 내 카드가 있으면 불러옴
    const r = await Api.call('mine');
    if (r.ok && r.entry) {
      FIELDS.forEach(k => ($(k).value = r.entry[k] || ''));
      if (!photo) photo = r.entry.photo || '';
      drawPicks(); draw();
      // 고친 때가 비어 있으면 담당자가 미리 채워 둔 초안
      if (r.entry.updated) setStatus('제출한 내용입니다. 고친 뒤 다시 제출하기를 누르면 바뀝니다.', 'ok');
      else { $('draft').hidden = !(r.entry.goal || r.entry.i1); setStatus('아직 제출하지 않았습니다. 확인하고 제출하기를 눌러 주세요.', 'err'); }
    }

    $('down').onclick = async () => {
      const big = await Card.render(document.createElement('canvas'), entryToCard(read()), photos[chosen()] || null);
      download(await Card.toBlob(big), `일강삼목카드_${me}.png`);
    };

    $('form').addEventListener('submit', async ev => {
      ev.preventDefault();
      $('send').disabled = true;
      setStatus('제출하는 중…');
      const res = await Api.call('submit', { entry: read() });
      $('send').disabled = false;
      if (res.ok) $('draft').hidden = true;
      if (res.ok) setStatus('제출했습니다. 고맙습니다! ' + (photo === 'send' ? '이제 원하는 사진을 한주아 팀장한테 메신저로 보내주세요. ' : '') + '고칠 일이 있으면 다시 들어와 고치고 제출하면 됩니다.', 'ok');
      else setStatus(res.error, 'err');
    });
  });
})();
