// Lưu tiến độ: Firestore (khi đã đăng nhập Google) hoặc localStorage (chế độ trên máy).
(function () {
  const LS = 'ielts-climb:';
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(LS + k)) ?? d; } catch { return d; } };
  const lsSet = (k, v) => localStorage.setItem(LS + k, JSON.stringify(v));

  const cfg = window.FIREBASE_CONFIG || {};
  const hasFb = !!(cfg.apiKey && window.firebase);
  let db = null, auth = null, user = null;
  const listeners = [];
  let progress = lsGet('progress', {});

  const Store = {
    enabled: hasFb,
    get user() { return user; },
    onChange(fn) { listeners.push(fn); },
    _emit() { listeners.forEach(f => f(user)); },

    async init() {
      if (!hasFb) { this._emit(); return; }
      firebase.initializeApp(cfg);
      auth = firebase.auth(); db = firebase.firestore();
      try { db.enablePersistence({ synchronizeTabs: true }); } catch (e) {}
      auth.onAuthStateChanged(async u => {
        user = u;
        if (u) { await this._pullProgress(); await this.pullDriveMap(); await this._pullMeta('words'); await this._pullMeta('highlights'); }
        this._emit();
      });
    },
    async signIn() {
      if (!hasFb) { toast('Chưa cấu hình Firebase. Xem Cài đặt.'); return; }
      const p = new firebase.auth.GoogleAuthProvider();
      p.addScope('https://www.googleapis.com/auth/drive.readonly');
      const r = await auth.signInWithPopup(p);
      if (r.credential && r.credential.accessToken) sessionStorage.setItem('gtoken', JSON.stringify({ t: r.credential.accessToken, at: Date.now() }));
    },
    // Token đọc danh sách file Drive (hết hạn sau ~1 giờ thì hỏi lại)
    async driveToken(force) {
      if (force) sessionStorage.removeItem('gtoken');
      try { const g = JSON.parse(sessionStorage.getItem('gtoken')); if (g && Date.now() - g.at < 50 * 60e3) return g.t; } catch {}
      if (!hasFb || !auth.currentUser) throw new Error('Cần đăng nhập Google trước');
      const p = new firebase.auth.GoogleAuthProvider();
      p.addScope('https://www.googleapis.com/auth/drive.readonly');
      p.setCustomParameters({ prompt: 'consent' });
      const r = await auth.currentUser.reauthenticateWithPopup(p);
      sessionStorage.setItem('gtoken', JSON.stringify({ t: r.credential.accessToken, at: Date.now() }));
      return r.credential.accessToken;
    },
    async saveDriveMap(map) {
      lsSet('driveMap', map);
      if (user && db) await db.collection('users').doc(user.uid).collection('meta').doc('drive').set({ json: JSON.stringify(map), at: Date.now() });
    },
    driveMap() { return lsGet('driveMap', {}); },
    async pullDriveMap() {
      if (!user || !db) return;
      try { const d = await db.collection('users').doc(user.uid).collection('meta').doc('drive').get(); if (d.exists) lsSet('driveMap', JSON.parse(d.data().json)); } catch {}
    },
    async signOut() { if (auth) await auth.signOut(); },

    async _pullProgress() {
      const snap = await db.collection('users').doc(user.uid).collection('progress').get();
      const remote = {};
      snap.forEach(d => remote[d.id] = d.data());
      // Gộp: giữ bản cập nhật mới hơn
      const local = lsGet('progress', {});
      for (const [k, v] of Object.entries(local)) {
        if (!remote[k] || (v.updatedAt || 0) > (remote[k].updatedAt || 0)) {
          remote[k] = v;
          db.collection('users').doc(user.uid).collection('progress').doc(k).set(v);
        }
      }
      progress = remote; lsSet('progress', progress);
    },

    getProgress(id) { return progress[id] || null; },
    allProgress() { return progress; },
    async saveProgress(id, patch) {
      const v = Object.assign({}, progress[id] || {}, patch, { updatedAt: Date.now() });
      progress[id] = v; lsSet('progress', progress);
      lsSet('last', { id, at: Date.now() });
      if (user && db) await db.collection('users').doc(user.uid).collection('progress').doc(id).set(v, { merge: true });
      return v;
    },
    lastLesson() { return lsGet('last', null); },

    // Bài nộp Writing/Speaking + nhận xét AI
    async saveSubmission(lessonId, qid, data) {
      const key = `sub:${lessonId}:${qid}`;
      const list = lsGet(key, []); list.unshift(Object.assign({ at: Date.now() }, data)); lsSet(key, list.slice(0, 10));
      if (user && db) await db.collection('users').doc(user.uid).collection('submissions').add(Object.assign({ lessonId, qid, at: Date.now() }, data));
    },
    submissions(lessonId, qid) { return lsGet(`sub:${lessonId}:${qid}`, []); },

    // Nội dung bài tập (chỉ chủ tài khoản đọc được, theo firestore.rules)
    async getContentRemote(lessonId) {
      if (!user || !db) return null;
      try { const d = await db.collection('content').doc(lessonId).get(); return d.exists ? JSON.parse(d.data().json) : null; }
      catch (e) { console.warn('content', e); return null; }
    },
    async putContentRemote(lessonId, obj) {
      if (!user || !db) throw new Error('Cần đăng nhập Google');
      await db.collection('content').doc(lessonId).set({ json: JSON.stringify(obj), updatedAt: Date.now() });
    },

    // Sổ từ & đánh dấu: lưu máy + đồng bộ tài khoản
    meta(name) { return lsGet('meta:' + name, {}); },
    async setMeta(name, obj) {
      lsSet('meta:' + name, obj);
      if (user && db) { try { await db.collection('users').doc(user.uid).collection('meta').doc(name).set({ json: JSON.stringify(obj), at: Date.now() }); } catch (e) { console.warn(e); } }
    },
    async _pullMeta(name) {
      try {
        const d = await db.collection('users').doc(user.uid).collection('meta').doc(name).get();
        const local = lsGet('meta:' + name, {});
        const remote = d.exists ? JSON.parse(d.data().json) : {};
        const merged = Object.assign({}, remote, local);
        lsSet('meta:' + name, merged);
        if (Object.keys(local).some(k => !(k in remote))) this.setMeta(name, merged);
      } catch (e) { console.warn(e); }
    },

    // Cài đặt (Gemini key...) chỉ lưu trên máy này
    setting(k, v) { if (v === undefined) return lsGet('set:' + k, null); lsSet('set:' + k, v); },
  };
  window.Store = Store;
  window.toast = function (msg, ms = 2600) {
    const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, ms);
  };
})();
