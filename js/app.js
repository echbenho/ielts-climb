(function () {
  const { esc, md } = Exercises;
  const C = window.CURRICULUM;
  const CI = window.CONTENT_INDEX || {};
  const $app = document.getElementById('app');
  const CONTENT_DIR = 'IELTS CLIMB content';

  // ---- Index ----
  const lessons = {}, courses = {}, order = [];
  C.levels.forEach((lv, li) => lv.courses.forEach(c => {
    c.level = lv; courses[c.id] = c;
    c.lessons.forEach((l, i) => { l.course = c; l.level = lv; l.idx = i; lessons[l.id] = l; order.push(l.id); });
  }));
  window.CURRICULUM_ROOT_FOR = l => l.level.folder;

  const SKILL = {
    reading: ['📖', 'bg-sky'], listening: ['🎧', 'bg-mint'], speaking: ['🗣️', 'bg-pink'], writing: ['✍️', 'bg-lav'],
    vocab: ['🧺', 'bg-peach'], grammar: ['🧩', 'bg-butter'], pronun: ['👄', 'bg-sage'], other: ['📦', 'bg-sky'],
  };
  const LEVEL_BG = ['bg-mint', 'bg-peach', 'bg-lav', 'bg-sky'];

  const status = id => (Store.getProgress(id) || {}).status;
  const courseStats = c => { const d = c.lessons.filter(l => status(l.id) === 'done').length; return { done: d, total: c.lessons.length, pct: c.lessons.length ? Math.round(100 * d / c.lessons.length) : 0 }; };
  const levelStats = lv => { let d = 0, t = 0; lv.courses.forEach(c => { const s = courseStats(c); d += s.done; t += s.total; }); return { done: d, total: t, pct: t ? Math.round(100 * d / t) : 0 }; };
  const bar = p => `<div class="bar"><i style="width:${p}%"></i></div>`;
  const hasContent = id => !!CI[id];

  // ---- Header ----
  function renderUser() {
    const box = document.getElementById('userBox');
    const u = Store.user;
    if (!Store.enabled) { box.innerHTML = `<span class="pill bg-butter" title="Tiến độ đang lưu trong trình duyệt này">Chế độ trên máy</span>`; return; }
    if (u) {
      const nW = Words.all().length;
      box.innerHTML = `<div class="acct"><button class="acct-btn" id="acBtn" aria-haspopup="true">${u.photoURL ? `<img class="avatar" src="${esc(u.photoURL)}" referrerpolicy="no-referrer">` : '<span class="avatar ph-av">🐱</span>'}<span class="caret">▾</span></button>
        <div class="acct-menu card" id="acMenu" hidden>
          <div class="acct-head">${u.photoURL ? `<img class="avatar" src="${esc(u.photoURL)}" referrerpolicy="no-referrer">` : ''}<div><b>${esc(u.displayName || 'Bạn')}</b><div class="muted" style="font-size:.85rem">${esc(u.email)}</div></div></div>
          <a href="#/stats">📈 Tiến độ</a><a href="#/words">📒 Sổ từ <span class="pill">${nW}</span></a><a href="#/settings">⚙️ Cài đặt${Gemini.ready ? '' : ' <span class="pill bg-pink">Gemini</span>'}</a>
          <button id="bOut">🚪 Đăng xuất</button></div></div>`;
      const btn = box.querySelector('#acBtn'), menu = box.querySelector('#acMenu');
      btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; };
      menu.onclick = e => { if (e.target.closest('a')) menu.hidden = true; };
      document.addEventListener('click', e => { if (!e.target.closest('.acct')) menu.hidden = true; });
      box.querySelector('#bOut').onclick = () => Store.signOut();
    } else {
      box.innerHTML = `<a class="btn sm" href="#/settings" title="Cài đặt">⚙️</a><button class="btn primary sm" id="bIn"><img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" width="16"> Đăng nhập Google</button>`;
      box.querySelector('#bIn').onclick = () => Store.signIn().catch(e => toast(e.message));
    }
  }

  // ---- Router ----
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [p, id] = h.split('/');
    document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === (p || 'home') || (a.dataset.nav === 'home' && (p === 'c' || p === 'l'))));
    window.scrollTo(0, 0);
    if (p === 'c' && courses[id]) return viewCourse(courses[id]);
    if (p === 'l' && lessons[id]) return viewLesson(lessons[id]);
    if (p === 'stats') return viewStats();
    if (p === 'settings') return viewSettings();
    if (p === 'words') return viewWords(id);
    return viewHome();
  }

  async function runScan(msgEl) {
    const map = await scanDrive(m => { if (msgEl) msgEl.textContent = m; });
    await Store.saveDriveMap(map); return map;
  }
  function folderBanner() {
    if (!Store.user) return `<div class="card bg-butter mb row"><div style="flex:1"><b>Đăng nhập Google</b> để mở video, file nghe và tài liệu từ Drive của bạn, trên máy nào cũng được.</div><button class="btn primary" data-signin>Đăng nhập Google</button></div>`;
    if (!DriveFS.ready) return `<div class="card bg-butter mb row"><div style="flex:1"><b>Quét thư mục Drive một lần</b> để web tìm thấy video và tài liệu. <span class="muted" data-scanmsg></span></div><button class="btn primary" data-scan>🔄 Quét Drive</button></div>`;
    return '';
  }

  function bindBanner(root) {
    root.querySelectorAll('[data-signin]').forEach(b => b.onclick = () => Store.signIn().catch(e => toast(e.message)));
    root.querySelectorAll('[data-scan]').forEach(b => b.onclick = async () => {
      b.disabled = true; const m = root.querySelector('[data-scanmsg]');
      try { const map = await runScan(m); toast(`Đã nối ${Object.keys(map.__files).length} file từ Drive`); route(); } catch (e) { toast(e.message); if (m) m.textContent = '⚠ ' + e.message; b.disabled = false; }
    });
  }

  // ---- Home ----
  let curLevel = Store.setting('level') ?? 0;
  function viewHome() {
    const last = Store.lastLesson(); const ll = last && lessons[last.id];
    const allDone = Object.values(Store.allProgress()).filter(p => p.status === 'done').length;
    const name = Store.user ? (Store.user.displayName || '').split(' ').slice(-1)[0] : '';
    $app.innerHTML = `
      <section class="hero">
        <div class="card bg-mint">
          <h1>Chào${name ? ' ' + esc(name) : ''}! Leo tiếp <span>IELTS</span> nào 🏔️</h1>
          <p class="muted" style="font-weight:700;margin:0 0 14px">Bạn đã chinh phục <b>${allDone}</b> / ${order.length} bài học.</p>
          ${bar(Math.round(100 * allDone / order.length))}
          <div class="row mt">${ll ? `<a class="btn butter" href="#/l/${ll.id}">▶ Học tiếp: ${esc(ll.title)}</a>` : `<a class="btn butter" href="#/c/${C.levels[0].courses[0].id}">▶ Bắt đầu từ Nền tảng</a>`}</div>
        </div>
        <div class="card hero-cat"><img src="assets/logo.svg" alt="IELTS CLIMB"></div>
      </section>
      ${folderBanner()}
      <div class="tabs">${C.levels.map((lv, i) => { const s = levelStats(lv); return `<button class="tab ${LEVEL_BG[i]} ${i == curLevel ? 'active' : ''}" data-lv="${i}">${i + 1}. ${esc(lv.title)} <span class="pill">${s.pct}%</span></button>`; }).join('')}</div>
      <div class="grid g3">${C.levels[curLevel].courses.map(c => {
        const s = courseStats(c), [ico, bg] = SKILL[c.skill] || SKILL.other, nEx = c.lessons.filter(l => hasContent(l.id)).length;
        return `<a class="card course" href="#/c/${c.id}"><div class="row"><div class="ico ${bg}">${ico}</div><div style="flex:1"><h3 style="margin:0">${esc(c.title)}</h3><span class="muted" style="font-weight:700">${c.lessons.length} bài · ${s.done} xong</span></div></div>${bar(s.pct)}${nEx ? `<span class="pill bg-mint">✍ ${nEx} bài có câu hỏi tương tác</span>` : ''}</a>`;
      }).join('')}</div>`;
    $app.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { curLevel = +b.dataset.lv; Store.setting('level', curLevel); viewHome(); });
    bindBanner($app);
  }

  // ---- Course ----
  function viewCourse(c) {
    const s = courseStats(c), [ico, bg] = SKILL[c.skill] || SKILL.other;
    $app.innerHTML = `<div class="crumbs"><a href="#/">🏔 Lộ trình</a> › ${esc(c.level.title)}</div>
      <div class="card ${bg} mb row"><div class="ico" style="width:64px;height:64px;font-size:2rem;border:var(--bw) solid var(--ink);border-radius:16px;display:grid;place-items:center;background:#fff">${ico}</div>
        <div style="flex:1"><h2 style="margin:0">${esc(c.title)}</h2><div class="muted" style="font-weight:700">${s.done}/${s.total} bài hoàn thành</div>${bar(s.pct)}</div></div>
      <div class="path">${c.lessons.map((l, i) => {
        const st = status(l.id); const p = Store.getProgress(l.id) || {};
        return `<a class="card step ${st || ''}" href="#/l/${l.id}"><div class="dot">${st === 'done' ? '✓' : i + 1}</div><div><b>${esc(l.title)}</b>${p.total ? `<div class="muted" style="font-size:.9rem">Điểm: ${p.score}/${p.total}</div>` : ''}</div>
          <div class="meta">${l.videos.length ? `<span class="pill bg-sky">🎬 ${l.videos.length}</span>` : ''}${l.docs.length ? `<span class="pill bg-butter">📄 ${l.docs.length}</span>` : ''}${hasContent(l.id) ? `<span class="pill bg-mint">✍ làm bài</span>` : ''}</div></a>`;
      }).join('')}</div>`;
  }

  // ---- Lesson ----
  async function viewLesson(l) {
    const c = l.course, prev = c.lessons[l.idx - 1], next = c.lessons[l.idx + 1];
    const base = [l.level.folder, ...l.dir.split('/')];
    const p = Store.getProgress(l.id) || {};
    if (!p.status) Store.saveProgress(l.id, { status: 'doing' }); else Store.saveProgress(l.id, {});
    $app.innerHTML = `<div class="crumbs"><a href="#/">🏔 Lộ trình</a> › <a href="#/c/${c.id}">${esc(c.title)}</a></div>
      <div class="row mb"><h2 style="margin:0;flex:1">${esc(l.title)}</h2>
        ${prev ? `<a class="btn sm" href="#/l/${prev.id}">‹ Bài trước</a>` : ''}${next ? `<a class="btn sm" href="#/l/${next.id}">Bài sau ›</a>` : ''}</div>
      ${folderBanner()}
      <div class="lesson">
        <div class="sticky">
          <div class="card">
            ${l.videos.length ? `<div class="video-box" id="vbox"><div class="ph">🎬 Chọn video bên dưới</div></div>
              <div class="chips">${l.videos.map((v, i) => `<span class="chip" data-v="${i}">${esc(v.name.split('/').pop().replace(/\.\w+$/, ''))}</span>`).join('')}</div>
              <div class="row" style="justify-content:space-between"><label class="row" style="font-weight:700"><input type="checkbox" id="vdone" ${p.videoDone ? 'checked' : ''}> Đã xem xong video</label></div>` : `<div class="muted" style="font-weight:700">Bài này không có video.</div>`}
            ${l.audios.length ? `<h4 class="mt">🎧 File nghe</h4><div class="files">${l.audios.map((a, i) => `<button class="file" data-a="${i}">🎧 ${esc(a.name)}</button>`).join('')}</div><audio id="aplayer" controls style="width:100%;margin-top:8px" hidden></audio>` : ''}
            ${l.docs.length || l.listDir ? `<h4 class="mt">📄 File gốc của bài</h4><div class="files" id="docs">${l.docs.map((d, i) => `<button class="file" data-d="${i}">${/\.pdf$/i.test(d.name) ? '📕' : /\.docx?$/i.test(d.name) ? '📘' : '🖼️'} ${esc(d.name)}</button>`).join('')}</div><div id="viewer"></div>` : ''}
          </div>
        </div>
        <div>
          <div id="ex"><div class="card empty"><img src="assets/logo.svg"><p>Đang tải bài tập…</p></div></div>
          <div class="card mt row bg-sage"><div style="flex:1;font-weight:700">${status(l.id) === 'done' ? '🎉 Bạn đã hoàn thành bài này' : 'Xong bài rồi thì đánh dấu để leo tiếp nhé!'}</div>
            <button class="btn primary" id="bDone">${status(l.id) === 'done' ? '↺ Đánh dấu chưa xong' : '✓ Hoàn thành bài'}</button>
            ${next ? `<a class="btn butter" href="#/l/${next.id}">Bài sau ›</a>` : ''}</div>
        </div>
      </div>`;
    bindBanner($app);

    // video
    const vbox = $app.querySelector('#vbox');
    $app.querySelectorAll('[data-v]').forEach(ch => ch.onclick = async () => {
      $app.querySelectorAll('[data-v]').forEach(x => x.classList.remove('active')); ch.classList.add('active');
      const v = l.videos[+ch.dataset.v];
      const did = Store.driveMap()[l.id + '|' + v.name] || v.drive;
      if (did) vbox.innerHTML = `<iframe src="https://drive.google.com/file/d/${did}/preview" allow="autoplay; fullscreen" allowfullscreen style="width:100%;height:100%;border:0"></iframe>`;
      else vbox.innerHTML = `<div class="ph">⚠ Chưa tìm thấy video này trên Drive.<br><span class="muted">Vào Cài đặt → 🔄 Quét lại thư mục Drive.</span></div>`;
    });
    if (l.videos.length) $app.querySelector('[data-v]').click();
    const vd = $app.querySelector('#vdone'); if (vd) vd.onchange = () => Store.saveProgress(l.id, { videoDone: vd.checked });

    // audio
    const ap = $app.querySelector('#aplayer');
    $app.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      try { ap.src = await FS.url([...base, ...l.audios[+b.dataset.a].name.split('/')]); ap.hidden = false; ap.play(); } catch (e) { toast(e.message); }
    });

    // docs
    const viewer = $app.querySelector('#viewer');
    const openDoc = async (segs, name) => {
      try {
        viewer.innerHTML = `<div class="viewer"><div style="padding:12px" class="muted">Đang mở…</div></div>`;
        const u = /\.docx$/i.test(name) ? '' : await FS.url(segs);
        if (/\.pdf$/i.test(name)) viewer.innerHTML = `<div class="viewer"><iframe src="${u}"></iframe></div>`;
        else if (/\.(png|jpe?g|gif|webp)$/i.test(name)) viewer.innerHTML = `<div class="viewer"><img src="${u}"></div>`;
        else if (/\.docx$/i.test(name)) {
          await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js');
          const buf = await (await FS.getFile(segs)).arrayBuffer();
          const r = await mammoth.convertToHtml({ arrayBuffer: buf });
          viewer.innerHTML = `<div class="viewer" style="padding:16px;max-height:70vh;overflow:auto">${r.value}</div>`;
        } else viewer.innerHTML = `<div class="viewer" style="padding:12px"><a class="btn" href="${u}" download="${esc(name)}">⬇ Tải ${esc(name)}</a></div>`;
      } catch (e) { viewer.innerHTML = `<div class="viewer" style="padding:12px">⚠ ${esc(e.message)}</div>`; }
    };
    $app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const d = l.docs[+b.dataset.d]; openDoc([...base, ...d.name.split('/')], d.name); });
    if (l.listDir && FS.ready) {
      try {
        const names = await FS.list(base);
        const box = $app.querySelector('#docs');
        box.innerHTML = names.map(n => `<button class="file" data-n="${esc(n)}">🖼️ ${esc(n)}</button>`).join('');
        box.querySelectorAll('[data-n]').forEach(b => b.onclick = () => openDoc([...base, b.dataset.n], b.dataset.n));
      } catch (e) { toast(e.message); }
    }

    // done button
    $app.querySelector('#bDone').onclick = async () => {
      const done = status(l.id) === 'done';
      await Store.saveProgress(l.id, { status: done ? 'doing' : 'done' });
      if (!done) toast('🎉 Thêm một bước lên đỉnh!');
      viewLesson(l);
    };

    // exercises
    const exBox = $app.querySelector('#ex');
    const content = await loadContent(l);
    if (content) {
      exBox.innerHTML = '';
      Exercises.render(exBox, content, l);
      Words.applyHighlights(exBox, l.id);
    } else {
      exBox.innerHTML = `<div class="card empty"><img src="assets/logo.svg"><h3>Bài tập tương tác đang được chuẩn bị</h3>
        <p class="muted">Trong lúc chờ, bạn mở <b>file gốc</b> ở cột bên trái để làm nhé.</p>
</div>`;
    }
  }

  const contentCache = {}, bundleCache = {};
  async function loadContent(l) {
    if (contentCache[l.id]) return contentCache[l.id];
    let c = null;
    if (Store.user) c = await Store.getContentRemote(l.id);
    if (!c && Store.user) { try { const t = DriveFS.has([CONTENT_DIR, l.id + '.json']) ? await DriveFS.text([CONTENT_DIR, l.id + '.json']) : await DriveFS.textByName(l.id + '.json'); if (t) c = JSON.parse(t); } catch (e) { console.warn(e); } }
    if (!c && Store.user) {
      // Bài tập gom theo khóa: course-<id>.json = { lessonId: {sets:[...]}, ... }
      const name = 'course-' + l.course.id + '.json';
      try {
        if (!bundleCache[name]) bundleCache[name] = (DriveFS.has([CONTENT_DIR, name]) ? DriveFS.text([CONTENT_DIR, name]) : DriveFS.textByName(name)).then(t => t ? JSON.parse(t) : {});
        c = (await bundleCache[name])[l.id] || null;
      } catch (e) { console.warn(e); delete bundleCache[name]; }
    }
    if (!c && location.protocol.startsWith('http')) { try { const r = await fetch('content/' + l.id + '.json'); if (r.ok) c = await r.json(); } catch {} }
    if (c) contentCache[l.id] = c;
    return c;
  }

  function loadScript(src) {
    return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Không tải được ' + src)); document.head.append(s); });
  }

  // ---- Stats ----
  function viewStats() {
    const prog = Store.allProgress();
    const recent = Object.entries(prog).filter(([id]) => lessons[id]).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)).slice(0, 12);
    $app.innerHTML = `<h2>📈 Tiến độ leo núi</h2>
      <div class="grid g2">${C.levels.map((lv, i) => { const s = levelStats(lv); return `<div class="card ${LEVEL_BG[i]}"><h3>${i + 1}. ${esc(lv.title)}</h3><b>${s.done}/${s.total} bài · ${s.pct}%</b>${bar(s.pct)}
        <div class="mt">${lv.courses.map(c => { const cs = courseStats(c); return `<div class="row" style="justify-content:space-between;font-weight:700;font-size:.92rem"><a href="#/c/${c.id}">${esc(c.title)}</a><span>${cs.done}/${cs.total}</span></div>`; }).join('')}</div></div>`; }).join('')}</div>
      <h3 class="mt">🕒 Học gần đây</h3>
      <div class="path">${recent.map(([id, p]) => `<a class="card step ${p.status || ''}" href="#/l/${id}"><div class="dot">${p.status === 'done' ? '✓' : '…'}</div><div><b>${esc(lessons[id].title)}</b><div class="muted" style="font-size:.88rem">${esc(lessons[id].course.title)} · ${new Date(p.updatedAt).toLocaleString('vi-VN')}</div></div><div class="meta">${p.total ? `<span class="pill">${p.score}/${p.total}</span>` : ''}</div></a>`).join('') || '<p class="muted">Chưa có bài nào.</p>'}</div>`;
  }

  // ---- Settings ----
  function viewSettings() {
    const key = Store.setting('geminiKey') || '';
    const u = Store.user;
    const fileCount = Object.keys(Store.driveMap().__files || {}).length;
    const vids = (() => { let n = 0, t = 0; Object.values(lessons).forEach(l => l.videos.forEach(v => { t++; if (v.drive || Store.driveMap()[l.id + '|' + v.name]) n++; })); return [n, t]; })();
    const cur = Store.setting('geminiModel') || 'auto';
    $app.innerHTML = `<div class="settings">
      <div class="card profile">
        ${u && u.photoURL ? `<img class="avatar lg" src="${esc(u.photoURL)}" referrerpolicy="no-referrer">` : '<div class="avatar lg ph-av">🐱</div>'}
        <div style="flex:1"><h2 style="margin:0">${esc(u ? (u.displayName || 'Bạn') : 'Chưa đăng nhập')}</h2>
          <div class="muted">${u ? esc(u.email) + ' · Tiến độ, Sổ từ tự đồng bộ' : 'Đăng nhập Google để lưu tiến độ và mở tài liệu từ Drive'}</div></div>
        ${u ? '<button class="btn sm" id="sOut">Đăng xuất</button>' : '<button class="btn primary" data-signin>Đăng nhập Google</button>'}
      </div>

      <section class="card set">
        <div class="set-h"><span class="set-ic bg-sky">🐱</span><div><h3>Trợ lý AI Gemini</h3><div class="muted">Chấm Speaking & Writing, tra nghĩa theo ngữ cảnh</div></div>
          <span class="pill ${key ? 'bg-mint' : 'bg-pink'}" id="gBadge">${key ? 'Đã kết nối' : 'Chưa kết nối'}</span></div>
        ${key ? '' : `<ol class="steps">
          <li>Mở <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener"><b>aistudio.google.com/apikey</b></a> (đăng nhập bằng Gmail của bạn).</li>
          <li>Bấm <b>Create API key</b> → chọn project <b>ielts-climb</b> (hoặc tạo mới) → bấm <b>Copy</b>.</li>
          <li>Dán vào ô dưới và bấm <b>Lưu</b>. Miễn phí, không cần thẻ.</li></ol>`}
        <div class="row"><input type="password" id="gk" placeholder="Dán Gemini API key (AIza…)" value="${esc(key)}" style="flex:1;min-width:220px"><button class="btn primary" id="gSave">Lưu</button></div>
        <div class="row mt"><label style="font-weight:800">Model</label><select id="gm" style="flex:1;min-width:220px"><option value="auto">⚡ Tự động: mạnh & mới nhất (khuyên dùng)</option>${cur !== 'auto' ? `<option selected>${esc(cur)}</option>` : ''}</select></div>
        <p class="muted" id="gMsg" style="margin-bottom:0">${key ? 'Đang kiểm tra key…' : ''}</p>
      </section>

      <section class="card set">
        <div class="set-h"><span class="set-ic bg-lav">☁️</span><div><h3>Thư mục Google Drive</h3><div class="muted">Video, file nghe, tài liệu và bài tập lấy từ Drive của bạn</div></div></div>
        <div class="stats3"><div><b>${vids[0]}/${vids[1]}</b><span>video</span></div><div><b>${fileCount}</b><span>file đã nối</span></div></div>
        <p class="muted" id="dMsg">Thêm file mới vào Drive thì bấm quét lại.</p>
        ${u ? '<button class="btn" id="dSync">🔄 Quét lại thư mục Drive</button>' : ''}
      </section>

      <section class="card set">
        <div class="set-h"><span class="set-ic bg-peach">💾</span><div><h3>Sao lưu tiến độ</h3><div class="muted">Xuất ra file để giữ riêng, hoặc nhập lại</div></div></div>
        <div class="row"><button class="btn" id="exp">⬇ Xuất file</button><label class="btn">⬆ Nhập file<input type="file" id="imp" accept=".json" hidden></label></div>
      </section>
    </div>`;
    bindBanner($app);
    const so = $app.querySelector('#sOut'); if (so) so.onclick = () => Store.signOut();
    const gm = $app.querySelector('#gm'), gMsg = $app.querySelector('#gMsg');
    const fill = async k => {
      try {
        const ms = Gemini.rank(await Gemini.listModels(k)); Store.setting('geminiModels', ms);
        const sel = Store.setting('geminiModel') || 'auto';
        gm.innerHTML = `<option value="auto">⚡ Tự động: mạnh & mới nhất (${esc(ms[0])})</option>` + ms.map(m => `<option ${m === sel ? 'selected' : ''}>${esc(m)}</option>`).join('');
        gMsg.innerHTML = `✅ Key hoạt động · ${ms.length} model. Hết hạn mức miễn phí của model mạnh nhất thì web tự chuyển sang model kế tiếp.`;
        const b = $app.querySelector('#gBadge'); b.textContent = 'Đã kết nối'; b.className = 'pill bg-mint';
      } catch (e) { gMsg.textContent = '⚠ ' + e.message; }
    };
    if (key) fill(key);
    $app.querySelector('#gSave').onclick = () => { const k = $app.querySelector('#gk').value.trim(); Store.setting('geminiKey', k); if (k) { toast('Đã lưu key'); fill(k); } };
    gm.onchange = () => Store.setting('geminiModel', gm.value === 'auto' ? null : gm.value);
    $app.querySelector('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ progress: Store.allProgress(), words: Store.meta('words'), highlights: Store.meta('highlights') }, null, 1)], { type: 'application/json' })); a.download = 'ielts-climb-sao-luu.json'; a.click(); };
    $app.querySelector('#imp').onchange = async e => { const f = e.target.files[0]; if (!f) return; const d = JSON.parse(await f.text()); const pr = d.progress || d; for (const [k, v] of Object.entries(pr)) await Store.saveProgress(k, v); if (d.words) await Store.setMeta('words', Object.assign(Store.meta('words'), d.words)); toast('Đã nhập sao lưu'); };
    const ds = $app.querySelector('#dSync');
    if (ds) ds.onclick = async () => {
      const msg = $app.querySelector('#dMsg'); ds.disabled = true;
      try { const map = await scanDrive(m => msg.textContent = m); await Store.saveDriveMap(map); msg.textContent = `Xong: nối được ${Object.keys(map).length - 1} video và ${Object.keys(map.__files).length} file.`; }
      catch (e) { msg.textContent = '⚠ ' + e.message; }
      ds.disabled = false;
    };
  }

  // ---- Sổ từ ----
  function viewWords(mode) {
    const all = Words.all();
    if (mode === 'review') return viewReview(all);
    $app.innerHTML = `<div class="row" style="justify-content:space-between"><h2>📒 Sổ từ <span class="pill bg-butter">${all.length}</span></h2>
        <div class="row"><input type="text" id="wq" placeholder="Tìm từ…" style="min-width:200px">${all.length ? '<a class="btn primary" href="#/words/review">🃏 Ôn tập thẻ</a>' : ''}</div></div>
      ${all.length ? '' : `<div class="card empty"><img src="assets/logo.svg"><h3>Sổ từ còn trống</h3><p class="muted">Khi làm bài, <b>bôi đen</b> một từ rồi chọn <b>⭐ Lưu từ</b> hoặc <b>📖 Tra nghĩa</b>.</p></div>`}
      <div class="grid g3" id="wl"></div>`;
    const wl = $app.querySelector('#wl');
    const draw = q => {
      const list = all.filter(w => !q || (w.word + ' ' + w.meaning_vi).toLowerCase().includes(q.toLowerCase()));
      wl.innerHTML = list.map(w => `<div class="card word ${['', 'bg-sage', 'bg-mint', 'bg-sky', 'bg-lav', 'bg-butter'][w.box || 0]}">
        <div class="row" style="justify-content:space-between;align-items:flex-start"><div><h3 style="margin:0">${esc(w.word)} <button class="btn sm" data-say="${esc(w.word)}">🔊</button></h3>
          <div class="muted">${esc(w.ipa || '')} ${w.pos ? `<i>· ${esc(w.pos)}</i>` : ''}</div></div><button class="btn sm" data-del="${esc(w.word)}" title="Xóa">🗑</button></div>
        <p class="mean">${esc(w.meaning_vi || '')}</p>
        ${w.context ? `<p class="ctx">“${esc(w.context)}”</p>` : ''}
        ${w.lesson && lessons[w.lesson] ? `<a class="muted" style="font-size:.85rem" href="#/l/${w.lesson}">↪ ${esc(lessons[w.lesson].course.title)} · ${esc(lessons[w.lesson].title)}</a>` : ''}
      </div>`).join('');
      wl.querySelectorAll('[data-say]').forEach(b => b.onclick = () => Words.speak(b.dataset.say));
      wl.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await Words.remove(b.dataset.del); viewWords(); });
    };
    draw('');
    const wq = $app.querySelector('#wq'); if (wq) wq.oninput = () => draw(wq.value);
  }
  function viewReview(all) {
    const deck = [...all].sort((a, b) => (a.box || 0) - (b.box || 0) || (a.seen || 0) - (b.seen || 0)).slice(0, 20);
    let i = 0, flipped = false;
    const draw = () => {
      if (i >= deck.length) { $app.innerHTML = `<div class="card empty"><img src="assets/logo.svg"><h3>Xong lượt ôn ${deck.length} từ 🎉</h3><div class="row" style="justify-content:center"><a class="btn primary" href="#/words">Về Sổ từ</a><button class="btn" id="again">Ôn tiếp</button></div></div>`; $app.querySelector('#again').onclick = () => viewReview(Words.all()); return; }
      const w = deck[i];
      $app.innerHTML = `<div class="row" style="justify-content:space-between"><a href="#/words" class="muted">‹ Sổ từ</a><span class="pill">${i + 1}/${deck.length}</span></div>
        <div class="flash card ${flipped ? 'bg-mint' : 'bg-butter'}" id="fc">
          ${flipped ? `<h2>${esc(w.meaning_vi || '')}</h2><div class="muted">${esc(w.word)} ${esc(w.ipa || '')}</div>${w.context ? `<p class="ctx">“${esc(w.context)}”</p>` : ''}` : `<h1>${esc(w.word)}</h1><div class="muted">${esc(w.ipa || '')}</div><p class="muted">Bấm để lật thẻ</p>`}
        </div>
        <div class="row" style="justify-content:center">${flipped ? '<button class="btn pink" id="no">😵 Chưa nhớ</button><button class="btn primary" id="ok">😎 Đã nhớ</button>' : `<button class="btn" id="say">🔊 Nghe</button><button class="btn butter" id="flip">Lật thẻ</button>`}</div>`;
      const fl = () => { flipped = true; draw(); };
      $app.querySelector('#fc').onclick = () => { if (!flipped) fl(); };
      const b = id => $app.querySelector(id);
      if (b('#flip')) b('#flip').onclick = fl;
      if (b('#say')) b('#say').onclick = () => Words.speak(w.word);
      if (b('#ok')) b('#ok').onclick = async () => { await Words.review(w.word, true); i++; flipped = false; draw(); };
      if (b('#no')) b('#no').onclick = async () => { await Words.review(w.word, false); i++; flipped = false; draw(); };
      if (!flipped) Words.speak(w.word);
    };
    draw();
  }

  // Quét thư mục Drive, ghép video theo đường dẫn (hoặc dung lượng file)
  async function scanDrive(log) {
    let tok = await Store.driveToken(), retried = false;
    const norm = x => DriveFS._key([x]);
    const files = [], all = {}; const queue = [[window.DRIVE_ROOT_FOLDER, '']]; let nf = 0;
    while (queue.length) {
      const [id, path] = queue.shift(); let page = '';
      do {
        const q = encodeURIComponent(`'${id}' in parents and trashed=false`);
        const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&fields=nextPageToken,files(id,name,mimeType,size)${page ? '&pageToken=' + page : ''}`, { headers: { Authorization: 'Bearer ' + tok } });
        const j = await r.json();
        if (r.status === 403 && /scope/i.test(j.error?.message || '') && !retried) {
          retried = true; log && log('Cần cấp quyền xem Drive: hãy TICK ô quyền Drive trong cửa sổ Google…');
          tok = await Store.driveToken(true); queue.unshift([id, path]); break;
        }
        if (!r.ok) throw new Error(/scope/i.test(j.error?.message || '') ? 'Chưa được cấp quyền xem Drive. Bấm quét lại và nhớ tick ô "Xem siêu dữ liệu tệp Google Drive".' : (j.error?.message || 'Lỗi Drive'));
        for (const f of j.files) {
          const p = path ? path + '/' + f.name : f.name;
          if (f.mimeType === 'application/vnd.google-apps.folder') queue.push([f.id, p]);
          else { all[DriveFS._key([p])] = f.id + '|' + f.name; if (/^video\//.test(f.mimeType) || /\.(mp4|webm|mkv|mov)$/i.test(f.name)) files.push({ id: f.id, p: norm(p), size: +f.size || 0 }); }
        }
        page = j.nextPageToken; nf++; log && log(`Đang quét… ${nf} thư mục, ${files.length} video`);
      } while (page);
    }
    const byPath = new Map(files.map(f => [f.p, f])), bySize = new Map();
    files.forEach(f => bySize.set(f.size, (bySize.get(f.size) || []).concat(f)));
    const map = {};
    Object.values(lessons).forEach(l => l.videos.forEach(v => {
      const p = norm([l.level.folder, l.dir, v.name].join('/'));
      let f = byPath.get(p) || [...byPath.entries()].find(([k]) => k.endsWith(norm([l.dir, v.name].join('/'))))?.[1];
      if (!f) { const c = bySize.get(v.size) || []; if (c.length === 1) f = c[0]; }
      if (f) map[l.id + '|' + v.name] = f.id;
    }));
    map.__files = all;
    return map;
  }

  // ---- Boot ----
  Store.onChange(() => { renderUser(); route(); });
  window.addEventListener('hashchange', route);
  (async () => { await Store.init(); renderUser(); if (!Store.enabled) route(); })();
})();
