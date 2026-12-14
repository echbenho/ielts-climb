(function () {
  const { esc, md } = Exercises;
  const C = window.CURRICULUM;
  const CI = window.CONTENT_INDEX || {};
  const $app = document.getElementById('app');
  const WEB_DIR = 'IELTS CLIMB WEB';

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
      box.innerHTML = `<span class="muted" style="font-weight:700">${esc(u.displayName || u.email)}</span>${u.photoURL ? `<img class="avatar" src="${esc(u.photoURL)}" referrerpolicy="no-referrer">` : ''}<button class="btn sm" id="bOut">Đăng xuất</button>`;
      box.querySelector('#bOut').onclick = () => Store.signOut();
    } else {
      box.innerHTML = `<button class="btn primary sm" id="bIn"><img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" width="16"> Đăng nhập Google</button>`;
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

  function bindPick(root) {
    root.querySelectorAll('[data-signin]').forEach(b => b.onclick = () => Store.signIn().catch(e => toast(e.message)));
    root.querySelectorAll('[data-scan]').forEach(b => b.onclick = async () => {
      b.disabled = true; const m = root.querySelector('[data-scanmsg]');
      try { const map = await runScan(m); toast(`Đã nối ${Object.keys(map.__files).length} file từ Drive`); route(); } catch (e) { toast(e.message); if (m) m.textContent = '⚠ ' + e.message; b.disabled = false; }
    });
    root.querySelectorAll('[data-pick]').forEach(b => b.onclick = async () => {
      try { await LocalFS.pick(); toast('Đã kết nối thư mục: ' + LocalFS.rootName); route(); } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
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
    bindPick($app);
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
              <div class="row" style="justify-content:space-between"><label class="row" style="font-weight:700"><input type="checkbox" id="vdone" ${p.videoDone ? 'checked' : ''}> Đã xem xong video</label>
              <label class="muted" style="font-weight:700;font-size:.9rem">Xem bằng <select id="vsrc"><option value="auto">Tự chọn</option><option value="local">Ổ máy (F:)</option><option value="drive">Google Drive</option></select></label></div>` : `<div class="muted" style="font-weight:700">Bài này không có video.</div>`}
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
    bindPick($app);

    // video
    const vbox = $app.querySelector('#vbox');
    $app.querySelectorAll('[data-v]').forEach(ch => ch.onclick = async () => {
      $app.querySelectorAll('[data-v]').forEach(x => x.classList.remove('active')); ch.classList.add('active');
      const v = l.videos[+ch.dataset.v];
      const did = Store.driveMap()[l.id + '|' + v.name] || v.drive;
      const src = Store.setting('vsrc') || 'auto';
      if (did && src !== 'local') {
        vbox.innerHTML = `<iframe src="https://drive.google.com/file/d/${did}/preview" allow="autoplay; fullscreen" allowfullscreen style="width:100%;height:100%;border:0"></iframe>`;
        return;
      }
      try {
        const u = await LocalFS.url([...base, ...v.name.split('/')]);
        vbox.innerHTML = `<video controls autoplay src="${u}"></video>`;
        const vid = vbox.querySelector('video');
        const key = 'pos:' + l.id + ':' + v.name; const pos = Store.setting(key); if (pos) vid.currentTime = pos;
        vid.ontimeupdate = () => { if (vid.currentTime % 5 < 0.3) Store.setting(key, vid.currentTime); if (vid.duration && vid.currentTime / vid.duration > 0.9 && !Store.getProgress(l.id)?.videoDone) { Store.saveProgress(l.id, { videoDone: true }); const cb = $app.querySelector('#vdone'); if (cb) cb.checked = true; } };
      } catch (e) { vbox.innerHTML = `<div class="ph">⚠ Chưa tìm thấy video này trên Drive.<br><span class="muted">Vào Cài đặt → 🔄 Quét lại thư mục Drive.</span></div>`; }
    });
    const vs = $app.querySelector('#vsrc');
    if (vs) { vs.value = Store.setting('vsrc') || 'auto'; vs.onchange = () => { Store.setting('vsrc', vs.value); const a = $app.querySelector('[data-v].active'); if (a) a.click(); }; }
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
    } else {
      exBox.innerHTML = `<div class="card empty"><img src="assets/logo.svg"><h3>Bài tập tương tác đang được chuẩn bị</h3>
        <p class="muted">Trong lúc chờ, bạn mở <b>file gốc</b> ở cột bên trái để làm nhé.</p>
</div>`;
    }
  }

  const contentCache = {};
  async function loadContent(l) {
    if (contentCache[l.id]) return contentCache[l.id];
    let c = null;
    if (Store.user) c = await Store.getContentRemote(l.id);
    if (!c && LocalFS.ready) { try { c = JSON.parse(await LocalFS.text([WEB_DIR, 'content', l.id + '.json'])); } catch {} }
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
    $app.innerHTML = `<h2>⚙️ Cài đặt</h2>
      <div class="grid g2">
        <div class="card bg-sky"><h3>🐱 Gemini AI (chấm Speaking & Writing)</h3>
          <p>Lấy key miễn phí tại <a href="https://aistudio.google.com/apikey" target="_blank">aistudio.google.com/apikey</a>. Key chỉ lưu trong trình duyệt này.</p>
          <div class="row"><input type="password" id="gk" placeholder="Dán API key…" value="${esc(key)}" style="flex:1"><button class="btn primary" id="gSave">Lưu & kiểm tra</button></div>
          <div class="row mt"><label style="font-weight:700">Model:</label><select id="gm"><option>${esc(Store.setting('geminiModel') || 'gemini-2.5-flash')}</option></select></div>
          <p class="muted" id="gMsg"></p></div>
        <div class="card bg-butter"><h3>📁 Thư mục khóa học trên laptop</h3>
          <p>${LocalFS.ready ? `Đang dùng: <b>${esc(LocalFS.rootName)}</b>` : 'Chưa chọn.'}</p>
          <div class="row"><button class="btn primary" data-pick>📁 ${LocalFS.ready ? 'Chọn lại' : 'Chọn thư mục'}</button>${LocalFS.ready ? '<button class="btn sm" id="fForget">Bỏ kết nối</button>' : ''}</div></div>
        <div class="card bg-mint"><h3>👤 Tài khoản Google</h3>
          ${Store.enabled ? (Store.user ? `<p>Đã đăng nhập: <b>${esc(Store.user.email)}</b>. Tiến độ tự đồng bộ.</p>` : '<p>Bấm "Đăng nhập Google" ở góc trên.</p>') : '<p>Chưa cấu hình Firebase nên tiến độ đang lưu trong trình duyệt này. Làm theo file <b>HUONG-DAN.md</b> để bật đăng nhập Google.</p>'}
          ${Store.user ? `<button class="btn lav" id="sync">☁ Đẩy bài tập từ máy lên tài khoản</button><p class="muted" id="syncMsg">Dùng khi có bài tập mới trong thư mục <span class="kbd">${WEB_DIR}/content</span>, để làm được trên máy khác.</p>` : ''}</div>
        <div class="card bg-lav"><h3>🎬 Video trên Google Drive</h3>
          <p>Dùng khi học trên máy khác hoặc điện thoại. Video nằm trong Drive riêng của bạn, chỉ tài khoản có quyền mới xem được.</p>
          <p class="muted" id="dMsg">${(() => { let n = 0, t = 0; Object.values(lessons).forEach(l => l.videos.forEach(v => { t++; if (v.drive || Store.driveMap()[l.id + '|' + v.name]) n++; })); return `Đã nối ${n}/${t} video.`; })()}</p>
          ${Store.user ? '<button class="btn" id="dSync">🔄 Quét lại thư mục Drive</button>' : '<p class="muted">Đăng nhập Google để quét lại thư mục Drive.</p>'}</div>
        <div class="card bg-peach"><h3>💾 Sao lưu tiến độ</h3>
          <div class="row"><button class="btn" id="exp">⬇ Xuất file</button><label class="btn">⬆ Nhập file<input type="file" id="imp" accept=".json" hidden></label></div></div>
      </div>`;
    bindPick($app);
    const gm = $app.querySelector('#gm'), gMsg = $app.querySelector('#gMsg');
    const fill = async k => { try { const ms = await Gemini.listModels(k); const cur = Store.setting('geminiModel') || ms.find(m => /flash/.test(m) && !/lite|preview|exp/.test(m)) || ms[0]; gm.innerHTML = ms.map(m => `<option ${m === cur ? 'selected' : ''}>${esc(m)}</option>`).join(''); Store.setting('geminiModel', gm.value); gMsg.textContent = '✅ Key hoạt động. ' + ms.length + ' model khả dụng.'; } catch (e) { gMsg.textContent = '⚠ ' + e.message; } };
    if (key) fill(key);
    $app.querySelector('#gSave').onclick = () => { const k = $app.querySelector('#gk').value.trim(); Store.setting('geminiKey', k); fill(k); };
    gm.onchange = () => Store.setting('geminiModel', gm.value);
    const ff = $app.querySelector('#fForget'); if (ff) ff.onclick = async () => { await LocalFS.forget(); viewSettings(); };
    $app.querySelector('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Store.allProgress(), null, 1)], { type: 'application/json' })); a.download = 'ielts-climb-tien-do.json'; a.click(); };
    $app.querySelector('#imp').onchange = async e => { const f = e.target.files[0]; if (!f) return; const d = JSON.parse(await f.text()); for (const [k, v] of Object.entries(d)) await Store.saveProgress(k, v); toast('Đã nhập tiến độ'); };
    const ds = $app.querySelector('#dSync');
    if (ds) ds.onclick = async () => {
      const msg = $app.querySelector('#dMsg'); ds.disabled = true;
      try { const map = await scanDrive(m => msg.textContent = m); await Store.saveDriveMap(map); msg.textContent = `Xong: nối được ${Object.keys(map).length - 1} video và ${Object.keys(map.__files).length} file.`; }
      catch (e) { msg.textContent = '⚠ ' + e.message; }
      ds.disabled = false;
    };
    const sy = $app.querySelector('#sync');
    if (sy) sy.onclick = async () => {
      const msg = $app.querySelector('#syncMsg');
      if (!LocalFS.ready) return toast('Hãy chọn thư mục khóa học trước');
      let n = 0, fail = 0;
      for (const id of Object.keys(CI)) {
        try { const j = JSON.parse(await LocalFS.text([WEB_DIR, 'content', id + '.json'])); await Store.putContentRemote(id, j); n++; msg.textContent = `Đã đẩy ${n}/${Object.keys(CI).length}…`; }
        catch (e) { fail++; console.warn(id, e); }
      }
      msg.textContent = `Xong: ${n} bài${fail ? `, lỗi ${fail}` : ''}.`;
    };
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
  (async () => { await LocalFS.restore(); await Store.init(); renderUser(); if (!Store.enabled) route(); })();
})();
