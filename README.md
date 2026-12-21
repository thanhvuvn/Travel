# 🌟 Vivu AI - Trợ Lý Du Lịch Thông Minh Đà Nẵng & Hội An

Ứng dụng đa nền tảng hỗ trợ lập lịch trình thông minh, khám phá điểm đến, trò chuyện tư vấn theo dữ liệu thật và nhận diện món ăn đặc sản tại **Đà Nẵng & Hội An** với sự đồng hành của **Google Gemini AI**.

Giai đoạn 1: [Chatbot Vivu AI, bản đồ và hướng dẫn cấu hình/kiểm thử](docs/PHASE-1-VIVU-AI.md).

---

## 📖 1. Giới Thiệu Ứng Dụng

**Vivu AI** được xây dựng nhằm giải quyết bài toán lên kế hoạch du lịch thực tế, loại bỏ tình trạng "AI bịa địa điểm" hoặc gợi ý những quán ăn đã ngừng hoạt động. Ứng dụng kết hợp giữa **22 địa điểm thật** (bao gồm **7 cây cầu biểu tượng của Đà Nẵng** với ảnh thật từ Wikimedia Commons), định vị GPS thực tế, dự báo thời tiết 16 ngày (Open-Meteo), thị giác máy tính (Gemini Vision AI) và hệ thống đóng góp từ cộng đồng.

### ✨ Các Tính Năng Nổi Bật

- 🫧 **Điều hướng Pearl Bar (Liquid Glass) & Bản đồ tương tác:**
  - Thanh điều hướng thấu kính khúc xạ trượt mượt giữa 5 tab chính cùng nút `+` mở rộng 3 tác vụ nhanh (**Quét ảnh AI**, **Đề xuất quán**, **Lập lịch nhanh**).
  - Bản đồ tương tác **Leaflet / OpenStreetMap** hiển thị toàn bộ 22 địa điểm và lộ trình tuyến theo ngày.

- 🌦️ **Thời tiết GPS thực tế (Glass Weather) & Lịch 16 ngày:**
  - Thẻ thời tiết kính mờ tự động lấy tọa độ GPS thực tế từ Open-Meteo, chạm để chuyển đổi tức thì giữa **°C ↔ °F**.
  - Chọn **Ngày đi / Ngày về** trực quan trên Calendar Modal kèm dự báo thời tiết 16 ngày.

- 🤖 **Lập lịch trình AI, Chia tiền nhóm & Carbon Print:**
  - **AI Grounding:** Sinh lịch trình từ dữ liệu thật 100%, tự động phát hiện và sửa xung đột giờ mở cửa, ước tính cước Grab / Xe máy theo khoảng cách Haversine.
  - **Chatbot Trợ lý Vivu AI:** Hỏi đáp quán ăn, lịch trình, thời tiết theo thời gian thực và thêm thẳng địa điểm vào lịch.
  - **Chia tiền nhóm (Split Bill):** Điều chỉnh số người (`1–50`), cộng chi phí phát sinh (khách sạn, thuê xe...) và xuất bảng chia tiền gửi Zalo/Messenger.
  - **Carbon Print:** Phím cơ tương tác in phiếu dự trù chi phí đục lỗ chi tiết từng điểm dừng trong ngày.

- 📸 **Nhận diện đặc sản (Gemini Vision AI):**
  - Chụp ảnh hoặc chọn ảnh từ thư viện để AI nhận diện món ăn/danh thắng (Mì Quảng, Cao Lầu, Cầu Rồng...), xem giá tham khảo và gợi ý quán ăn gần nhất theo GPS.

- 👥 **Đóng góp cộng đồng kèm Ảnh thật + GPS:**
  - Du khách **Đề xuất địa điểm mới** bắt buộc chụp/chọn ảnh thật và tự điền tọa độ GPS hiện tại để Admin kiểm duyệt.
  - Đánh giá sao, yêu thích và báo quán đóng cửa / sai thông tin.

- 🔐 **Xác thực Email & Google OAuth 2.1 PKCE:**
  - Hỗ trợ đăng nhập/đăng ký bằng Email hoặc **Google OAuth 2.1 PKCE** đồng bộ trực tiếp với Supabase PostgreSQL.

- 🛡️ **Cổng Quản trị viên (Admin Portal):**
  - Điều hướng **Ginger Admin Tabs** đồng bộ giao diện Sáng/Tối.
  - Quản lý CRUD 22 địa điểm kèm upload/xem trước ảnh, bật/tắt nạp AI (`is_active`), xuất CSV chuẩn UTF-8 BOM.
  - Trung tâm kiểm duyệt 3 luồng (Đánh giá, Đề xuất kèm ảnh thật, Báo đóng cửa).
  - Biểu đồ **Pulse Report** so sánh lưu lượng gọi AI giữa 2 tuần và chạm từng cột để xem chi tiết ngày.

- 🌓 **Đa nền tảng, Song ngữ & Accessibility:**
  - Hỗ trợ **Song ngữ Việt – Anh (`VI ↔ EN`)**, **Light / Dark Mode** (mặc định Light Mode), **Reduced Motion**, điều hướng bàn phím và trình đọc màn hình.

---

## 🛠️ 2. Công Nghệ Sử Dụng

- **Frontend / Mobile:** React Native (Expo SDK 58), TypeScript, React Context API, `react-native-webview` (Leaflet Map), `expo-image-picker`, `expo-crypto`.
- **Backend API:** Node.js, Express, TypeScript, Prisma ORM v5.22, JWT, `bcryptjs`.
- **Database & Auth:** PostgreSQL trên Supabase (OAuth 2.1 PKCE + REST API).
- **AI & Dữ liệu ngoài:** Google Gemini API (`gemini-3.5-flash-lite`), Open-Meteo API (thời tiết thực tế & dự báo 16 ngày).
- **Nền tảng hỗ trợ:** Android, iOS (Expo Go) và Trình duyệt Web.

---

## 🚀 3. Hướng Dẫn Cài Đặt & Chạy Ứng Dụng

### Yêu cầu tiên quyết
- **Node.js** phiên bản 18 trở lên (khuyến nghị Node 20/22/24).
- **npm** và tài khoản/CSDL **PostgreSQL (Supabase)**.
- *(Khi test trên điện thoại)*: Cài ứng dụng **Expo Go** trên [Google Play (Android)](https://play.google.com/store/apps/details?id=host.exp.exponent) hoặc [App Store (iOS)](https://apps.apple.com/app/expo-go/id982107779).

### Bước 1: Chạy Backend (`backend/`)
```bash
cd backend
npm install
npm run prisma:generate
npm run dev
```
> Backend chạy tại `http://localhost:4000` (kiểm tra nhanh tại `/api/health`).

### Bước 2: Chạy Mobile / Web (`mobile/`)
```bash
cd mobile
npm install
```
- **Chạy trên Trình duyệt Web:**
  ```bash
  npm run web
  ```
- **Chạy trên Điện thoại thật (Expo Go):**
  ```bash
  npx expo start -c
  ```

---

## 🔑 4. Cấu hình & Kiểm thử

- Cấu hình biến môi trường theo [backend/.env.example](backend/.env.example) và `mobile/.env.example`.
- Xem chi tiết [hướng dẫn backend](backend/README.md) và [tài liệu bàn giao core](docs/HOAN-BE-CORE.md).
- Chạy kiểm thử tự động:
  ```bash
  cd backend && npm run build && npm test
  cd mobile && npm run typecheck
  ```
