# Vivu AI API

Express, TypeScript và Prisma kết nối PostgreSQL. Chạy lệnh trong thư mục `backend`. Xem [hướng dẫn cài đặt](../HUONG_DAN_CAI_DAT.md) để chọn giữa CSDL trống, bản sao SQL và CSDL đã triển khai.

## Chạy cục bộ

1. Cài thư viện bằng `npm ci`. Tạo `.env` từ [mẫu](.env.example) và thay cấu hình kết nối cùng `JWT_SECRET`. Không ghi đè tệp có sẵn.
2. Chạy `npm run prisma:generate`. Với CSDL trống, chạy `npx prisma migrate deploy`, tự đặt hai mật khẩu mẫu rồi chạy `npm run prisma:seed` theo mục 8 của hướng dẫn. Chỉ seed trên PostgreSQL thử nghiệm cục bộ.
3. Chạy `npm run dev`. Kiểm tra `GET /api/health` và `GET /api/places` trên cổng 4000.

## Kiểm thử và triển khai

- `npm run typecheck`, `npm test` và `npm run build` kiểm tra kiểu dữ liệu, hành vi API và biên dịch TypeScript. `npm start` chạy máy chủ đã biên dịch.
- Giữ thư mục `public/images` cùng cấp với `dist`. Chạy từ thư mục gốc của backend để Sharp đọc được ảnh tham chiếu.
- `GET /api/changes` theo dõi địa điểm đang hiện và đánh giá đã duyệt. `GET /api/admin/changes` yêu cầu phiên quản trị. Truyền mã phiên bản qua `?since=` để chờ thay đổi. Khi hết thời gian chờ, client tiếp tục truy vấn.
- `npm run places:import` bổ sung các điểm chưa có trong gói 28 địa điểm. Thao tác khôi phục danh mục mẫu chỉ áp dụng cho CSDL cục bộ. Không dùng `migrate reset` trên CSDL có dữ liệu cần giữ.
- Cấu hình HTTPS, proxy, ảnh tải lên, Supabase và Gemini theo [hướng dẫn](../HUONG_DAN_CAI_DAT.md). Không đưa tệp môi trường, thông tin đăng nhập hay khóa dịch vụ vào Git.
