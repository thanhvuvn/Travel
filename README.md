# Vivu AI – Trợ lý du lịch Đà Nẵng và Hội An

Vivu AI hỗ trợ tìm điểm đến, tạo lịch trình theo ngày và chia chi phí cho nhóm. Ứng dụng dùng chung mã nguồn cho web, Android và iOS.

Giai đoạn 1: [Chatbot Vivu AI, bản đồ và hướng dẫn cấu hình/kiểm thử](docs/PHASE-1-VIVU-AI.md).

---

## 1. Giới thiệu ứng dụng

Bộ dữ liệu mẫu gồm 50 địa điểm, trong đó có 28 điểm ở Đà Nẵng và 22 điểm ở Hội An. Máy chủ đối chiếu các mã điểm do Gemini đề xuất với danh mục đang hiển thị. Giá và thời gian di chuyển là các giá trị ước tính.

Nếu đã có bộ dữ liệu 22 điểm, chạy `npm.cmd run places:import` trong thư mục `backend` để bổ sung các điểm còn thiếu. Xem [danh sách điểm mới và nguồn tham khảo](docs/DIA_DIEM.md).

### Chức năng chính

- **Khám phá và bản đồ**
  - Chuyển giữa các thẻ Khám phá, Tạo lịch, Lịch trình, Quét AI và Cá nhân.
  - Xem địa điểm đang hiển thị và lộ trình từng ngày trên bản đồ.

- **Thời tiết và ngày đi**
  - Xem dự báo theo khu vực hoặc theo vị trí thiết bị sau khi cấp quyền. Dữ liệu thời tiết do Open-Meteo cung cấp.
  - Chọn chuyến đi từ 1 đến 7 ngày. Dự báo chi tiết phụ thuộc vào dữ liệu trong 16 ngày tới.

- **Lịch trình, trợ lý AI và chi phí**
  - Ứng dụng cảnh báo khi giờ ghé không phù hợp với giờ mở cửa. Người dùng có thể yêu cầu sắp xếp lại các điểm hoặc thay địa điểm.
  - Hỏi trợ lý về món ăn, ngân sách và địa điểm, sau đó thêm gợi ý phù hợp vào lịch.
  - Chọn từ 1 đến 50 người, cộng các khoản chi chung và sao chép bảng chia tiền.
  - In phiếu dự trù chi phí. Thành viên có thể lưu lịch, tạo liên kết chỉ đọc trong 7 ngày và thu hồi sớm.

- **Nhận diện hình ảnh**
  - Chụp hoặc tải ảnh để nhận diện món ăn, danh thắng và tìm địa điểm phù hợp. Kết quả của ảnh mẫu chỉ dùng để minh họa.

- **Đóng góp của cộng đồng**
  - Thành viên đề xuất địa điểm mới kèm ảnh thật. Có thể nhập cả hai tọa độ, lấy vị trí từ thiết bị hoặc để trống cả hai trường.
  - Lưu địa điểm yêu thích, chấm sao, gửi nhận xét và báo địa điểm đã đóng cửa.

- **Đăng nhập**
  - Đăng ký bằng email và mật khẩu. Đăng nhập Google cần cấu hình riêng. Quản trị viên đã bật xác thực hai bước phải nhập thêm mã khi đăng nhập.

- **Quản trị**
  - Quản lý tài khoản thành viên và xem lịch sử thao tác.
  - Thêm, sửa, ẩn hoặc hiện địa điểm, tải ảnh, khôi phục các điểm mẫu và xuất CSV.
  - Xử lý đánh giá, đề xuất và báo cáo đóng cửa. Địa điểm tạo từ đề xuất đã duyệt được tạm ẩn cho đến khi quản trị viên cho phép hiển thị.
  - Theo dõi lượt gọi AI trong 7 ngày gần nhất, 7 ngày trước đó hoặc 30 ngày.

- **Tùy chọn giao diện**
  - Chọn tiếng Việt hoặc tiếng Anh, chế độ sáng hoặc tối và giảm chuyển động.

---

## 2. Công nghệ sử dụng

- **Frontend / Mobile:** React Native (Expo SDK 58), TypeScript, React Context API, `react-native-webview` (Leaflet Map), `expo-image-picker`, `expo-crypto`.
- **Backend API:** Node.js, Express, TypeScript, Prisma ORM v5.22, JWT, `bcryptjs`.
- **Dữ liệu và xác thực** – PostgreSQL qua Prisma, JWT và cookie HttpOnly. Bản chạy cục bộ dùng PostgreSQL 18. Supabase là một lựa chọn triển khai.
- **AI & Dữ liệu ngoài:** Google Gemini API (`gemini-3.5-flash-lite`), Open-Meteo API (thời tiết thực tế & dự báo 16 ngày).
- **Nền tảng** – Bản trình diễn chạy trên Expo Web. Đăng nhập Google trên điện thoại chưa được kiểm thử.

---

## 3. Cài đặt và kiểm thử

Xem [hướng dẫn cài đặt](HUONG_DAN_CAI_DAT.md) để chạy trên Windows với PowerShell.

- **Cài từ GitHub** — Tạo cơ sở dữ liệu trống, chạy 6 migration bằng `npx.cmd prisma migrate deploy` rồi chạy `npm.cmd run prisma:seed` với hai biến mật khẩu ở mục 8. Cách này không cần tệp SQL.
- **Cài từ gói nộp** — Nếu có `VIVU_AI.sql`, khôi phục vào cơ sở dữ liệu mới theo mục 2 rồi thêm các điểm mới ở mục 3. Bỏ qua bước seed.
- **Cập nhật bản đã cài bằng Prisma Migrate** — Sau khi lấy mã mới, kiểm tra kết nối trong `backend/.env`, vào `backend` rồi chạy `npx.cmd prisma migrate deploy` và `npm.cmd run prisma:generate`. Migration mới thêm [cột ảnh cho đề xuất](backend/prisma/migrations/202612280001_suggestion_image/migration.sql) nếu cột này chưa tồn tại. Giữ nguyên dữ liệu hiện có.

- Bản demo dùng Node.js 24, PostgreSQL 18 và Expo SDK 58.
- Du khách dùng `dukhach@vivuai.vn` với mật khẩu `VivuUser@2026`.
- Quản trị viên dùng `admin@vivuai.vn` với mật khẩu `VivuAdmin@2026`.
- Chỉ dùng tài khoản trên trong CSDL thử nghiệm cục bộ. Không công khai máy chủ demo.
- Khi chưa cấu hình Gemini, lịch trình có thể dùng thuật toán dự phòng. Màn hình quét có ảnh minh họa. Chat và quét ảnh thật cần dịch vụ AI.

Sau khi hoàn tất thiết lập lần đầu, chạy `npm.cmd run dev` trong backend. Trong cửa sổ PowerShell tại mobile, đặt `$env:EXPO_PUBLIC_API_URL="http://localhost:4000/api"` rồi chạy `npm.cmd run web -- --port 8081`. Mở http://localhost:8081 để đăng nhập.

## 4. API và tài liệu

- Có thể kiểm tra API tại [đường dẫn trạng thái](http://localhost:4000/api/health) và [danh sách địa điểm](http://localhost:4000/api/places). Bộ yêu cầu `VivuAI.postman_collection.json` đi kèm gói nộp.
- [Biến môi trường API](backend/.env.example) và [biến môi trường ứng dụng](mobile/.env.example).
- [Tài liệu backend](docs/HOAN-BE-CORE.md).
- Kiểm thử bằng `npm test` trong backend và `npm run typecheck` trong mobile.
