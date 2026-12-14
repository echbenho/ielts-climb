// Bôi đen để: đánh dấu, tra nghĩa, lưu vào Sổ từ.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lessonId = () => (location.hash.match(/#\/l\/([^/]+)/) || [])[1] || null;
  let bar = null, pop = null, curSel = null;

  // ---------- Sổ từ ----------
  const Words = {
    all() { return Object.values(Store.meta('words')).sort((a, b) => b.at - a.at); },
    has(w) { return !!Store.meta('words')[w.toLowerCase()]; },
    async save(entry) {
      const m = Store.meta('words'); const k = entry.word.toLowerCase();
      m[k] = Object.assign({ box: 0, at: Date.now() }, m[k] || {}, entry); await Store.setMeta('words', m);
    },
    async remove(w) { const m = Store.meta('words'); delete m[w.toLowerCase()]; await Store.setMeta('words', m); },
    async review(w, ok) { const m = Store.meta('words'); const e = m[w.toLowerCase()]; if (!e) return; e.box = ok ? Math.min((e.box || 0) + 1, 5) : 0; e.seen = Date.now(); await Store.setMeta('words', m); },
    speak(t) { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = .9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} },

    // ---------- Tra nghĩa ----------
    async lookup(word, context) {
      if (window.Gemini && Gemini.ready) { try { const r = await Gemini.lookup(word, context); if (r && r.meaning_vi) return Object.assign({ word, src: 'Gemini' }, r); } catch (e) { console.warn(e); } }
      const out = { word, src: 'Từ điển' };
      const tasks = [];
      if (/^[a-zA-Z'-]+$/.test(word)) tasks.push(fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word.toLowerCase())).then(r => r.ok ? r.json() : null).then(j => {
        const e = j && j[0]; if (!e) return;
        out.ipa = e.phonetic || (e.phonetics || []).map(p => p.text).find(Boolean) || '';
        const m = (e.meanings || [])[0]; if (m) { out.pos = m.partOfSpeech; const d = m.definitions[0]; out.definition_en = d.definition; out.example = d.example || ''; }
      }).catch(() => {}));
      tasks.push(fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=' + encodeURIComponent(word)).then(r => r.json()).then(j => { out.meaning_vi = (j[0] || []).map(x => x[0]).join(''); }).catch(() => {}));
      await Promise.all(tasks);
      return out;
    },

    // ---------- Đánh dấu ----------
    highlights(id) { return (Store.meta('highlights')[id] || []); },
    async addHighlight(id, text) { const m = Store.meta('highlights'); m[id] = [...new Set([...(m[id] || []), text])]; await Store.setMeta('highlights', m); },
    async removeHighlight(id, text) { const m = Store.meta('highlights'); m[id] = (m[id] || []).filter(t => t !== text); await Store.setMeta('highlights', m); },
    applyHighlights(root, id) {
      for (const t of this.highlights(id)) markText(root, t);
    },
  };

  function markText(root, text) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('mark.hl,script,style,textarea,input,.sel-bar,.word-pop') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let n; while ((n = walker.nextNode())) {
      const i = n.data.indexOf(text); if (i < 0) continue;
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + text.length);
      const m = document.createElement('mark'); m.className = 'hl'; m.title = 'Bấm để bỏ đánh dấu';
      try { r.surroundContents(m); } catch { continue; }
      return true;
    }
    return false;
  }

  // ---------- Giao diện nổi ----------
  function hide() { if (bar) bar.remove(); bar = null; }
  function hidePop() { if (pop) pop.remove(); pop = null; }
  function placeNear(el, rect) {
    const x = Math.min(window.innerWidth - el.offsetWidth - 12, Math.max(12, rect.left + rect.width / 2 - el.offsetWidth / 2));
    let y = rect.top - el.offsetHeight - 10; if (y < 70) y = rect.bottom + 10;
    el.style.left = x + 'px'; el.style.top = (y + window.scrollY) + 'px';
  }
  function contextOf(range) {
    const blk = range.startContainer.parentElement.closest('.q,p,li,div') || range.startContainer.parentElement;
    const t = (blk.innerText || '').replace(/\s+/g, ' ');
    const w = range.toString().trim(); const i = t.indexOf(w); if (i < 0) return t.slice(0, 220);
    const s = Math.max(0, t.lastIndexOf('.', i) + 1, i - 160); const e = t.indexOf('.', i + w.length);
    return t.slice(s, e < 0 ? Math.min(t.length, i + w.length + 160) : e + 1).trim();
  }

  async function showLookup(word, ctx, rect) {
    hidePop();
    pop = document.createElement('div'); pop.className = 'word-pop card';
    pop.innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(word)}</h3><button class="btn sm" data-x>✕</button></div><p class="muted">Đang tra…</p>`;
    document.body.append(pop); placeNear(pop, rect);
    pop.querySelector('[data-x]').onclick = hidePop;
    const r = await Words.lookup(word, ctx); if (!pop) return;
    const saved = Words.has(word);
    pop.innerHTML = `<div class="row" style="justify-content:space-between;align-items:flex-start"><div><h3 style="margin:0">${esc(r.word || word)} <button class="btn sm" data-say title="Nghe phát âm">🔊</button></h3>
        <div class="muted">${esc(r.ipa || '')} ${r.pos ? `<i>· ${esc(r.pos)}</i>` : ''}</div></div><button class="btn sm" data-x>✕</button></div>
      ${r.meaning_vi ? `<p class="mean">${esc(r.meaning_vi)}</p>` : '<p class="muted">Không tìm thấy nghĩa.</p>'}
      ${r.definition_en ? `<p class="muted" style="margin:.3em 0">${esc(r.definition_en)}</p>` : ''}
      ${r.example ? `<p style="margin:.3em 0"><i>“${esc(r.example)}”</i>${r.example_vi ? `<br><span class="muted">${esc(r.example_vi)}</span>` : ''}</p>` : ''}
      <div class="row mt"><button class="btn ${saved ? '' : 'butter'} sm" data-save>${saved ? '✓ Đã có trong Sổ từ' : '⭐ Lưu vào Sổ từ'}</button><span class="muted" style="font-size:.8rem">Nguồn: ${esc(r.src)}</span></div>`;
    placeNear(pop, rect);
    pop.querySelector('[data-x]').onclick = hidePop;
    pop.querySelector('[data-say]').onclick = () => Words.speak(r.word || word);
    pop.querySelector('[data-save]').onclick = async e => {
      await Words.save({ word: r.word || word, ipa: r.ipa || '', pos: r.pos || '', meaning_vi: r.meaning_vi || '', definition_en: r.definition_en || '', example: r.example || '', context: ctx, lesson: lessonId() });
      e.target.textContent = '✓ Đã lưu'; e.target.classList.remove('butter'); toast('⭐ Đã lưu "' + (r.word || word) + '" vào Sổ từ');
    };
  }

  const onSel = e => {
    if (e.target.closest('.sel-bar,.word-pop,input,textarea,select,button')) return;
    setTimeout(() => {
      const s = window.getSelection(); const text = s.toString().trim();
      if (!text || text.length > 80 || s.rangeCount === 0) { hide(); return; }
      const range = s.getRangeAt(0);
      if (!document.getElementById('app').contains(range.commonAncestorContainer)) { hide(); return; }
      curSel = { text, range: range.cloneRange(), rect: range.getBoundingClientRect(), ctx: contextOf(range) };
      hide();
      bar = document.createElement('div'); bar.className = 'sel-bar';
      bar.innerHTML = `<button data-hl>🖍 Đánh dấu</button><button data-lk>📖 Tra nghĩa</button><button data-sv>⭐ Lưu từ</button>`;
      document.body.append(bar); placeNear(bar, curSel.rect);
      bar.querySelector('[data-hl]').onclick = async () => {
        const m = document.createElement('mark'); m.className = 'hl'; m.title = 'Bấm để bỏ đánh dấu';
        try { curSel.range.surroundContents(m); } catch { markText(document.getElementById('app'), curSel.text); }
        const id = lessonId(); if (id) await Words.addHighlight(id, curSel.text);
        window.getSelection().removeAllRanges(); hide();
      };
      bar.querySelector('[data-lk]').onclick = () => { const c = curSel; hide(); showLookup(c.text, c.ctx, c.rect); };
      bar.querySelector('[data-sv]').onclick = async () => {
        const c = curSel; hide(); toast('Đang tra & lưu…');
        const r = await Words.lookup(c.text, c.ctx);
        await Words.save({ word: r.word || c.text, ipa: r.ipa || '', pos: r.pos || '', meaning_vi: r.meaning_vi || '', definition_en: r.definition_en || '', example: r.example || '', context: c.ctx, lesson: lessonId() });
        toast('⭐ Đã lưu "' + c.text + '"' + (r.meaning_vi ? ': ' + r.meaning_vi : ''));
      };
    }, 10);
  };
  document.addEventListener('mouseup', onSel);
  document.addEventListener('touchend', e => setTimeout(() => onSel(e), 250));
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('.sel-bar')) hide();
    if (pop && !e.target.closest('.word-pop')) hidePop();
  });
  document.addEventListener('click', async e => {
    const m = e.target.closest('mark.hl'); if (!m || window.getSelection().toString()) return;
    const t = m.textContent; m.replaceWith(document.createTextNode(t));
    const id = lessonId(); if (id) await Words.removeHighlight(id, t);
    toast('Đã bỏ đánh dấu');
  });
  window.addEventListener('scroll', hide, { passive: true });
  window.Words = Words;
})();
