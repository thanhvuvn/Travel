# Vivu AI | Hướng dẫn cài đặt và sử dụng

Ứng dụng du lịch Đà Nẵng và Hội An. Bản demo dùng Expo Web, Express và PostgreSQL trên cùng máy. Đã thử với Windows, Node.js 24.14, PostgreSQL 18, Prisma 5.22, Expo SDK 58 và React Native 0.88.1.

## Chọn cách cài đặt

| Bạn đang dùng | Trình tự thao tác |
| --- | --- |
| Mã nguồn từ GitHub, không có tệp SQL | Mục 1 → tạo CSDL trống ở mục 2 → mục 3 → mục 8 → mục 4 → mục 5 |
| Bản có tệp `VIVU_AI.sql` | Mục 1 → mục 2 gồm cả bước nhập SQL → mục 3 → chạy API → mục 4 → mục 5 |

Chọn một cách cài cho lần đầu. Mục 6 hướng dẫn chạy lại. Mục 9 trình bày cấu hình Gemini. Mục 10 hướng dẫn tạo APK kết nối API online, mục 11 là bảng kiểm tra trên web và điện thoại.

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

Kiểm tra số bản ghi theo phiên bản tệp SQL được cấp. Nếu tệp chứa 22 điểm ban đầu, chạy bước nhập bổ sung ở mục 3 để có 50 điểm. Giữ lại tài khoản có trong bản sao. Không chạy lại seed hoặc db push trên CSDL vừa khôi phục.

## 3. Cấu hình máy chủ trong cửa sổ thứ nhất

Từ thư mục gốc, chạy các lệnh sau để cài thư viện và tạo `backend/.env` cho máy cá nhân. Không đưa tệp này lên Git. Nếu đã có `.env`, hãy giữ nguyên tệp và kiểm tra cấu hình trước khi tiếp tục.

```powershell
Set-Location backend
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
Remove-Variable cred,pw,db,key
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
Set-Location mobile
npm.cmd ci
$env:EXPO_PUBLIC_API_URL="http://localhost:4000/api"
npm.cmd run web -- --port 8081
```

Trên Android hoặc iOS, kết nối cùng Wi-Fi với máy chủ và cài Expo Go tương thích SDK 58. Dùng ipconfig tìm IPv4 của máy, thay localhost trong EXPO_PUBLIC_API_URL bằng IPv4 đó, sau đó chạy `npx.cmd expo start --lan -c`. Quét mã QR hiện trên terminal. Chỉ mở cổng trong mạng riêng tin cậy. Dùng bản web nếu Expo Go không tương thích.

## 5. Tài khoản dùng thử và cách sử dụng

| Vai trò | Email mẫu khi seed cục bộ | Mật khẩu |
| --- | --- | --- |
| Du khách | `dukhach@vivuai.vn` | Giá trị tự đặt cho `SEED_USER_PASSWORD` ở mục 8 |
| Quản trị viên | `admin@vivuai.vn` | Giá trị tự đặt cho `SEED_ADMIN_PASSWORD` ở mục 8 |

Nếu nhập SQL hoặc dùng hệ thống online, hãy dùng tài khoản do người quản trị môi trường đó cấp riêng. Không dùng mật khẩu thử nghiệm cho dịch vụ công khai. Nếu tài khoản bật xác thực hai bước, nhập thêm mã xác thực hiện tại.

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

Chạy trong thư mục `backend` sau mục 3, chỉ với PostgreSQL cục bộ mới tạo. Khi được hỏi, tự đặt hai mật khẩu khác nhau và lưu trong trình quản lý mật khẩu. Chọn từ 12 ký tự và tối đa 72 byte UTF-8. Dữ liệu mẫu tải ảnh từ các nguồn bên ngoài nên cần kết nối mạng.

```powershell
npx.cmd prisma migrate deploy
if ($LASTEXITCODE) { throw "Loi chay migration" }
$env:SEED_ADMIN_PASSWORD = (Get-Credential -UserName admin@vivuai.vn -Message "Đặt mật khẩu admin cục bộ").GetNetworkCredential().Password
$env:SEED_USER_PASSWORD = (Get-Credential -UserName dukhach@vivuai.vn -Message "Đặt mật khẩu du khách cục bộ").GetNetworkCredential().Password
try {
  if (!$env:SEED_ADMIN_PASSWORD -or !$env:SEED_USER_PASSWORD -or $env:SEED_ADMIN_PASSWORD -eq $env:SEED_USER_PASSWORD) { throw "Kiểm tra hai mật khẩu" }
  npm.cmd run prisma:seed
  if ($LASTEXITCODE) { throw "Lỗi nạp dữ liệu mẫu" }
} finally {
  Remove-Item Env:SEED_ADMIN_PASSWORD,Env:SEED_USER_PASSWORD -ErrorAction SilentlyContinue
}

npm.cmd run dev
```

Khi nạp dữ liệu thành công, cơ sở dữ liệu có 50 địa điểm và 5 tài khoản. Giữ cửa sổ này chạy, mở http://localhost:4000/api/health để kiểm tra rồi quay lại mục 4 để khởi động giao diện.

## 9. Chạy ba chức năng Gemini trong video

Dùng khóa Gemini của riêng bạn có quyền gọi mô hình và còn hạn mức. Việc gọi dịch vụ có thể phát sinh chi phí. Khi quét ảnh thật, backend gửi ảnh đến dịch vụ AI. Chỉ thử với ảnh bạn được phép sử dụng.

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

## 10. Chạy APK độc lập và cấu hình Google

### Chuẩn bị API online

- Máy chủ cần có tên miền HTTPS và truy cập được PostgreSQL. Với Railway, chọn thư mục dịch vụ `/backend`. Cài cả thư viện phục vụ biên dịch. Dùng `npm ci --include=dev && npm run prisma:generate && npm run build` khi build và `npm start` khi chạy. Giữ thư mục `public/images` để đối chiếu ảnh cầu.
- Đặt biến môi trường trên dịch vụ theo [mẫu backend](backend/.env.example). Chọn `NODE_ENV=production`, cung cấp `DATABASE_URL`, `DIRECT_URL` và `JWT_SECRET` riêng. Máy chủ đọc `PORT` do nền tảng cấp. Chỉ đặt `TRUSTED_PROXY=1` nếu mọi yêu cầu đi qua đúng một proxy tin cậy có xử lý tiêu đề chuyển tiếp.
- Khai báo chính xác các origin web được phép trong `CORS_ORIGINS`, phân tách bằng dấu phẩy. APK dùng API trực tiếp. Web cục bộ ở mục 4 gọi backend cục bộ.
- Dùng Supabase Storage hoặc đặt `PLACE_UPLOAD_DIR` trên ổ lưu trữ bền vững cho ảnh người dùng tải lên. Nếu có nhiều backend, các máy chủ cần đọc được cùng kho ảnh. Hai máy chủ sử dụng cùng CSDL vẫn có thể lưu ảnh ở hai thư mục riêng.
- Kiểm tra `/api/health` và `/api/places` bằng tên miền HTTPS trước khi đóng gói. Không chạy seed trên Railway hoặc Supabase.

### Đăng nhập Google

1. Đặt mã ứng dụng OAuth web ở `GOOGLE_CLIENT_ID` phía backend và `EXPO_PUBLIC_GOOGLE_CLIENT_ID` phía mobile. Với web, cấu hình đúng origin và URL chuyển hướng mà ứng dụng gửi cho Google.
2. Đối với APK dùng Supabase, bật Google trong Authentication. Nhập Client ID và Client Secret trong cấu hình nhà cung cấp. Thêm URL callback của Supabase dạng `https://<project-ref>.supabase.co/auth/v1/callback` vào danh sách redirect URI của Google.
3. Thêm `vivuai://auth/callback` vào Redirect URLs trên Supabase. Cấu hình URL dự án và khóa publishable như mục 6. App chuyển mã PKCE cho backend để đổi phiên. Không đưa Client Secret vào ứng dụng.
4. Nếu thử qua Expo Go, dùng đúng địa chỉ `exp://<IP-LAN>:<cổng>/--/auth/callback` của phiên Expo hiện tại. Khi IP thay đổi cần kiểm tra lại URL. Ưu tiên thử luồng đăng nhập cuối cùng trên APK.

### Tạo APK riêng

Cấu hình [EAS preview](mobile/eas.json) tạo APK cài trực tiếp. Từ thư mục `mobile`, đăng nhập tài khoản Expo của bạn và liên kết dự án của bạn.

```powershell
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest init
```

Trong môi trường **preview** của dự án EAS, đặt `EXPO_PUBLIC_API_URL` thành URL API HTTPS có đuôi `/api`. Nếu dùng Google, đặt thêm `EXPO_PUBLIC_GOOGLE_CLIENT_ID` và `EXPO_PUBLIC_SUPABASE_URL`. Không dùng localhost hoặc IP LAN cho APK online.

```powershell
npx.cmd eas-cli@latest build --platform android --profile preview
```

Tải APK từ trang kết quả build. Mã nguồn dùng gói `vn.vivuai.travel.preview`. Để cài đè, cần đúng mã gói, khóa ký cũ và mã phiên bản tương thích. Khi tạo bản độc lập với khóa khác, nên chọn tên gói riêng trước khi build. Kho mã nguồn không chứa khóa ký của bản đã phát hành.

## 11. Kiểm tra sau cài đặt

| Tình huống | Kết quả cần kiểm tra |
| --- | --- |
| Web admin và APK cùng môi trường | Đăng nhập bằng hai tài khoản khác vai trò. Trong CSDL thử nghiệm, sửa tên một địa điểm rồi lưu. Khi APK đang mở, danh sách tự cập nhật. Khôi phục tên sau khi thử. |
| Đánh giá từ điện thoại | Hộp thư admin cập nhật. Chỉ sau khi duyệt, nội dung mới xuất hiện công khai. |
| GPS | Vào Khám phá, chọn Bật định vị và cấp quyền vị trí chính xác khi dùng app. Từ chối quyền thì app phải ẩn khoảng cách. |
| Bản đồ | Xem đường nối giữa các điểm. Khi thiếu dữ liệu đường bộ, app báo chưa có tuyến. Ảnh nền bản đồ cần Internet. [Dữ liệu tuyến đường](mobile/tools/ROAD_DATA.md) đi kèm ứng dụng. |
| Sửa giờ | Xếp Cơm gà Bà Buội lúc 19:00–20:30 với giờ đóng cửa 20:00. Nếu còn đủ thời gian, bấm Tự động sửa giờ sẽ chuyển thành 18:30–20:00. |
| Quét AI | Thử `backend/public/images/dn09.jpg` cho Cầu Sông Hàn và `dn10.jpg` cho Cầu Trần Thị Lý. Nếu trùng ảnh mẫu, điểm hiển thị đo độ tương đồng. Nếu không có kết quả, app cho phép quét lại. |

Nếu web không đồng bộ với APK, kiểm tra URL API, dự án PostgreSQL và phiên bản backend ở cả hai phía. Bản APK online không tự chuyển sang CSDL PostgreSQL cục bộ trên laptop. Phiên quản trị cần quyền admin để đọc `/api/admin/changes`. Khi không có thay đổi, yêu cầu chờ phản hồi là hành vi bình thường.
