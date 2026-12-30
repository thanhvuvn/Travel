# Vivu AI – Trợ lý du lịch Đà Nẵng và Hội An

Vivu AI hỗ trợ tìm điểm đến, tạo lịch trình theo ngày và chia chi phí cho nhóm. Ứng dụng dùng chung mã nguồn cho web, Android và iOS.

[Cài đặt từ đầu](HUONG_DAN_CAI_DAT.md) · [API](backend/README.md) · [Danh mục địa điểm](docs/DIA_DIEM.md)

---

## 1. Giới thiệu ứng dụng

Bộ dữ liệu mẫu gồm 50 địa điểm, trong đó có 28 điểm ở Đà Nẵng và 22 điểm ở Hội An. Máy chủ đối chiếu các mã điểm do Gemini đề xuất với danh mục đang hiển thị. Giá và thời gian di chuyển là các giá trị ước tính.

Nếu đã có bộ dữ liệu 22 điểm, chạy `npm.cmd run places:import` trong thư mục `backend` để bổ sung các điểm còn thiếu. Xem [danh sách điểm mới và nguồn tham khảo](docs/DIA_DIEM.md).

### Chức năng chính

- **Khám phá và bản đồ**
  - Chuyển giữa các thẻ Khám phá, Tạo lịch, Lịch trình, Quét AI và Cá nhân.
  - Xem địa điểm và lộ trình từng ngày trên bản đồ với nguồn nền dự phòng.
  - Mục Quanh bạn sử dụng vị trí thiết bị khi được phép. Nếu chưa có vị trí đủ chính xác, app ẩn khoảng cách.
  - Ứng dụng tính quãng đường theo mạng đường bộ Đà Nẵng – Hội An ngay trên máy. Mô hình có xét đường một chiều, chưa xét ùn tắc và lệnh cấm rẽ. Các điểm quá xa đường xe chạy sẽ không có số đo.

- **Thời tiết và ngày đi**
  - Xem dự báo theo khu vực hoặc theo vị trí thiết bị sau khi cấp quyền. Dữ liệu thời tiết do Open-Meteo cung cấp.
  - Chọn chuyến đi từ 1 đến 7 ngày. Dự báo chi tiết phụ thuộc vào dữ liệu trong 16 ngày tới.

- **Lịch trình, trợ lý AI và chi phí**
  - Ứng dụng cảnh báo khi giờ ghé không phù hợp với giờ mở cửa. Người dùng có thể yêu cầu sắp xếp lại các điểm hoặc thay địa điểm.
  - Tự động sửa giờ trong ngày theo giờ mở cửa, giữ thứ tự và thời lượng tham quan nếu có phương án phù hợp.
  - Hỏi trợ lý về món ăn, ngân sách và địa điểm, sau đó thêm gợi ý phù hợp vào lịch.
  - Chọn từ 1 đến 50 người, cộng các khoản chi chung và sao chép bảng chia tiền.
  - In phiếu dự trù chi phí. Thành viên có thể lưu lịch, tạo liên kết chỉ đọc trong 7 ngày và thu hồi sớm.

- **Nhận diện hình ảnh**
  - Chụp hoặc tải ảnh để nhận diện món ăn, danh thắng và tìm địa điểm phù hợp. Với 7 cây cầu có ảnh tham chiếu, máy chủ đối chiếu đặc điểm kết cấu và độ tương đồng hình ảnh. Có thể quét lại khi chưa nhận diện được. Ảnh mẫu có sẵn chỉ dùng minh họa.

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

## 2. Công nghệ và mã nguồn

| Thành phần | Công nghệ và tài liệu |
| --- | --- |
| [Ứng dụng](mobile) | React Native, Expo SDK 58, TypeScript, Expo Location, Image Picker, SecureStore và Leaflet |
| [Máy chủ](backend/README.md) | Node.js, Express, Prisma 5, PostgreSQL, Sharp và Gemini |
| Xác thực | Email và mật khẩu, Google, Supabase Auth, cookie HttpOnly trên web và JWT trên điện thoại |
| [Đường bộ](mobile/tools/ROAD_DATA.md) | [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), giấy phép ODbL 1.0, dữ liệu Việt Nam từ [Geofabrik](https://download.geofabrik.de/asia/vietnam.html) |

## 3. Cài đặt

Lần đầu sử dụng, làm theo [hướng dẫn cài đặt](HUONG_DAN_CAI_DAT.md). Bản thử dùng Windows, Node.js 24 và PostgreSQL 18.

- **Từ GitHub** — Tạo CSDL trống, áp dụng migration rồi seed theo mục 8. Tự đặt mật khẩu cho hai vai trò khi seed.
- **Từ gói SQL** — Nhập bản sao vào CSDL mới rồi làm theo mục 3. Giữ nguyên tài khoản của bản sao và bỏ qua bước seed.
- **Cập nhật bản đang dùng** — Sao lưu CSDL, kiểm tra đúng môi trường rồi chạy `npx.cmd prisma migrate deploy` bằng tài khoản có quyền triển khai. Chạy `npm.cmd run prisma:generate` trong `backend`. Tránh khởi tạo lại dữ liệu.

### Chạy lại sau khi cài đặt

Mở hai cửa sổ PowerShell tại thư mục gốc. Ở cửa sổ thứ nhất, chạy API.

```powershell
Set-Location backend
npm.cmd run dev
```

Ở cửa sổ thứ hai, chạy giao diện web.

```powershell
Set-Location mobile
$env:EXPO_PUBLIC_API_URL = "http://localhost:4000/api"
npm.cmd run web -- --port 8081
```

Mở [Vivu AI](http://localhost:8081). Kiểm tra [trạng thái máy chủ](http://localhost:4000/api/health) và [danh mục địa điểm](http://localhost:4000/api/places).

### Android và đồng bộ dữ liệu

Bản Android 1.0.6 dùng API HTTPS và có thể chạy độc lập qua Wi-Fi hoặc mạng di động. Mục 10 và 11 trong hướng dẫn trình bày cách tạo APK, cấu hình đăng nhập Google và kiểm tra đồng bộ.

Khi web quản trị và APK sử dụng cùng CSDL, ứng dụng đang mở tự tải lại danh mục sau khi quản trị viên chỉnh sửa. Đánh giá mới chỉ hiển thị công khai khi được duyệt. Máy chủ dùng HTTP long polling. Độ trễ phụ thuộc kết nối mạng.

## 4. Kiểm thử

Từ thư mục gốc, chạy lần lượt sau khi đã cài thư viện cho cả hai phần.

```powershell
Set-Location backend
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
Set-Location ../mobile
npm.cmd run typecheck
npm.cmd run lint
node -r ../backend/node_modules/tsx/dist/cjs/index.cjs --test tools/roads.test.cjs
```

Không đưa khóa Gemini, khóa ký APK, mật khẩu, chuỗi kết nối thật, tệp SQL riêng hay token đăng nhập vào Git. Mọi biến có tiền tố `EXPO_PUBLIC_` đều có thể được đọc từ bản ứng dụng. Xem [mẫu cấu hình backend](backend/.env.example) và [mẫu cấu hình mobile](mobile/.env.example).
