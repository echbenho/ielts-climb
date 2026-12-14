// Hiển thị & chấm bài tập từ file JSON nội dung.
// Xem CONTENT-FORMAT.md để biết cấu trúc dữ liệu.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^_\w])_([^_\n]+?)_(?![_\w])/g, '$1<i>$2</i>').replace(/\n/g, '<br>');
  const norm = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ').replace(/^[\s.,!?;:]+|[\s.,!?;:]+$/g, '').trim();
  const same = (a, list) => (Array.isArray(list) ? list : [list]).some(x => norm(x) === norm(a));
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };

  async function mediaUrl(lesson, rel) {
    if (/^(https?:|data:)/.test(rel)) return rel;
    const segs = [window.CURRICULUM_ROOT_FOR(lesson), ...lesson.dir.split('/'), ...rel.split('/')];
    return FS.url(segs);
  }

  function render(host, content, lesson) {
    host.innerHTML = '';
    const saved = (Store.getProgress(lesson.id) || {}).answers || {};
    const state = { answers: Object.assign({}, saved), checkers: [] };

    (content.sets || []).forEach((set, si) => {
      const box = el(`<section class="card ex-set"></section>`);
      box.append(el(`<h3><span class="pill bg-peach">${si + 1}</span> ${esc(set.title || 'Bài tập ' + (si + 1))}</h3>`));
      if (set.instructions) box.append(el(`<div class="instr">${md(set.instructions)}</div>`));
      if (set.image) {
        const im = el(`<div class="viewer mb"><div class="muted" style="padding:10px">Đang mở ảnh…</div></div>`); box.append(im);
        mediaUrl(lesson, set.image).then(u => im.innerHTML = `<img src="${u}" alt="">`).catch(e => im.innerHTML = `<div class="muted" style="padding:10px">⚠ ${esc(e.message)}</div>`);
      }
      if (set.audio) {
        const au = el(`<div class="mb"><audio controls preload="none" style="width:100%"></audio></div>`); box.append(au);
        mediaUrl(lesson, set.audio).then(u => au.querySelector('audio').src = u).catch(e => au.innerHTML = `<div class="muted">⚠ ${esc(e.message)}</div>`);
      }
      if (set.passage) box.append(el(`<div class="passage">${md(set.passage)}</div>`));
      if (set.wordBank) box.append(el(`<div class="tokens">${set.wordBank.map(w => `<span class="token" style="cursor:default">${esc(w)}</span>`).join('')}</div>`));

      const qs = el(`<div></div>`); box.append(qs);
      const objective = [];
      (set.questions || []).forEach((q, qi) => {
        const qid = `${si}.${qi}`;
        const r = renderQ(q, qid, qi, state, lesson, set);
        qs.append(r.node); if (r.check) objective.push(r);
      });
      if (objective.length) {
        const foot = el(`<div class="row mt"><button class="btn primary">✔ Chấm điểm</button><button class="btn sm">Làm lại</button><span class="score"></span></div>`);
        const [bCheck, bReset] = foot.querySelectorAll('button'); const sc = foot.querySelector('.score');
        const doCheck = (silent) => {
          let got = 0, tot = 0; objective.forEach(o => { const [g, t] = o.check(); got += g; tot += t; });
          sc.textContent = `${got}/${tot}`; set._score = [got, tot];
          if (!silent) persist();
          return [got, tot];
        };
        bCheck.onclick = () => { doCheck(false); toast(`Bộ ${si + 1}: đúng ${set._score[0]}/${set._score[1]}`); };
        bReset.onclick = () => { objective.forEach(o => o.reset()); sc.textContent = ''; set._score = null; persist(); };
        box.append(foot);
        if (set.explain) {
          const ex = el(`<details class="set-explain" hidden><summary>💡 Giải thích & dịch nghĩa</summary><div>${md(set.explain)}</div></details>`); box.append(ex);
          bCheck.addEventListener('click', () => { ex.hidden = false; });
          if (objective.some(o => o.hasSaved && o.hasSaved())) ex.hidden = false;
        }
        state.checkers.push({ set, doCheck });
        if (objective.some(o => o.hasSaved && o.hasSaved())) setTimeout(() => doCheck(true), 0);
      }
      host.append(box);
    });

    async function persist() {
      let got = 0, tot = 0;
      (content.sets || []).forEach(s => { if (s._score) { got += s._score[0]; tot += s._score[1]; } });
      const allObjTotal = state.checkers.length;
      const doneSets = state.checkers.filter(c => c.set._score).length;
      const p = Store.getProgress(lesson.id) || {};
      await Store.saveProgress(lesson.id, {
        answers: state.answers, score: got, total: tot, exDone: doneSets, exTotal: allObjTotal,
        status: (allObjTotal && doneSets === allObjTotal) || (!allObjTotal && p.status === 'done') ? 'done' : (p.status === 'done' ? 'done' : 'doing'),
      });
      window.dispatchEvent(new Event('progress'));
    }
    state.persist = persist;
    return state;
  }

  function renderQ(q, qid, qi, state, lesson, set) {
    const num = q.n ?? (qi + 1);
    const head = q.q ? `<div><span class="qn">${esc(num)}</span>${md(q.q)}</div>` : '';
    const saved = state.answers[qid];
    const save = v => { state.answers[qid] = v; };
    const explainHtml = () => q.explain ? `<div class="explain">💡 ${md(q.explain)}</div>` : '';

    switch (q.type) {
      case 'note': return { node: el(`<div class="q">${md(q.text || q.q)}</div>`) };

      case 'mcq': case 'tf': {
        let options = q.options;
        if (q.type === 'tf') options = q.mode === 'yn' ? ['YES', 'NO', 'NOT GIVEN'] : q.mode === 'tf2' ? ['TRUE', 'FALSE'] : ['TRUE', 'FALSE', 'NOT GIVEN'];
        const multi = Array.isArray(q.answer);
        const node = el(`<div class="q">${head}<div class="opts"></div><div class="fb"></div></div>`);
        const opts = node.querySelector('.opts');
        options.forEach((o, i) => {
          const lab = el(`<label class="opt"><input type="${multi ? 'checkbox' : 'radio'}" name="q${qid}" value="${i}"><span>${q.type === 'mcq' && !q.noLetters ? `<b>${LETTERS[i]}.</b> ` : ''}${md(o)}</span></label>`);
          opts.append(lab);
        });
        const inputs = [...opts.querySelectorAll('input')];
        if (saved != null) inputs.forEach((x, i) => x.checked = multi ? saved.includes(i) : saved === i);
        inputs.forEach(x => x.onchange = () => save(multi ? inputs.filter(y => y.checked).map(y => +y.value) : +x.value));
        const TFMAP = { T: 'TRUE', F: 'FALSE', Y: 'YES', N: 'NO', NG: 'NOT GIVEN' };
        const ansIdx = q.type === 'tf' ? options.indexOf(TFMAP[String(q.answer).toUpperCase()] || String(q.answer).toUpperCase()) : q.answer;
        const correctSet = multi ? ansIdx : [ansIdx];
        return {
          node, hasSaved: () => saved != null,
          check() {
            const picked = inputs.filter(y => y.checked).map(y => +y.value);
            inputs.forEach((x, i) => { const l = x.closest('.opt'); l.classList.remove('right', 'wrong'); if (correctSet.includes(i)) l.classList.add('right'); else if (x.checked) l.classList.add('wrong'); });
            node.querySelector('.fb').innerHTML = explainHtml();
            const ok = picked.length === correctSet.length && picked.every(p => correctSet.includes(p));
            return [ok ? 1 : 0, 1];
          },
          reset() { inputs.forEach(x => { x.checked = false; x.closest('.opt').classList.remove('right', 'wrong'); }); node.querySelector('.fb').innerHTML = ''; delete state.answers[qid]; },
        };
      }

      case 'gap': case 'short': {
        // gap: q.text có chỗ trống "___" (hoặc {1},{2}); q.answers: [[đáp án chấp nhận], ...]
        const text = q.type === 'short' ? `${q.q ? '' : ''}___` : (q.text || q.q);
        let k = 0;
        const html = md(String(text).replace(/_{3,}|\{\d+\}/g, '\u0001')).replace(/\u0001/g, () => `<input class="gap" data-k="${k++}" type="text" autocomplete="off" spellcheck="false">`);
        const node = el(`<div class="q">${q.type === 'short' ? head : (q.q && q.text ? head.replace('<div>', '<div style="font-weight:800;margin-bottom:6px">') : `<span class="qn">${esc(num)}</span>`)}<span>${html}</span><div class="fb"></div></div>`);
        const inputs = [...node.querySelectorAll('input.gap')];
        if (q.type === 'short') inputs.forEach(i => i.style.width = '260px');
        const answers = q.type === 'short' ? [q.answers || q.answer] : (q.answers || [q.answer]);
        if (Array.isArray(saved)) inputs.forEach((x, i) => x.value = saved[i] || '');
        inputs.forEach(x => x.oninput = () => save(inputs.map(y => y.value)));
        return {
          node, hasSaved: () => Array.isArray(saved) && saved.some(Boolean),
          check() {
            let g = 0;
            node.querySelectorAll('.fix').forEach(f => f.remove());
            inputs.forEach((x, i) => {
              const acc = answers[i] ?? []; const ok = same(x.value, acc);
              x.classList.toggle('right', ok); x.classList.toggle('wrong', !ok); if (ok) g++;
              else x.insertAdjacentHTML('afterend', `<span class="fix">→ ${esc([].concat(acc)[0])}</span>`);
            });
            node.querySelector('.fb').innerHTML = explainHtml();
            return [g, inputs.length];
          },
          reset() { inputs.forEach(x => { x.value = ''; x.classList.remove('right', 'wrong'); }); node.querySelectorAll('.fix').forEach(f => f.remove()); node.querySelector('.fb').innerHTML = ''; delete state.answers[qid]; },
        };
      }

      case 'match': {
        // q.items: ["câu/đoạn 1",...], q.options: ["A ...","B ..."], q.answers: [chỉ số option cho từng item]
        const node = el(`<div class="q">${head}<div class="opts"></div><div class="fb"></div></div>`);
        const list = node.querySelector('.opts');
        const letters = q.optionLabels || q.options.map((_, i) => LETTERS[i]);
        if (!q.hideOptionList) list.append(el(`<div class="passage" style="max-height:none">${q.options.map((o, i) => `<b>${esc(letters[i])}</b>  ${md(o)}`).join('<br>')}</div>`));
        const sels = q.items.map((it, i) => {
          const row = el(`<label class="opt" style="align-items:center"><select><option value="">–</option>${q.options.map((o, j) => `<option value="${j}">${esc(letters[j])}</option>`).join('')}</select><span>${md(it)}</span></label>`);
          list.append(row); return row.querySelector('select');
        });
        if (Array.isArray(saved)) sels.forEach((s, i) => s.value = saved[i] ?? '');
        sels.forEach(s => s.onchange = () => save(sels.map(x => x.value === '' ? null : +x.value)));
        return {
          node, hasSaved: () => Array.isArray(saved) && saved.some(v => v != null),
          check() {
            let g = 0;
            sels.forEach((s, i) => { const ok = +s.value === q.answers[i] && s.value !== ''; const l = s.closest('.opt'); l.classList.toggle('right', ok); l.classList.toggle('wrong', !ok); if (ok) g++;
              l.querySelector('.fix')?.remove(); if (!ok) l.insertAdjacentHTML('beforeend', `<span class="fix">→ ${esc(letters[q.answers[i]])}</span>`); });
            node.querySelector('.fb').innerHTML = explainHtml();
            return [g, sels.length];
          },
          reset() { sels.forEach(s => { s.value = ''; s.closest('.opt').classList.remove('right', 'wrong'); s.closest('.opt').querySelector('.fix')?.remove(); }); delete state.answers[qid]; },
        };
      }

      case 'order': {
        // q.words: các từ (đã xáo), q.answer: câu đúng (hoặc mảng các câu đúng)
        const node = el(`<div class="q">${head}<div class="dropzone"></div><div class="tokens"></div><div class="fb"></div></div>`);
        const dz = node.querySelector('.dropzone'), pool = node.querySelector('.tokens');
        const words = q.words.slice();
        let picked = Array.isArray(saved) ? saved.slice() : [];
        const draw = () => {
          dz.innerHTML = ''; pool.innerHTML = '';
          const used = picked.slice();
          picked.forEach((wi, k) => { const t = el(`<span class="token bg-mint">${esc(words[wi])}</span>`); t.onclick = () => { picked.splice(k, 1); save(picked.slice()); draw(); }; dz.append(t); });
          words.forEach((w, wi) => { if (used.includes(wi)) return; const t = el(`<span class="token">${esc(w)}</span>`); t.onclick = () => { picked.push(wi); save(picked.slice()); draw(); }; pool.append(t); });
        };
        draw();
        return {
          node, hasSaved: () => picked.length > 0,
          check() {
            const s = picked.map(i => words[i]).join(' ');
            const ok = same(s, q.answer);
            dz.style.background = ok ? 'var(--ok)' : 'var(--bad)';
            node.querySelector('.fb').innerHTML = (ok ? '' : `<div class="explain">✅ ${esc([].concat(q.answer)[0])}</div>`) + explainHtml();
            return [ok ? 1 : 0, 1];
          },
          reset() { picked = []; dz.style.background = ''; node.querySelector('.fb').innerHTML = ''; delete state.answers[qid]; draw(); },
        };
      }

      case 'writing': return { node: writingQ(q, qid, num, state, lesson) };
      case 'speaking': return { node: speakingQ(q, qid, num, state, lesson) };
      case 'aicheck': return { node: aicheckQ(q, qid, num, state, lesson) };
      default: return { node: el(`<div class="q muted">(Dạng câu hỏi chưa hỗ trợ: ${esc(q.type)})</div>`) };
    }
  }

  function aiResult(r) {
    if (!r) return '';
    const rows = (r.criteria || []).map(c => `<tr><td><b>${esc(c.name)}</b></td><td style="width:60px;text-align:center"><b>${esc(c.band)}</b></td><td>${esc(c.comment_vi)}</td></tr>`).join('');
    const fixes = (r.corrections || []).map(c => `<li><s>${esc(c.original)}</s> → <b>${esc(c.fixed)}</b><br><span class="muted">${esc(c.why_vi)}</span></li>`).join('');
    const tips = (r.pronunciation_tips_vi || []).map(t => `<li>${esc(t)}</li>`).join('');
    return `<div class="ai-box"><div class="row"><h4>🐱 Nhận xét của AI</h4>${r.overall != null ? `<span class="band">Band ${esc(r.overall)}</span>` : ''}${r.word_count ? `<span class="pill">${esc(r.word_count)} từ</span>` : ''}</div>
      ${r.transcript ? `<p><b>Bạn đã nói:</b> <i>${esc(r.transcript)}</i></p>` : ''}
      ${rows ? `<table>${rows}</table>` : ''}
      ${r.summary_vi ? `<p>${md(r.summary_vi)}</p>` : ''}
      ${fixes ? `<details open><summary><b>Sửa lỗi</b></summary><ul>${fixes}</ul></details>` : ''}
      ${tips ? `<details><summary><b>Mẹo phát âm</b></summary><ul>${tips}</ul></details>` : ''}
      ${r.improved_version ? `<details><summary><b>Bản viết tham khảo</b></summary><p style="white-space:pre-wrap">${esc(r.improved_version)}</p></details>` : ''}
      ${r.sample_answer ? `<details><summary><b>Câu trả lời mẫu</b></summary><p style="white-space:pre-wrap">${esc(r.sample_answer)}</p></details>` : ''}
      <p class="muted" style="font-size:.82rem;margin:6px 0 0">Điểm AI chỉ mang tính tham khảo.</p></div>`;
  }

  // Bài tập không có đáp án trong file gốc (khóa Writing): điền rồi để AI kiểm tra
  function aicheckQ(q, qid, num, state, lesson) {
    const saved = state.answers[qid] || {}; const gaps = saved.g || [], picks = saved.p || [];
    let gi = 0, li = 0;
    const lines = q.text.replace(/\n{2,}/g, '\n').split('\n');
    const body = lines.map(line => {
      const idx = li++;
      const opt = /^\s*[A-H]\.\s+\S/.test(line);
      let h = esc(line).replace(/_{3,}/g, () => { const i = gi++; return `<input class="gap ai-gap" data-i="${i}" value="${esc(gaps[i] || '')}" autocomplete="off" spellcheck="false">`; });
      return opt ? `<span class="ai-opt${picks.includes(idx) ? ' on' : ''}" data-l="${idx}">${h}</span>` : h;
    }).join('\n');
    const node = el(`<div class="q"><div><span class="qn">${esc(num)}</span><span class="pill bg-lav">Luyện tập · AI kiểm tra</span></div>
      ${q.instructions ? `<p><b>${md(q.instructions)}</b></p>` : ''}
      <div class="passage ai-text" style="max-height:none">${body}</div>
      ${/\bA\./.test(q.text) ? '<p class="muted" style="font-size:.88rem;margin:4px 0">Bấm vào phương án để chọn.</p>' : ''}
      <textarea class="ai-free" placeholder="${gi || /\n\s*A\.\s/.test(q.text) ? 'Ghi chú / câu trả lời thêm (không bắt buộc)…' : 'Viết câu trả lời của bạn ở đây (vd: 1-b, 2-a… hoặc câu viết lại)…'}" style="min-height:${gi || /\n\s*A\.\s/.test(q.text) ? 60 : 120}px"></textarea>
      <div class="row mt"><span class="muted" style="font-size:.88rem">File gốc không có đáp án, AI sẽ kiểm tra và giải thích.</span><button class="btn lav" style="margin-left:auto">🐱 Kiểm tra bằng AI</button></div><div class="res"></div></div>`);
    const ta = node.querySelector('.ai-free'), res = node.querySelector('.res'), btn = node.querySelector('.btn.lav');
    ta.value = saved.f || '';
    const save = () => { const g = [...node.querySelectorAll('.ai-gap')].map(x => x.value); const p = [...node.querySelectorAll('.ai-opt.on')].map(x => +x.dataset.l); state.answers[qid] = { g, p, f: ta.value }; clearTimeout(node._t); node._t = setTimeout(() => state.persist && state.persist(), 1200); };
    node.querySelectorAll('.ai-gap').forEach(x => x.oninput = save); ta.oninput = save;
    node.querySelectorAll('.ai-opt').forEach(x => x.onclick = () => { x.classList.toggle('on'); save(); });
    const last = Store.submissions(lesson.id, qid)[0]; if (last && last.result) res.innerHTML = checkResult(last.result);
    btn.onclick = async () => {
      const gv = [...node.querySelectorAll('.ai-gap')].map(x => x.value.trim()); let k = 0;
      const filled = lines.map((line, i) => { const base = line.replace(/_{3,}/g, () => '[[' + (gv[k++] || '…') + ']]'); return node.querySelector(`.ai-opt[data-l="${i}"].on`) ? base + '   ◀ (người học chọn)' : base; }).join('\n');
      if (!/\[\[[^…\]]/.test(filled) && !/người học chọn/.test(filled) && ta.value.trim().length < 3) return toast('Bạn chưa làm câu nào.');
      btn.disabled = true; btn.textContent = '⏳ Đang kiểm tra…';
      try { const r = await Gemini.checkExercise({ instructions: q.instructions, text: filled, free: ta.value }); res.innerHTML = checkResult(r); await Store.saveSubmission(lesson.id, qid, { result: r }); state.persist && state.persist(); }
      catch (e) { res.innerHTML = `<div class="explain">⚠ ${esc(e.message)}</div>`; }
      btn.disabled = false; btn.textContent = '🐱 Kiểm tra bằng AI';
    };
    return node;
  }
  function checkResult(r) {
    const items = (r.items || []).map(it => `<li class="${it.ok ? 'ok' : 'bad'}">${it.ok ? '✅' : '❌'} <b>${esc(it.n)}</b> ${it.user ? `<s style="${it.ok ? 'text-decoration:none' : ''}">${esc(it.user)}</s>` : ''} ${it.ok ? '' : '→ <b>' + esc(it.correct) + '</b>'}${it.explain_vi ? `<br><span class="muted">${esc(it.explain_vi)}</span>` : ''}</li>`).join('');
    return `<div class="ai-box"><div class="row"><h4>🐱 Kết quả kiểm tra</h4>${r.total ? `<span class="band" style="font-size:1.5rem">${esc(r.score)}/${esc(r.total)}</span>` : ''}</div>
      ${items ? `<ul class="ai-items">${items}</ul>` : ''}${r.summary_vi ? `<p>${md(r.summary_vi)}</p>` : ''}
      <p class="muted" style="font-size:.82rem;margin:6px 0 0">Đáp án do AI soạn, chỉ mang tính tham khảo.</p></div>`;
  }

  function writingQ(q, qid, num, state, lesson) {
    const node = el(`<div class="q"><div><span class="qn">${esc(num)}</span><span class="pill bg-lav">Writing Task ${q.task || 2}</span></div>
      <p>${md(q.prompt)}</p><div class="wimg"></div>
      <textarea placeholder="Viết bài của bạn ở đây…"></textarea>
      ${q.sample ? `<details class="mt"><summary><b>📄 Bài mẫu tham khảo</b> <span class="muted">(xem sau khi viết)</span></summary><div class="passage" style="max-height:none">${esc(q.sample)}</div></details>` : ''}
      <div class="row mt"><span class="pill wc">0 từ</span><span class="muted">Tối thiểu ${q.minWords || (q.task === 1 ? 150 : 250)} từ</span>
      <button class="btn lav" style="margin-left:auto">🐱 Chấm bằng AI</button></div><div class="res"></div></div>`);
    const ta = node.querySelector('textarea'), wc = node.querySelector('.wc'), res = node.querySelector('.res'), btn = node.querySelector('button');
    let imgData = null;
    if (q.image) mediaUrl(lesson, q.image).then(async u => { node.querySelector('.wimg').innerHTML = `<div class="viewer mb"><img src="${u}"></div>`; imgData = await fetch(u).then(r => r.blob()).then(b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); })); }).catch(() => {});
    const count = () => wc.textContent = (ta.value.trim().match(/\S+/g) || []).length + ' từ';
    ta.value = state.answers[qid] || ''; count();
    ta.oninput = () => { state.answers[qid] = ta.value; count(); clearTimeout(ta._t); ta._t = setTimeout(() => state.persist && state.persist(), 1500); };
    const last = Store.submissions(lesson.id, qid)[0]; if (last && last.result) res.innerHTML = aiResult(last.result);
    btn.onclick = async () => {
      if (ta.value.trim().split(/\s+/).length < 30) return toast('Bài viết quá ngắn để chấm.');
      btn.disabled = true; btn.textContent = '⏳ Đang chấm…';
      try { const r = await Gemini.gradeWriting({ task: q.task || 2, prompt: q.prompt, essay: ta.value, imageDataUrl: imgData }); res.innerHTML = aiResult(r); await Store.saveSubmission(lesson.id, qid, { essay: ta.value, result: r }); state.persist && state.persist(); }
      catch (e) { res.innerHTML = `<div class="explain">⚠ ${esc(e.message)}</div>`; }
      btn.disabled = false; btn.textContent = '🐱 Chấm bằng AI';
    };
    return node;
  }

  function speakingQ(q, qid, num, state, lesson) {
    const cue = q.cue ? `<div class="passage" style="max-height:none">${md(q.cue)}</div>` : '';
    const node = el(`<div class="q"><div><span class="qn">${esc(num)}</span><span class="pill bg-pink">Speaking${q.part ? ' Part ' + q.part : ''}</span></div>
      <p>${md(q.prompt)}</p>${cue}
      <div class="row"><button class="btn pink rec-btn">🎙 Bắt đầu nói</button><span class="rec-state muted"></span></div>
      <audio controls style="width:100%;margin-top:10px" hidden></audio>
      ${q.sample ? `<details class="mt"><summary><b>💬 Câu trả lời mẫu</b></summary><div class="passage" style="max-height:none">${md(q.sample)}</div></details>` : ''}
      <div class="row mt"><button class="btn lav grade" disabled>🐱 Chấm bằng AI</button></div><div class="res"></div></div>`);
    const recBtn = node.querySelector('.rec-btn'), st = node.querySelector('.rec-state'), au = node.querySelector('audio'), g = node.querySelector('.grade'), res = node.querySelector('.res');
    let rec = null, clip = null, timer = null;
    const last = Store.submissions(lesson.id, qid)[0]; if (last && last.result) res.innerHTML = aiResult(last.result);
    recBtn.onclick = async () => {
      if (!rec) {
        try { rec = new Gemini.Recorder(); await rec.start(); } catch (e) { rec = null; return toast('Không mở được micro: ' + e.message); }
        recBtn.textContent = '⏹ Dừng'; const t0 = Date.now();
        timer = setInterval(() => st.innerHTML = `<span class="rec"><span class="rec-dot"></span> ${Math.round((Date.now() - t0) / 1000)}s</span>`, 300);
      } else {
        clearInterval(timer); recBtn.disabled = true; st.textContent = 'Đang xử lý…';
        clip = await rec.stop(); rec = null; recBtn.disabled = false; recBtn.textContent = '🎙 Ghi lại';
        au.src = clip.url; au.hidden = false; st.textContent = `${Math.round(clip.seconds)} giây`; g.disabled = false;
      }
    };
    g.onclick = async () => {
      if (!clip) return; g.disabled = true; g.textContent = '⏳ Đang chấm…';
      try { const r = await Gemini.gradeSpeaking({ part: q.part, prompt: q.prompt + (q.cue ? '\n' + q.cue : ''), wavBase64: clip.base64 }); res.innerHTML = aiResult(r); await Store.saveSubmission(lesson.id, qid, { seconds: clip.seconds, result: r }); state.answers[qid] = 'recorded'; state.persist && state.persist(); }
      catch (e) { res.innerHTML = `<div class="explain">⚠ ${esc(e.message)}</div>`; }
      g.disabled = false; g.textContent = '🐱 Chấm bằng AI';
    };
    return node;
  }

  window.Exercises = { render, esc, md, aiResult };
})();
