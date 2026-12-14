// Đọc file nghe, PDF, Word, ảnh từ thư mục Google Drive riêng của bạn (cần đăng nhập Google).
// Cùng cách dùng với LocalFS: url(segs), getFile(segs), text(segs), list(segs).
(function () {
  const seg = s => String(s).normalize('NFC').replace(/[／]/g, '/').replace(/\s+/g, ' ').trim().toLowerCase();
  const key = segs => segs.flatMap(s => String(s).split('/')).map(seg).filter(Boolean).join('/');
  const urlCache = new Map();
  let idx = null, idxSrc = null;
  function index() {
    const m = Store.driveMap();
    if (m !== idxSrc) { idxSrc = m; idx = new Map(Object.entries(m.__files || {})); }
    return idx;
  }
  function find(segs) {
    const parts = key(segs).split('/'), ix = index();
    for (let i = 0; i < parts.length; i++) { const k = parts.slice(i).join('/'); if (ix.has(k)) return ix.get(k).split('|')[0]; }
    return null;
  }
  async function fetchBlob(id) {
    let tok = await Store.driveToken();
    let r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: 'Bearer ' + tok } });
    if (r.status === 401 || r.status === 403) {
      tok = await Store.driveToken(true);
      r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: 'Bearer ' + tok } });
    }
    if (!r.ok) throw new Error('Không tải được file từ Drive (' + r.status + ')');
    return r.blob();
  }
  const DriveFS = {
    get ready() { return index().size > 0; },
    has(segs) { return !!find(segs); },
    id(segs) { return find(segs); },
    async getFile(segs) {
      if (!this.ready) throw new Error('Chưa quét thư mục Drive. Vào Cài đặt → 🔄 Quét lại thư mục Drive.');
      const id = find(segs); if (!id) throw new Error('Không thấy trên Drive: ' + segs.slice(-2).join(' / '));
      return fetchBlob(id);
    },
    async url(segs) {
      const id = find(segs); if (id && urlCache.has(id)) return urlCache.get(id);
      const b = await this.getFile(segs); const u = URL.createObjectURL(b); urlCache.set(id, u); return u;
    },
    async text(segs) { return (await this.getFile(segs)).text(); },
    async list(segs) {
      const parts = key(segs).split('/'), ix = index();
      for (let i = 0; i < parts.length; i++) {
        const pre = parts.slice(i).join('/') + '/'; const out = [];
        for (const [k, v] of ix) if (k.startsWith(pre) && !k.slice(pre.length).includes('/')) out.push(v.split('|').slice(1).join('|') || k.slice(pre.length));
        if (out.length) return out.sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
      }
      return [];
    },
    _key: key,
  };
  // FS: ưu tiên Drive (dùng được mọi máy), ổ máy chỉ là dự phòng
  const FS = {
    async url(segs) { if (DriveFS.has(segs)) return DriveFS.url(segs); if (LocalFS.ready) return LocalFS.url(segs); return DriveFS.url(segs); },
    async getFile(segs) { if (DriveFS.has(segs)) return DriveFS.getFile(segs); if (LocalFS.ready) return LocalFS.getFile(segs); return DriveFS.getFile(segs); },
    async text(segs) { return (await this.getFile(segs)).text(); },
    async list(segs) { const a = DriveFS.ready ? await DriveFS.list(segs) : []; if (a.length || !LocalFS.ready) return a; return LocalFS.list(segs); },
    get ready() { return DriveFS.ready || LocalFS.ready; },
  };
  window.DriveFS = DriveFS; window.FS = FS;
})();
