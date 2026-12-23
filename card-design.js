/* 카드 디자인 파일.
   - 카드 모양(색, 글씨 크기, 자리)은 모두 이 파일 안에만 있습니다.
   - 저장되는 것은 글(이름·직함·목표·실천)뿐이라, 이 파일을 바꾸면 모든 카드가 새 디자인으로 다시 그려집니다.
   - 색·꾸밈은 THEMES 에서 고치고, 쓸 디자인은 config.js 의 DESIGN 에 이름(흑백/컬러)으로 적습니다. */
const Card = (() => {
  const SANS = '"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  const SERIF = '"Noto Serif KR","Batang",serif';

  /* ---------- 글 다루는 공통 도구 (디자인이 바뀌어도 그대로 씀) ---------- */

  // [대괄호] 로 감싼 곳은 강조. 없으면 auto 규칙으로 강조할 곳을 정함.
  function parseRuns(text, auto) {
    text = String(text || '').trim();
    if (/\[[^\]]+\]/.test(text)) {
      const out = [];
      const re = /\[([^\]]*)\]|([^\[\]]+)/g;
      let m;
      while ((m = re.exec(text))) {
        if (m[1] !== undefined) out.push({ t: m[1], hl: true });
        else out.push({ t: m[2], hl: false });
      }
      return out;
    }
    return auto ? auto(text) : [{ t: text, hl: false }];
  }

  // 실천 문장: 숫자가 들어간 마지막 낱말까지를 강조 ("점심시간에 15분씩 주 3회" 까지)
  function autoItem(text) {
    const words = text.split(/\s+/).filter(Boolean);
    let k = -1;
    words.forEach((w, i) => { if (/\d/.test(w)) k = i; });
    if (k < 0) return [{ t: text, hl: false }];
    while (k + 1 < words.length && /^(이상|이내|이하|정도|동안|마다|씩)[,.]?$/.test(words[k + 1])) k++;
    const head = words.slice(0, k + 1).join(' ');
    const tail = words.slice(k + 1).join(' ');
    const runs = [{ t: head, hl: true }];
    if (tail) runs.push({ t: ' ' + tail, hl: false });
    return runs;
  }

  function toWords(runs) {
    const words = [];
    let prevSpace = true;
    for (const r of runs) {
      let first = true;
      for (const part of r.t.split(/(\n)/)) {
        if (part === '\n') { words.push({ br: true }); first = false; continue; }
        for (const w of part.split(/[ \t]+/)) {
          if (!w) continue;
          const glue = first && words.length > 0 && !prevSpace && !/^\s/.test(r.t);
          words.push({ t: w, hl: r.hl, glue });
          first = false;
        }
      }
      prevSpace = /\s$/.test(r.t);
    }
    return words;
  }

  function lineWidth(ctx, line) {
    const sp = ctx.measureText(' ').width;
    let w = 0;
    line.forEach((x, i) => { w += (i && !x.glue ? sp : 0) + ctx.measureText(x.t).width; });
    return w;
  }

  // 낱말 단위로 줄바꿈 (낱말 중간에서 끊지 않음)
  function wrap(ctx, words, maxW) {
    const lines = [];
    let cur = [];
    for (const w of words) {
      if (w.br) { lines.push(cur); cur = []; continue; }
      if (cur.length && lineWidth(ctx, cur.concat(w)) > maxW) { lines.push(cur); cur = [w]; }
      else cur.push(w);
    }
    if (cur.length) lines.push(cur);
    return lines;
  }

  // 두 줄 길이가 비슷해지도록 나눔
  function balance2(ctx, words, maxW) {
    if (words.length < 2 || words.map(w => w.t).join('').length < 9) return null;
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i), b = words.slice(i);
      const m = Math.max(lineWidth(ctx, a), lineWidth(ctx, b));
      if (m <= maxW && (!best || m < best.m)) best = { m, lines: [a, b] };
    }
    return best && best.lines;
  }

  // opt: { font, hlFont, size, underline } — 강조한 낱말을 굵게 하거나 밑줄을 그을 때
  function drawLine(ctx, line, x, y, color, opt) {
    opt = opt || {};
    const base = ctx.font;
    let prevHl = false;
    line.forEach((w, i) => {
      ctx.font = (w.hl && opt.hlFont) || opt.font || base;
      const gapW = i && !w.glue ? ctx.measureText(' ').width : 0;
      const ww = ctx.measureText(w.t).width;
      if (opt.underline && w.hl) {
        const ux = prevHl ? x : x + gapW; // 이어진 강조 낱말은 사이 빈칸까지 밑줄
        ctx.fillStyle = opt.underline;
        ctx.fillRect(ux, y + opt.size * 0.17, x + gapW + ww - ux, Math.max(2, opt.size * 0.075));
      }
      x += gapW;
      ctx.fillStyle = color(w);
      ctx.fillText(w.t, x, y);
      x += ww;
      prevHl = !!w.hl;
    });
    ctx.font = base;
  }

  function spacedWidth(ctx, text, gap) {
    let w = 0;
    for (const ch of text) w += ctx.measureText(ch).width + gap;
    return w - gap;
  }
  function drawSpaced(ctx, text, x, y, gap) {
    for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + gap; }
    return x - gap;
  }

  // 사진을 칸에 꽉 차게 넣음. zoom(1~3), x·y(0~1) 로 자리 조정
  function drawPhoto(ctx, photo, x, y, w, h) {
    const img = photo.img;
    const iw = img.width, ih = img.height;
    const s = Math.max(w / iw, h / ih) * (photo.zoom || 1);
    const dw = iw * s, dh = ih * s;
    const px = photo.x == null ? 0.5 : photo.x;
    const py = photo.y == null ? 0.3 : photo.y;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(img, x + (w - dw) * px, y + (h - dh) * py, dw, dh);
    ctx.restore();
  }

  const T = { parseRuns, autoItem, toWords, wrap, balance2, lineWidth, drawLine, spacedWidth, drawSpaced, drawPhoto };

  /* ---------- 디자인 ----------
     카드의 자리 잡기는 makeDesign 하나가 맡고, 색과 꾸밈은 아래 THEMES 에서 고릅니다.
     - 흑백: 흑백 인쇄용 (강조는 굵은 글씨 + 밑줄, 실천은 한 줄로)
     - 컬러: 처음 안내문의 빨강·짙은 회색 카드 */

  const THEMES = {
    '흑백': {
      top: '#ffffff', bottom: '#e1e1e1', split: [499, 499], border: '#444444',
      photoBg: '#ededed', sil: '#d0d0d0',
      ink: '#1f1f1f', grey: '#555555',
      label: '#1f1f1f', goalHl: '#1f1f1f', goalInk: '#1f1f1f',
      labelBottom: '#1f1f1f', itemHl: '#1f1f1f', itemInk: '#1f1f1f',
      dot: '#3a3a3a', dotText: '#ffffff', rule: '#8a8a8a', name: '#1f1f1f', title: '#444444',
      underline: true, oneLine: true,
    },
    '컬러': {
      top: '#f8f8f3', bottom: '#3b3b41', split: [533, 466], border: null,
      photoBg: '#dfdfd8', sil: '#b9b9b1',
      ink: '#2a2a2c', grey: '#85857f',
      label: '#c8283c', goalHl: '#c8283c', goalInk: '#2a2a2c',
      labelBottom: '#f0566a', itemHl: '#f0566a', itemInk: '#ffffff',
      dot: '#e23d50', dotText: '#ffffff', rule: 'rgba(255,255,255,.32)', name: '#ffffff', title: '#c4c4c4',
      underline: false, oneLine: false,
    },
  };

  function makeDesign(C) {
    return {
      width: 1600,
      height: 1224,
      draw(ctx, d, photo) {
        const W = 1600, H = 1224, PX = 590, PAD = 77;
        const X0 = PX + PAD, MAXW = W - PX - PAD * 2;

        // 바탕
        ctx.fillStyle = C.top; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.bottom;
        ctx.beginPath(); ctx.moveTo(PX, C.split[0]); ctx.lineTo(W, C.split[1]); ctx.lineTo(W, H); ctx.lineTo(PX, H); ctx.closePath(); ctx.fill();

        // 사진 칸
        ctx.fillStyle = C.photoBg; ctx.fillRect(0, 0, PX, H);
        if (photo && photo.img) T.drawPhoto(ctx, photo, 0, 0, PX, H);
        else {
          ctx.fillStyle = C.sil;
          ctx.beginPath(); ctx.arc(PX / 2, 445, 104, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(90, H); ctx.lineTo(90, 793); ctx.arc(PX / 2, 793, 205, Math.PI, 0); ctx.lineTo(500, H); ctx.closePath(); ctx.fill();
        }

        // 머리글
        ctx.textBaseline = 'alphabetic';
        ctx.font = `700 27px ${SANS}`;
        ctx.fillStyle = C.ink;
        T.drawSpaced(ctx, CONFIG.ORG, X0, 108, 8);
        ctx.fillStyle = C.grey;
        const yr = `${CONFIG.YEAR} / 一綱三目`;
        T.drawSpaced(ctx, yr, W - PAD - T.spacedWidth(ctx, yr, 5), 108, 5);

        // 綱 올해의 목표
        ctx.fillStyle = C.label;
        ctx.font = `700 32px ${SERIF}`; ctx.fillText('綱', X0, 218);
        ctx.font = `700 21px ${SANS}`; T.drawSpaced(ctx, '올해의 목표', X0 + 44, 214, 5);

        // 목표 (큰 글씨). 줄을 직접 나눴으면 그대로, 아니면 두 줄로 고르게.
        const goalText = String(d.goal || '').trim();
        const manual = /\n/.test(goalText), bracket = /\[[^\]]+\]/.test(goalText);
        const gWords = T.toWords(T.parseRuns(goalText, null));
        let gSize = 76, gLines = [];
        for (; gSize >= 32; gSize -= 2) {
          ctx.font = `700 ${gSize}px ${SANS}`;
          gLines = T.wrap(ctx, gWords, MAXW);
          const tooWide = gLines.some(l => T.lineWidth(ctx, l) > MAXW);
          if ((gLines.length > (gSize > 56 ? 2 : 3) || tooWide) && gSize > 32) continue;
          if (!manual && gLines.length <= 2) gLines = T.balance2(ctx, gWords, MAXW) || gLines;
          break;
        }
        gLines.forEach((line, i) => {
          const color = bracket ? (w => (w.hl ? C.goalHl : C.goalInk)) : (() => (i === 0 ? C.goalHl : C.goalInk));
          T.drawLine(ctx, line, X0, 232 + gSize * 1.02 + i * gSize * 1.27, color,
            C.underline && bracket ? { underline: C.goalHl, size: gSize } : null);
        });

        // 目 세 가지 실천
        ctx.fillStyle = C.labelBottom;
        ctx.font = `700 32px ${SERIF}`; ctx.fillText('目', X0, 622);
        ctx.font = `700 21px ${SANS}`; T.drawSpaced(ctx, '세 가지 실천', X0 + 44, 618, 5);

        // 실천 셋
        const items = (d.items || []).slice(0, 3);
        const TOP = 660, AVAIL = 352;
        const hlW = C.underline ? 700 : 500; // 밑줄 디자인은 강조한 곳을 굵게
        const itemWords = items.map(t => T.toWords(T.parseRuns(t, T.autoItem)));
        let size = 32, lay = null, lh = 0, gap = 0, indent = 0;
        // 한 줄 디자인: 세 문장이 모두 한 줄에 들어갈 때까지 글씨를 줄임
        if (C.oneLine) {
          for (size = 32; size >= 22; size--) {
            ctx.font = `${hlW} ${size}px ${SANS}`;
            indent = size * 2.05;
            if (itemWords.every(w => !w.some(x => x.br) && T.lineWidth(ctx, w.filter(x => !x.br)) <= MAXW - indent)) {
              lay = itemWords.map(w => [w]); lh = size * 1.45; gap = size * 1.25;
              break;
            }
          }
        }
        // 그래도 안 들어가면(아주 긴 문장) 줄을 바꿔서 칸에 맞춤
        if (!lay) {
          for (size = C.oneLine ? 24 : 32; size >= 19; size--) {
            ctx.font = `${hlW} ${size}px ${SANS}`;
            lh = size * 1.45; gap = size * 0.8; indent = size * 2.05;
            lay = itemWords.map(w => T.wrap(ctx, w, MAXW - indent));
            const total = lay.reduce((s, l) => s + Math.max(l.length, 1) * lh, 0) + gap * 2;
            if (total <= AVAIL) break;
          }
        }
        let y = TOP + size * 1.05;
        const opt = { font: `500 ${size}px ${SANS}`, hlFont: `${hlW} ${size}px ${SANS}`, size, underline: C.underline ? C.itemHl : null };
        lay.forEach((lines, n) => {
          const r = size * 0.7;
          ctx.fillStyle = C.dot;
          ctx.beginPath(); ctx.arc(X0 + r, y - size * 0.36, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = C.dotText; ctx.font = `700 ${size * 0.78}px ${SANS}`; ctx.textAlign = 'center';
          ctx.fillText(String(n + 1), X0 + r, y - size * 0.36 + size * 0.28);
          ctx.textAlign = 'left';
          lines.forEach((line, i) => T.drawLine(ctx, line, X0 + indent, y + i * lh, w => (w.hl ? C.itemHl : C.itemInk), opt));
          y += Math.max(lines.length, 1) * lh + gap;
        });

        // 이름 · 직함
        ctx.fillStyle = C.rule; ctx.fillRect(X0, 1046, MAXW, 2);
        const name = String(d.name || '').trim(), title = String(d.title || '').trim();
        ctx.fillStyle = C.name; ctx.font = `700 58px ${SANS}`;
        const ng = name.length <= 4 ? 16 : 4;
        const endX = name ? T.drawSpaced(ctx, name, X0, 1146, ng) : X0;
        let ts = 31;
        for (; ts > 20; ts--) { ctx.font = `400 ${ts}px ${SANS}`; if (endX + 44 + ctx.measureText(title).width <= W - PAD) break; }
        ctx.fillStyle = C.title; ctx.fillText(title, endX + 44, 1142);

        // 테두리
        if (C.border) { ctx.strokeStyle = C.border; ctx.lineWidth = 2; ctx.strokeRect(1, 1, W - 2, H - 2); }
      },
    };
  }

  const DESIGNS = { '흑백': makeDesign(THEMES['흑백']), '컬러': makeDesign(THEMES['컬러']) };
  const basic = DESIGNS['흑백'];

  /* ---------- 그리기 ---------- */

  async function ensureFonts(text) {
    if (!document.fonts || !document.fonts.load) return;
    const t = text + CONFIG.ORG + ' 0123456789/올해의 목표 세 가지 실천';
    try {
      await Promise.all([
        document.fonts.load(`400 20px "Noto Sans KR"`, t),
        document.fonts.load(`500 20px "Noto Sans KR"`, t),
        document.fonts.load(`700 20px "Noto Sans KR"`, t + '一綱三目'),
        document.fonts.load(`700 20px "Noto Serif KR"`, '綱目'),
      ]);
    } catch (e) { /* 글꼴을 못 받아도 컴퓨터 기본 글꼴로 그림 */ }
  }

  // data: {name, title, goal, items:[3]}, photo: {img, zoom, x, y} 또는 null
  async function render(canvas, data, photo) {
    const design = DESIGNS[CONFIG.DESIGN] || basic;
    await ensureFonts([data.name, data.title, data.goal].concat(data.items || []).join(' '));
    canvas.width = design.width; canvas.height = design.height;
    const ctx = canvas.getContext('2d');
    design.draw(ctx, data, photo);
    return canvas;
  }

  function toBlob(canvas) {
    return new Promise(res => canvas.toBlob(res, 'image/png'));
  }

  return { render, toBlob, DESIGNS, tools: T, size: () => { const d = DESIGNS[CONFIG.DESIGN] || basic; return { w: d.width, h: d.height }; } };
})();
