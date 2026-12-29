# Vivu AI | Hướng dẫn cài đặt và sử dụng

Ứng dụng du lịch Đà Nẵng và Hội An. Bản demo dùng Expo Web, Express và PostgreSQL trên cùng máy. Đã thử với Windows, Node.js 24.14, PostgreSQL 18, Prisma 5.22, Expo SDK 58 và React Native 0.88.1.

## Chọn cách cài đặt

| Bạn đang dùng | Trình tự thao tác |
| --- | --- |
| Mã nguồn từ GitHub, không có tệp SQL | Mục 1 → tạo CSDL trống ở mục 2 → mục 3 → mục 8 → mục 4 → mục 5 |
| Bản có tệp `VIVU_AI.sql` | Mục 1 → mục 2 gồm cả bước nhập SQL → mục 3 → chạy API → mục 4 → mục 5 |

Chọn một trong hai cách trên cho lần cài đầu. Mục 6 hướng dẫn chạy lại. Mục 9 hướng dẫn kết nối Gemini.

## 1. Chuẩn bị

- Cài Node.js 24 kèm npm, PostgreSQL 18 kèm công cụ dòng lệnh. Khởi động dịch vụ PostgreSQL. Mở PowerShell, chạy lệnh trong từng khối theo thứ tự. Dừng lại nếu có lỗi.
- Nếu dùng gói nộp, giải nén `SOURCE_VIVU_AI.zip` và đặt `VIVU_AI.sql` cùng cấp với `backend` và `mobile`. Mở PowerShell tại thư mục này.
- Nếu tải từ [GitHub của nhóm](https://github.com/thanhvuvn/Travel), cài Git rồi chạy hai lệnh sau trong PowerShell. Kho mã nguồn có đủ 6 migration, bao gồm cột `suggestions.image`.

```powershell
git clone https://github.com/thanhvuvn/Travel.git
Set-Location Travel
```

- Dùng thư mục mã nguồn mới và cơ sở dữ liệu trống. Không nhập đè CSDL đang sử dụng. Cần Internet khi tải gói npm.

## 2. Tạo cơ sở dữ liệu và chọn nguồn dữ liệu

Mặc định PostgreSQL chạy tại 127.0.0.1 cổng 5432 với tài khoản postgres. Thay thông số nếu máy dùng cấu hình khác. Nhập mật khẩu PostgreSQL do bạn đặt khi cài lúc công cụ yêu cầu. Mật khẩu này khác mật khẩu đăng nhập app.

```powershell
$env:Path = "C:\Program Files\PostgreSQL\18\bin;" + $env:Path
node -v
npm.cmd -v
psql --version
createdb -h 127.0.0.1 -p 5432 -U postgres -E UTF8 vivu_demo
if ($LASTEXITCODE) { throw "Khong tao duoc database moi" }
```

**Nếu cài từ GitHub và không có tệp SQL**, chuyển sang mục 3. Chỉ chạy khối lệnh tiếp theo khi có tệp `VIVU_AI.sql` từ gói nộp.

```powershell
psql -X -h 127.0.0.1 -p 5432 -U postgres -d vivu_demo -v ON_ERROR_STOP=1 -1 -f .\VIVU_AI.sql
if ($LASTEXITCODE) { throw "Loi nhap SQL" }
psql -h 127.0.0.1 -p 5432 -U postgres -d vivu_demo -c "SELECT count(*) FROM places;"
```

Sau khi khôi phục, truy vấn trên trả về 22 địa điểm. Cơ sở dữ liệu có 5 tài khoản, 7 đánh giá, 1 đề xuất và 1 báo cáo đóng cửa. SQL có sẵn cấu trúc, dữ liệu và mật khẩu băm. Không cần chạy lại seed hoặc db push.

## 3. Cấu hình máy chủ trong cửa sổ thứ nhất

Từ thư mục gốc, chạy các lệnh sau để cài thư viện và tạo `backend/.env` cho máy cá nhân. Không đưa tệp này lên Git. Nếu đã có `.env`, hãy giữ nguyên tệp và kiểm tra cấu hình trước khi tiếp tục.

```powershell
cd backend
if (Test-Path .env) { throw "Da co .env" }
$cred = Get-Credential -UserName postgres -Message "PostgreSQL local"
$pw = [uri]::EscapeDataString($cred.GetNetworkCredential().Password)
$db = "postgresql://postgres:${pw}@127.0.0.1:5432/vivu_demo"
$key = node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
@(
  "DATABASE_URL=$db"
  "DIRECT_URL=$db"
  "JWT_SECRET=$key"
  "NODE_ENV=development"
  "PORT=4000"
  "PLACE_UPLOAD_DIR=var/place-images"
) | Set-Content -Encoding ASCII .env
New-Item -ItemType Directory -Force var/place-images
Copy-Item public/images/*.jpg var/place-images/
npm.cmd ci
npm.cmd run prisma:generate
```

**Nếu cơ sở dữ liệu còn trống**, đi đến mục 8 để chạy migration, nạp dữ liệu và khởi động API.

**Nếu đã nhập tệp SQL**, chạy các lệnh sau trong `backend` rồi chuyển sang mục 4. Lệnh đầu bổ sung 28 địa điểm vào bộ dữ liệu 22 điểm, giữ nguyên các điểm đã có. Với CSDL đã cập nhật, lệnh sẽ bỏ qua các điểm trùng. Xem [danh mục và nguồn ảnh](docs/DIA_DIEM.md).

```powershell
npm.cmd run places:import
if ($LASTEXITCODE) { throw "Loi bo sung dia diem" }
npm.cmd run dev
```

Mở http://localhost:4000/api/health để kiểm tra API. Đường dẫn http://localhost:4000/api/places trả về danh sách địa điểm. Giữ cửa sổ này chạy. Thư mục var/place-images phục vụ ảnh địa điểm của bản SQL từ máy cục bộ.

## 4. Khởi động giao diện trong cửa sổ thứ hai

Từ thư mục gốc, chạy các lệnh sau và mở http://localhost:8081.

```powershell
cd mobile
npm.cmd ci
$env:EXPO_PUBLIC_API_URL="http://localhost:4000/api"
npm.cmd run web -- --port 8081
```

Trên Android hoặc iOS, kết nối cùng Wi-Fi với máy chủ và cài Expo Go tương thích SDK 58. Dùng ipconfig tìm IPv4 của máy, thay localhost trong EXPO_PUBLIC_API_URL bằng IPv4 đó, sau đó chạy `npx.cmd expo start --lan -c`. Quét mã QR hiện trên terminal. Chỉ mở cổng trong mạng riêng tin cậy. Dùng bản web nếu Expo Go không tương thích.

## 5. Tài khoản và mật khẩu thử nghiệm

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Du khách | dukhach@vivuai.vn | VivuUser@2026 |
| Quản trị viên | admin@vivuai.vn | VivuAdmin@2026 |

Hai tài khoản trên đã được thử bằng API với bản SQL nộp kèm. Khi mở mục thống kê, API cho phép quản trị viên truy cập và từ chối tài khoản du khách. Để trống mã xác thực admin trong bản này. Không dùng thông tin demo khi triển khai công khai.

- Du khách chọn Đăng nhập, chọn vùng và danh mục ở Khám phá. Mở Tạo lịch, chọn số ngày, số người, ngân sách và thời tiết. Nhấn tạo, xem từng ngày rồi chọn Lưu lịch trình. Mở mục Lịch trình đã lưu trong tab Lịch trình để xem lại.
- Quản trị viên mở cửa sổ riêng tư hoặc đăng xuất tài khoản du khách trước khi đăng nhập. Xem thống kê, danh sách địa điểm, đề xuất, báo cáo và tài khoản. Thao tác duyệt hoặc khóa sẽ thay đổi dữ liệu.
- Khi chưa cấu hình Gemini, chức năng lập lịch có thể dùng thuật toán dự phòng từ dữ liệu mẫu. Chat và nhận diện ảnh thật cần dịch vụ AI. Đăng nhập Google cần cấu hình OAuth. Bản đồ và dự báo thời tiết cần mạng. Xem backend/.env.example và mobile/.env.example để cấu hình thêm. Chỉ đặt khóa bí mật ở backend.

## 6. Kiểm tra và xử lý lỗi

Khi chạy lại, giữ dịch vụ PostgreSQL hoạt động. Không tạo lại cơ sở dữ liệu, nhập lại SQL hoặc tạo lại tệp .env. Mở hai cửa sổ PowerShell mới ở thư mục gốc và chạy mỗi khối trong một cửa sổ riêng.

Cửa sổ máy chủ

```powershell
Set-Location backend
npm.cmd run dev
```

Cửa sổ giao diện

```powershell
Set-Location mobile
$env:EXPO_PUBLIC_API_URL="http://localhost:4000/api"
npm.cmd run web -- --port 8081
```


- API báo lỗi kết nối thì kiểm tra dịch vụ PostgreSQL, cổng và mật khẩu trong DATABASE_URL và DIRECT_URL. Nếu cổng 8081 đang bận, dừng phiên Expo cũ hoặc dùng 8082.
- Nếu ảnh trắng, kiểm tra http://localhost:4000/api/place-images/dn01.jpg và bước sao chép ảnh. Nếu giao diện chưa cập nhật địa chỉ API, chạy `npx.cmd expo start --web -c`.
- Kiểm thử bằng `npm.cmd test` tại backend và `npm.cmd run typecheck` tại mobile. Dừng mỗi tiến trình bằng Ctrl+C. Lần sau chỉ cần chạy lại API và giao diện.

### Kiểm tra kết nối Supabase

Nếu dùng Supabase và thấy lỗi `tenant/user not found`, mở [Dashboard](https://supabase.com/dashboard/projects) và chọn đúng dự án. Nếu dự án hiển thị **Paused**, chọn **Restore project** và chờ dự án hoạt động trở lại. Trong **Connect**, đối chiếu tên máy chủ và tên người dùng với cấu hình ở `backend/.env`. Không tự suy ra địa chỉ máy chủ từ tên vùng. Xem [hướng dẫn xử lý lỗi của Supabase](https://supabase.com/kb/troubleshooting/tenant-or-user-not-found).

Với cấu hình dùng chung pooler, đặt `DATABASE_URL` theo **Transaction pooler** (cổng 6543, giữ `pgbouncer=true` cho Prisma 5) và `DIRECT_URL` theo **Session pooler** (cổng 5432). Dùng cùng dự án cho cả hai. Giữ mật khẩu và chuỗi kết nối trong cấu hình riêng của máy chủ.

Nếu dự án đã cấp tài khoản riêng cho ứng dụng, dùng tên đăng nhập dạng `vivu_backend.PROJECT_REF` trên cả hai cổng. Thay `PROJECT_REF` bằng mã dự án, dùng đúng mật khẩu của tài khoản này và mã hóa các ký tự đặc biệt trong mật khẩu theo định dạng URL. Xem mẫu kết nối SSL trong [backend/.env.example](backend/.env.example). Tài khoản chạy ứng dụng chỉ có quyền thao tác dữ liệu, nên các thay đổi cấu trúc bảng cần được triển khai riêng bằng tài khoản quản trị CSDL.

Nếu dùng Supabase Auth, đặt `EXPO_PUBLIC_SUPABASE_URL` trong `mobile/.env` và `SUPABASE_AUTH_URL` trong `backend/.env` cùng trỏ đến URL API của dự án. Khai báo `SUPABASE_PUBLISHABLE_KEY` trong `backend/.env`. Đăng nhập Google qua Supabase cần bật nhà cung cấp Google và cấu hình URL chuyển hướng cho ứng dụng.

Khởi động lại backend rồi mở `http://localhost:4000/api/places` để kiểm tra truy vấn dữ liệu. Đường dẫn `/api/health` chỉ kiểm tra máy chủ HTTP. Khi truy vấn thành công, chạy `npm.cmd run places:import` trong `backend` để bổ sung các địa điểm còn thiếu. Không nạp lại toàn bộ dữ liệu mẫu trên CSDL online.

## 7. Thử API với Postman

Nếu có gói nộp, nhập tệp `VivuAI.postman_collection.json` vào Postman. Khi chỉ dùng mã từ GitHub, có thể bỏ qua bước này. Biến collection `network` mặc định là `http://localhost:4000/api`. Gửi tuần tự từ trên xuống. Hai yêu cầu đăng nhập lưu token trong biến collection ở máy thử. Không chia sẻ bản xuất chứa token sau khi chạy.

## 8. Tạo CSDL từ mã nguồn khi không có tệp SQL

Chạy khối lệnh sau tại `backend` ngay sau mục 3, trên cơ sở dữ liệu cục bộ mới tạo. Hai mật khẩu bên dưới chỉ dùng để thử nghiệm trên máy cá nhân. Ảnh của dữ liệu seed được tải từ GitHub và các trang du lịch nên cần kết nối mạng.

```powershell
npx.cmd prisma migrate deploy
if ($LASTEXITCODE) { throw "Loi chay migration" }
$env:SEED_USER_PASSWORD="VivuUser@2026"
$env:SEED_ADMIN_PASSWORD="VivuAdmin@2026"
npm.cmd run prisma:seed
if ($LASTEXITCODE) { throw "Loi nap du lieu mau" }
npm.cmd run dev
```

Khi nạp dữ liệu thành công, cơ sở dữ liệu có 50 địa điểm và 5 tài khoản. Giữ cửa sổ này chạy, mở http://localhost:4000/api/health để kiểm tra rồi quay lại mục 4 để khởi động giao diện.

## 9. Chạy ba chức năng Gemini trong video

Bản ghi sử dụng Gemini cho hỏi đáp, nhận diện ảnh và lập lịch trình. Mã nguồn và tệp SQL không chứa khóa dịch vụ. Để tái hiện, dùng khóa của riêng bạn có quyền gọi mô hình và còn hạn mức. Việc gửi yêu cầu có thể phát sinh chi phí.

1. Mở backend/.env đã tạo ở mục 3. Thêm hai dòng dưới đây và thay phần trong ngoặc nhọn bằng khóa của bạn. Nếu biến đã có thì sửa dòng hiện tại.

```dotenv
GEMINI_API_KEY=<khoa_cua_ban>
GEMINI_MODEL=gemini-3.5-flash-lite
```

2. Khởi động lại API bằng `npm.cmd run dev` trong backend. Giữ khóa ở máy chủ, không đặt vào mobile, không ghi vào README hoặc đưa .env lên GitHub.
3. Đăng nhập tài khoản du khách. Mở Vivu AI và hỏi món ăn dưới 100.000 đồng tại Đà Nẵng. Vào Quét AI, chọn Tải ảnh lên rồi chọn backend/public/images/dn01.jpg. Tại Tạo lịch, chọn 2 ngày, 2 người, ngân sách 3 triệu đồng và thời tiết dịu mát.
4. Để kiểm tra nguồn kết quả trên web, mở Developer Tools, chọn Network, xem Response của từng yêu cầu POST tới /api/ai/chat, /api/ai/vision và /api/ai/plan. Khi data.source bằng gemini thì mô hình đã trả kết quả. Các giá trị fallback hoặc unavailable cho biết chưa có kết quả từ mô hình. Ảnh mẫu có sẵn không thay thế thao tác tải tệp.
5. Nếu mô hình tạm quá tải, hãy thử lại sau. Kiểm tra kết nối, quyền truy cập mô hình và hạn mức nếu lỗi lặp lại. Kết quả và giá ước tính có thể khác video.

Các tình huống kiểm duyệt và đóng cửa trong video sử dụng bản sao thử nghiệm có bổ sung dữ liệu minh họa. File SQL khởi tạo giữ nguyên dữ liệu gốc. Chỉ dùng dữ liệu mẫu khi thử xóa đánh giá hoặc khôi phục danh mục.
