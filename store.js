/* 사진은 서버로 보내지 않고 이 브라우저 안에만 둡니다 */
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
  async function get(id) {
    if (cache.has(id)) return cache.get(id);
    const rec = await tx('readonly', s => s.get(id));
    if (!rec) return null;
    const p = { blob: rec.blob, zoom: rec.zoom, x: rec.x, y: rec.y, img: await createImageBitmap(rec.blob) };
    cache.set(id, p);
    return p;
  }
  async function set(id, p) {
    await tx('readwrite', s => s.put({ blob: p.blob, zoom: p.zoom, x: p.x, y: p.y }, id));
    cache.set(id, p);
  }
  async function fromFile(file) {
    return { blob: file, zoom: 1, x: 0.5, y: 0.3, img: await createImageBitmap(file) };
  }
  async function remove(id) { cache.delete(id); await tx('readwrite', s => s.delete(id)); }
  return { get, set, remove, fromFile };
})();

/* 여러 파일을 한 묶음(zip)으로. 압축 없이 담기만 함 */
const Zip = (() => {
  const table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = table[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  // files: [{name, data: Uint8Array}]
  function make(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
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
  return { make };
})();

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const entryToCard = e => ({ name: e.name, title: e.title, goal: e.goal, items: [e.i1, e.i2, e.i3] });
