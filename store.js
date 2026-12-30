/* 사진은 이 브라우저에 두고, 해별 사진(2024·2026)만 팀장 구글 시트에도 둡니다 */
const Photos = (() => {
  let dbp;
  const cache = new Map();
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const q = indexedDB.open('ilgang', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('photos');
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('photos', mode);
      const q = fn(t.objectStore('photos'));
      t.oncomplete = () => res(q && q.result);
      t.onerror = () => rej(t.error);
    });
  }
  // 누끼(배경이 투명한) 사진이면 사람이 있는 자리와 머리 가운데를 찾음. 아니면 null
  function findPerson(img) {
    const s = Math.min(1, 400 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const a = ctx.getImageData(0, 0, w, h).data;
    const on = (x, y) => a[(y * w + x) * 4 + 3] > 60;
    let x0 = w, x1 = -1, y0 = h, y1 = -1, n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) {
      n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (!n || n > w * h * 0.97) return null;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    let sum = 0, cnt = 0;
    for (let y = y0; y < y0 + bh * 0.2; y++) for (let x = x0; x <= x1; x++) if (on(x, y)) { sum += x; cnt++; }
    const fixed = Math.abs(img.width / img.height - 600 / 832) < 0.003; // 카드 자리에 미리 맞춰 둔 사진
    return { fixed, x: x0 / s, y: y0 / s, w: bw / s, h: bh / s, headX: (cnt ? sum / cnt : x0 + bw / 2) / s };
  }
  async function open(blob, zoom, x, y) {
    const img = await createImageBitmap(blob);
    return { blob, zoom, x, y, img, cut: findPerson(img) };
  }
  async function get(id) {
    if (cache.has(id)) return cache.get(id);
    const rec = await tx('readonly', s => s.get(id));
    if (!rec) return null;
    const p = Object.assign(await open(rec.blob, rec.zoom, rec.x, rec.y), { ver: rec.ver });
    cache.set(id, p);
    return p;
  }
  async function set(id, p) {
    await tx('readwrite', s => s.put({ blob: p.blob, zoom: p.zoom, x: p.x, y: p.y, ver: p.ver }, id));
    cache.set(id, p);
  }
  async function fromFile(file) {
    return open(file, 1, 0.5, 0.3);
  }
  /* 한 사람의 사진 자리는 셋: 2024년(id#2024), 2026년(id#2026), 따로 받은 사진(id#send). 예전에 넣은 따로 받은 사진은 id 에 있음 */
  async function pick(e) {
    const order = e.photo === '2024' || e.photo === '2026' ? [e.id + '#' + e.photo] : e.photo === 'send' ? [e.id + '#send', e.id] : [e.id, e.id + '#2024', e.id + '#2026'];
    for (const key of order) {
      let p = await get(key);
      // 저장소의 사진이 그 뒤에 바뀌었으면 새로 받음 (못 받으면 가지고 있던 것)
      if (!p || stale(e, key, p)) p = await fromServer(e, key) || p;
      if (p) return Object.assign(p, { key });
    }
    return null;
  }
  // 이 컴퓨터에 없는 해별 사진은 저장소에서 받아 와 이 브라우저에 둠 (관리자와 보기 권한만 받을 수 있음)
  let vers = null;
  const verOf = (e, key) => vers && vers[e.name + '#' + key.split('#')[1]];
  const stale = (e, key, p) => { const v = key.includes('#') ? verOf(e, key) : undefined; return Photos.remote && v != null && p.ver !== v; };
  const asked = new Map();
  function fromServer(e, key) {
    const year = key.split('#')[1];
    if (!year || !Photos.remote) return null;
    if (!asked.has(key)) asked.set(key, (async () => {
      const r = await Api.call('bigphoto', { who: e.name, year });
      if (!r.ok) { asked.delete(key); return null; }
      if (!r.data) return null;
      const p = await fromFile(await (await fetch(r.data)).blob());
      p.ver = verOf(e, key);
      await set(key, p);
      return p;
    })().catch(() => null));
    return asked.get(key);
  }
  const recheck = v => { asked.clear(); vers = v || null; }; // 목록을 새로 받을 때 다시 물어봄
  // 새 사진을 넣을 자리
  const slot = e => (e.photo === '2024' || e.photo === '2026' ? e.id + '#' + e.photo : e.id);
  // 직원이 고를 때 볼 작은 사진. 구글 시트 한 칸(5만 자)에 들어가는 크기로 줄임
  async function thumb(p) { return shrink(p, [720, 600, 480, 380, 300], [.86, .7], 48000); }
  // 카드를 만들 큰 사진 (카드 속 사람 키 1480 에 맞춤)
  async function big(p) { return shrink(p, [1480, 1200, 1000], [.92, .85, .75], 380000); }
  function shrink(p, heights, qs, max) {
    const b = (p.cut && !p.cut.fixed && p.cut) || { x: 0, y: 0, w: p.img.width, h: p.img.height };
    for (const h of heights) for (const q of qs) {
      const s = Math.min(1, h / b.h), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(b.w * s)); c.height = Math.max(1, Math.round(b.h * s));
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(p.img, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/webp', q);
      if (url.length < max) return url;
    }
    return '';
  }
  async function remove(id) { cache.delete(id); await tx('readwrite', s => s.delete(id)); }
  return { get, set, remove, fromFile, pick, slot, thumb, big, recheck, remote: false };
})();

/* 여러 파일을 한 묶음(zip)으로. 압축 없이 담기만 함 */
const Zip = (() => {
  const table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = table[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  // 압축하지 않은 묶음 파일(zip)에서 파일들을 꺼냄
  async function open(file) {
    const u = new Uint8Array(await file.arrayBuffer()), v = new DataView(u.buffer), out = [];
    for (let p = 0; p + 30 <= u.length && v.getUint32(p, true) === 0x04034b50;) {
      const size = v.getUint32(p + 18, true), nl = v.getUint16(p + 26, true), at = p + 30 + nl + v.getUint16(p + 28, true);
      if (v.getUint16(p + 8, true) !== 0) throw new Error('압축된 묶음은 열 수 없음');
      out.push(new File([u.slice(at, at + size)], new TextDecoder().decode(u.slice(p + 30, p + 30 + nl))));
      p = at + size;
    }
    return out;
  }
  // files: [{name, data: Uint8Array}]
  function make(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + size;
    }
    const csize = central.reduce((s, p) => s + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }
  return { make, open };
})();

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const entryToCard = e => ({ name: e.name, title: e.title, goal: e.goal, items: [e.i1, e.i2, e.i3] });
