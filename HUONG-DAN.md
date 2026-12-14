# IELTS CLIMB – Hướng dẫn cài đặt

Web chạy hoàn toàn miễn phí: **GitHub Pages** (chứa web) + **Firebase gói Spark** (đăng nhập Google, lưu tiến độ, lưu bài tập riêng tư) + **Gemini API free** (chấm Speaking/Writing).

## 0. Dùng ngay trên laptop (chưa cần gì)
Mở `index.html` bằng Chrome/Edge → bấm **Chọn thư mục** → chọn `F:\HỌC NGOẠI NGỮ\TIẾNG ANH\KHÓA HỌC IELTS PREP`.
Video, file gốc và bài tập (trong `IELTS CLIMB WEB\content`) đọc thẳng từ ổ F:. Tiến độ lưu trong trình duyệt.

## 1. Tạo Firebase (khoảng 5 phút, không cần thẻ)
1. Vào https://console.firebase.google.com → **Create a project** → đặt tên `ielts-climb` → tắt Google Analytics → Create.
2. **Build → Authentication → Get started → Sign-in method → Google → Enable** → chọn email hỗ trợ → Save.
3. **Build → Firestore Database → Create database** → chọn vùng `asia-southeast1` → **Start in production mode**.
4. Tab **Rules** của Firestore: dán toàn bộ nội dung file `firestore.rules`, sửa `EMAIL_CUA_BAN@gmail.com` thành Gmail của bạn → **Publish**.
5. ⚙ **Project settings → General → Your apps → biểu tượng `</>` (Web)** → đặt tên → Register. Copy khối `firebaseConfig` và dán các giá trị vào `js/config.js`.
6. **Authentication → Settings → Authorized domains → Add domain**: thêm `TEN-GITHUB.github.io` (sau bước 2).

## 2. Đưa web lên GitHub Pages
Claude sẽ làm phần này khi bạn kết nối GitHub. Link sẽ có dạng `https://TEN-GITHUB.github.io/ielts-climb/`.
Thư mục `content/` (bài tập có bản quyền Prep) **không** được đưa lên GitHub (đã chặn trong `.gitignore`).

## 3. Đưa bài tập lên tài khoản (để làm trên máy khác)
Mở link web → Đăng nhập Google → **Cài đặt → Chọn thư mục khóa học → ☁ Đẩy bài tập từ máy lên tài khoản**.
Bài tập lưu trong Firestore và chỉ email của bạn đọc được.

## 4. Gemini (chấm Speaking & Writing)
Lấy key miễn phí ở https://aistudio.google.com/apikey → **Cài đặt** trên web → dán key → Lưu & kiểm tra → chọn model (nên chọn bản *flash*).
Key chỉ lưu trong trình duyệt của bạn.

## 5. Xem video từ Google Drive
- 262/360 video đã được nối sẵn với Drive của bạn. Khi chưa chọn thư mục ổ F: (ví dụ trên điện thoại), web tự phát video bằng Drive.
- Trình duyệt phải đang đăng nhập đúng tài khoản Google sở hữu thư mục Drive, vì thư mục để chế độ riêng tư.
- Muốn nối đủ các video còn lại: đăng nhập trên web → **Cài đặt → 🔄 Quét lại thư mục Drive**. Lần đầu Google có thể báo "ứng dụng chưa được xác minh" (vì đây là app cá nhân của bạn), bấm **Nâng cao → Tiếp tục**. Web chỉ xin quyền *xem danh sách file*, không đọc hay sửa nội dung.
- Mỗi bài có ô **Xem bằng** để chọn: Tự chọn / Ổ máy / Google Drive.

## Ghi chú
- Video chỉ phát được trên laptop có ổ F: (Chrome/Edge). Trên điện thoại vẫn làm được bài tập và xem tiến độ.
- Lần đầu mỗi phiên Chrome có thể hỏi lại quyền đọc thư mục, bấm **Cho phép**.
