# Định dạng file bài tập (`content/<lessonId>.json`)

```json
{ "lessonId": "11c8b70314", "title": "Lesson 1: Mở đầu",
  "sets": [ { "title": "...", "instructions": "...", "passage": "...", "image": "đường dẫn trong thư mục bài hoặc data:URL",
              "audio": "đường dẫn mp3 trong thư mục bài", "wordBank": ["..."], "questions": [ ... ] } ] }
```
Các dạng câu hỏi:
- `mcq`: `{q, options:[...], answer: 0}` (answer là mảng nếu chọn nhiều)
- `tf`: `{q, answer:"TRUE|FALSE|NOT GIVEN", mode:"tf|yn|tf2"}`
- `gap`: `{text:"... ___ ...", answers:[["đáp án", "đáp án khác"], ...]}`
- `short`: `{q, answers:[...]}`
- `match`: `{items:[...], options:[...], answers:[chỉ số option cho từng item]}`
- `order`: `{q, words:[...], answer:"câu đúng"}`
- `writing`: `{task:1|2, prompt, image?, minWords?}` → chấm bằng Gemini
- `speaking`: `{part, prompt, cue?}` → ghi âm, chấm bằng Gemini
- `note`: `{text}` chỉ hiển thị
Mọi câu có thể thêm `explain` (giải thích hiện sau khi chấm).
