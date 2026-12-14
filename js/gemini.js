// Chấm Writing / Speaking bằng Gemini API (key miễn phí từ Google AI Studio, chỉ lưu trên máy bạn).
(function () {
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const key = () => Store.setting('geminiKey');
  // Xếp hạng model: bản mới nhất trước, pro > flash > lite, bản chính thức trước bản preview
  function score(n) {
    const m = n.match(/gemini-(\d+(?:\.\d+)?)/); const v = m ? parseFloat(m[1]) : 0;
    const tier = /flash-lite|lite/.test(n) ? 1 : /flash/.test(n) ? 2 : /pro/.test(n) ? 3 : 0;
    return v * 100 + tier * 10 - (/preview|exp/.test(n) ? 3 : 0) - (/latest/.test(n) ? 1 : 0) - (/\d{2}-\d{2}|\d{3}$/.test(n) ? 1 : 0);
  }
  const rank = list => [...new Set(list)].sort((a, b) => score(b) - score(a));
  const chosen = () => Store.setting('geminiModel') || 'auto';
  // Danh sách model sẽ thử lần lượt (gặp lỗi hết hạn mức thì tự chuyển model kế tiếp)
  function candidates(fast) {
    const all = Store.setting('geminiModels') || ['gemini-2.5-pro', 'gemini-2.5-flash'];
    if (chosen() !== 'auto') return [chosen(), ...all.filter(x => x !== chosen())];
    if (fast) return [...all.filter(n => /flash/.test(n) && !/lite/.test(n)), ...all.filter(n => !/flash/.test(n) || /lite/.test(n))];
    return all;
  }
  const model = () => Store.setting('geminiLastOk') || candidates()[0];

  async function call(parts, system, fast) {
    if (!key()) throw new Error('Chưa có Gemini API key. Bấm ảnh đại diện → Cài đặt để dán key.');
    let lastErr;
    for (const m of candidates(fast).slice(0, 5)) {
      try { const r = await callModel(m, parts, system); if (!fast) Store.setting('geminiLastOk', m); return r; }
      catch (e) { lastErr = e; if (!/quota|exhausted|429|not found|404|unsupported|permission|overloaded|503/i.test(e.message)) throw e; }
    }
    throw lastErr;
  }
  async function callModel(modelName, parts, system) {
    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    const r = await fetch(`${BASE}/models/${encodeURIComponent(modelName)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key() }, body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(((j.error && j.error.message) || '') + ' (' + r.status + ')');
    const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    try { return JSON.parse(txt); } catch { return { overall: null, summary_vi: txt }; }
  }

  const SYS = `Bạn là giám khảo IELTS giàu kinh nghiệm, chấm theo band descriptors chính thức (thang 0-9, bước 0.5).
Người học là người Việt. Nhận xét bằng tiếng Việt, dễ hiểu, cụ thể, kèm ví dụ sửa bằng tiếng Anh. Trả về JSON đúng schema được yêu cầu, không thêm chữ ngoài JSON.`;

  const Gemini = {
    get ready() { return !!key(); },
    rank, get model() { return model(); },
    async listModels(k) {
      const r = await fetch(`${BASE}/models?pageSize=100`, { headers: { 'x-goog-api-key': k || key() } });
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.message) || 'Key không hợp lệ');
      return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => m.name.replace('models/', '')).filter(n => /gemini/.test(n) && !/embedding|tts|image|live|native-audio|computer-use|robotics|learnlm|gemma/.test(n));
    },

    async gradeWriting({ task, prompt, essay, imageDataUrl }) {
      const crit = task === 1 ? 'Task Achievement' : 'Task Response';
      const schema = `{"overall":number,"criteria":[{"name":"${crit}","band":number,"comment_vi":string},{"name":"Coherence and Cohesion","band":number,"comment_vi":string},{"name":"Lexical Resource","band":number,"comment_vi":string},{"name":"Grammatical Range and Accuracy","band":number,"comment_vi":string}],"word_count":number,"summary_vi":string,"corrections":[{"original":string,"fixed":string,"why_vi":string}],"improved_version":string}`;
      const parts = [{ text: `Chấm bài IELTS Writing Task ${task}.\nĐỀ BÀI:\n${prompt}\n\nBÀI LÀM:\n${essay}\n\nTrả về JSON theo schema: ${schema}\n"corrections" liệt kê tối đa 10 lỗi quan trọng nhất. "improved_version" là bản viết lại tốt hơn (giữ ý của người học, khoảng band cao hơn 1 bậc).` }];
      if (imageDataUrl) { const [h, b] = imageDataUrl.split(','); parts.push({ inline_data: { mime_type: h.match(/data:(.*?);/)[1], data: b } }); }
      return call(parts, SYS);
    },

    async gradeSpeaking({ part, prompt, wavBase64, transcriptHint }) {
      const schema = `{"overall":number,"transcript":string,"criteria":[{"name":"Fluency and Coherence","band":number,"comment_vi":string},{"name":"Lexical Resource","band":number,"comment_vi":string},{"name":"Grammatical Range and Accuracy","band":number,"comment_vi":string},{"name":"Pronunciation","band":number,"comment_vi":string}],"summary_vi":string,"corrections":[{"original":string,"fixed":string,"why_vi":string}],"pronunciation_tips_vi":[string],"sample_answer":string}`;
      const parts = [
        { text: `Chấm câu trả lời IELTS Speaking ${part ? 'Part ' + part : ''}.\nCÂU HỎI:\n${prompt}\n${transcriptHint ? '\n(Gợi ý ngữ cảnh: ' + transcriptHint + ')' : ''}\nHãy nghe file ghi âm, chép lại (transcript) rồi chấm. Trả về JSON theo schema: ${schema}` },
        { inline_data: { mime_type: 'audio/wav', data: wavBase64 } },
      ];
      return call(parts, SYS);
    },

    // Kiểm tra bài tập Writing không có đáp án
    async checkExercise({ instructions, text, free }) {
      const schema = '{"score":number,"total":number,"items":[{"n":string,"user":string,"correct":string,"ok":boolean,"explain_vi":string}],"summary_vi":string}';
      return call([{ text: `Đây là một bài tập trong khóa luyện IELTS Writing. Hãy tự giải bài tập, rồi đối chiếu với câu trả lời của người học.
YÊU CẦU: ${instructions || ''}
NỘI DUNG (chỗ người học điền nằm trong [[...]], "[[…]]" là bỏ trống; dòng có "◀ (người học chọn)" là phương án họ chọn):
${text}
${free ? '\nCÂU TRẢ LỜI/GHI CHÚ THÊM CỦA NGƯỜI HỌC:\n' + free : ''}
Với mỗi câu/ô trống: "n" là số thứ tự hoặc nhãn câu, "user" là câu trả lời của người học (rỗng nếu bỏ trống), "correct" là đáp án đúng (với câu viết lại/dịch: một đáp án mẫu tốt), "ok" đúng/sai (chấp nhận cách viết khác nếu đúng ngữ pháp và đúng ý), "explain_vi" giải thích ngắn bằng tiếng Việt. Trả về JSON theo schema: ${schema}` }], 'Bạn là giáo viên IELTS Writing cho người Việt. Chính xác, ngắn gọn. Chỉ trả JSON.');
    },

    async explain(question, userAnswer, correct) {
      return call([{ text: `Giải thích ngắn gọn bằng tiếng Việt vì sao đáp án đúng là "${correct}" và (nếu có) vì sao "${userAnswer}" sai.\nCâu hỏi: ${question}\nTrả về JSON {"explain_vi": string}` }], SYS);
    },
  };

  // Ghi âm -> WAV 16kHz mono (định dạng Gemini nhận chắc chắn)
  Gemini.Recorder = class {
    async start() {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.chunks = []; this.mr = new MediaRecorder(this.stream);
      this.mr.ondataavailable = e => e.data.size && this.chunks.push(e.data);
      this.mr.start(); this.t0 = Date.now();
    }
    async stop() {
      await new Promise(r => { this.mr.onstop = r; this.mr.stop(); });
      this.stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(this.chunks, { type: this.mr.mimeType });
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const buf = await ac.decodeAudioData(await blob.arrayBuffer());
      const rate = 16000, len = Math.ceil(buf.duration * rate);
      const off = new OfflineAudioContext(1, len, rate);
      const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
      const out = (await off.startRendering()).getChannelData(0);
      const wav = encodeWav(out, rate);
      return { blob: wav, url: URL.createObjectURL(wav), seconds: buf.duration, base64: await b64(wav) };
    }
  };
  function encodeWav(samples, rate) {
    const b = new ArrayBuffer(44 + samples.length * 2), v = new DataView(b);
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return new Blob([b], { type: 'audio/wav' });
  }
  function b64(blob) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); }); }

  window.Gemini = Gemini;
})();
