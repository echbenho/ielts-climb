// Đọc video và file gốc từ thư mục khóa học trên laptop (File System Access API, Chrome/Edge).
// Không có gì được tải lên mạng.
(function () {
  const DB = 'ielts-climb-fs', STORE = 'h';
  function idb(mode, fn) {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => { const tx = r.result.transaction(STORE, mode); const q = fn(tx.objectStore(STORE)); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); };
      r.onerror = () => rej(r.error);
    });
  }
  const norm = s => s.normalize('NFC').replace(/[／]/g, '/').replace(/\s+/g, ' ').trim().toLowerCase();
  let root = null;
  const urlCache = new Map();

  const LocalFS = {
    supported: 'showDirectoryPicker' in window,
    get ready() { return !!root; },
    get rootName() { return root ? root.name : null; },
    async restore() {
      try { root = await idb('readonly', s => s.get('root')) || null; } catch { root = null; }
      return root;
    },
    async ensurePermission() {
      if (!root) return false;
      const o = { mode: 'read' };
      if ((await root.queryPermission(o)) === 'granted') return true;
      return (await root.requestPermission(o)) === 'granted';
    },
    async pick() {
      const h = await window.showDirectoryPicker({ id: 'ielts-prep', mode: 'read' });
      root = h; await idb('readwrite', s => s.put(h, 'root'));
      return h;
    },
    async forget() { root = null; await idb('readwrite', s => s.delete('root')); },

    // path: các đoạn đường dẫn tính từ thư mục khóa học, ví dụ ["1. IELTS NỀN TẢNG","Từ vựng cơ bản","Lesson 1 - Mở đầu","a.mp4"]
    async getFile(segments) {
      if (!root) throw new Error('Chưa chọn thư mục khóa học');
      if (!(await this.ensurePermission())) throw new Error('Chưa cấp quyền đọc thư mục');
      let dir = root;
      // Nếu người dùng chọn thẳng thư mục cấp con, bỏ qua các đoạn phía trên
      const idx = segments.findIndex(s => norm(s) === norm(root.name));
      if (idx >= 0) segments = segments.slice(idx + 1);
      for (let i = 0; i < segments.length; i++) {
        const want = norm(segments[i]); const last = i === segments.length - 1;
        let found = null;
        for (const nm of [segments[i], segments[i] + ' ']) { if (found) break; try { found = last ? await dir.getFileHandle(nm) : await dir.getDirectoryHandle(nm); } catch {} }
        if (!found) for await (const [name, h] of dir.entries()) { if (norm(name) === want && (h.kind === 'file') === last) { found = h; break; } }
        if (!found) throw new Error('Không tìm thấy: ' + segments.slice(0, i + 1).join(' / '));
        dir = found;
      }
      return dir.getFile();
    },
    async getDir(segments) {
      if (!root) throw new Error('Chưa chọn thư mục khóa học');
      if (!(await this.ensurePermission())) throw new Error('Chưa cấp quyền đọc thư mục');
      let dir = root;
      const idx = segments.findIndex(s => norm(s) === norm(root.name));
      if (idx >= 0) segments = segments.slice(idx + 1);
      for (const s of segments) {
        let found = null;
        for (const nm of [s, s + ' ']) { if (found) break; try { found = await dir.getDirectoryHandle(nm); } catch {} }
        if (!found) for await (const [name, h] of dir.entries()) { if (h.kind === 'directory' && norm(name) === norm(s)) { found = h; break; } }
        if (!found) throw new Error('Không tìm thấy thư mục: ' + s);
        dir = found;
      }
      return dir;
    },
    async list(segments) {
      const d = await this.getDir(segments); const out = [];
      for await (const [name, h] of d.entries()) if (h.kind === 'file') out.push(name);
      return out.sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    },
    async url(segments) {
      const k = segments.join('|');
      if (urlCache.has(k)) return urlCache.get(k);
      const f = await this.getFile(segments);
      const u = URL.createObjectURL(f); urlCache.set(k, u); return u;
    },
    async text(segments) { return (await this.getFile(segments)).text(); },
    async dataUrl(segments) {
      const f = await this.getFile(segments);
      return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
    },
  };
  window.LocalFS = LocalFS;
})();
