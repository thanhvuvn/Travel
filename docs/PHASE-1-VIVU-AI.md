# Giai đoạn 1 — Vivu AI và bản đồ

## Chức năng

- `POST /api/ai/chat` đọc toàn bộ địa điểm `is_active=true` qua Prisma từ PostgreSQL/Supabase. Bộ seed có 16 địa điểm; API tự nhận địa điểm mới được quản trị viên thêm, không giới hạn cứng ở 16.
- Gemini mặc định `gemini-3.5-flash-lite`, dùng lịch sử tối đa 12 tin và thời tiết hiện tại Đà Nẵng/Hội An từ Open-Meteo (cache 10 phút, timeout 4 giây). Không dùng thời tiết hiện tại làm dự báo ngày đi trong tương lai.
- Trả cả `reply.vi` và `reply.en`. JSON Schema giới hạn ID theo catalog, backend kiểm tra lại và trả đối tượng địa điểm từ DB. Quy tắc trợ lý được truyền bằng `systemInstruction`, tách khỏi dữ liệu người dùng.
- Ghi metadata vào `ai_logs` với `endpoint=chat`, trạng thái, thời gian và số token; không lưu nội dung chat. Ghi log là best-effort khi database gặp lỗi.
- Bong bóng tại Khám phá mở chat có câu hỏi nhanh, đổi VI/EN, thử lại/sửa câu hỏi khi lỗi, thông tin thời tiết và thẻ địa điểm. Chọn ngày rồi thêm vào lịch; chưa có lịch sẽ tạo ngày 1. Chặn trùng địa điểm trong cùng ngày.
- Khám phá có bản đồ ghim các địa điểm; từng ngày trong Lịch trình có bản đồ theo thứ tự ghé. Leaflet/OpenStreetMap hiển thị trong iframe trên web và WebView trên điện thoại. Đường nét đứt nối điểm, chưa phải tuyến đường theo mạng lưới giao thông. Cần mạng để tải Leaflet và tiles.

## Cấu hình chạy thật

Tạo `backend/.env` từ `.env.example` khi chưa có. Điền riêng trên máy/server, không commit khóa:

```dotenv
DATABASE_URL="<PostgreSQL connection string từ Supabase>"
DIRECT_URL="<Direct/session connection string từ Supabase>"
JWT_SECRET="<chuỗi ngẫu nhiên riêng tối thiểu 32 bytes>"
GEMINI_API_KEY="<khóa Gemini>"
GEMINI_MODEL="gemini-3.5-flash-lite"
CORS_ORIGINS="http://localhost:8081,http://localhost:19006"
```

DB cần có các bảng theo `backend/prisma/schema.prisma`, bao gồm `places` và `ai_logs`. Đối với DB Supabase đã có dữ liệu, kiểm tra schema và migration trước khi triển khai; không reset/seed lại DB remote. Giai đoạn này không thêm bảng hoặc migration.

Có thể thay khóa trực tiếp trên backend bằng proxy Supabase: cấu hình `SUPABASE_GEMINI_FUNCTION_URL` và `GEMINI_PROXY_TOKEN`; đặt `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_PROXY_TOKEN` trong secrets của Edge Function. Deploy phiên bản `supabase/functions/gemini-proxy/index.ts` đi kèm để nhận system instruction và JSON Schema. Token proxy chỉ ở backend, không đưa vào app. Nếu có cả hai cấu hình, backend ưu tiên khóa Gemini trực tiếp.

Tạo `mobile/.env` từ `.env.example`, đặt `EXPO_PUBLIC_API_URL=http://<IP-LAN-máy-backend>:4000/api` khi dùng điện thoại cùng mạng. Web trên cùng máy có thể dùng `http://localhost:4000/api`. Bổ sung origin web thực tế vào `CORS_ORIGINS` nếu đổi cổng/domain.

Chạy tại hai terminal PowerShell:

```powershell
cd backend
npm.cmd run prisma:generate
npm.cmd run dev
```

```powershell
cd mobile
npm.cmd run web
# Hoặc npm.cmd start để mở bằng thiết bị
```

## API

```json
{
  "message": "Có quán nào rẻ hơn không?",
  "lang": "vi",
  "history": [
    { "role": "user", "content": "Gợi ý món ăn Đà Nẵng" },
    { "role": "assistant", "content": "Bạn muốn ăn sáng hay ăn tối?" }
  ]
}
```

Response envelope: `{ "success": true, "data": { "source": "gemini", "reply": { "vi": "...", "en": "..." }, "places": [], "weather": null } }`. `places` chứa các bản ghi thật; `weather` có source, fetchedAt và locations khi dịch vụ thời tiết hoạt động. `source=unavailable` khi thiếu cấu hình/quota/lỗi Gemini hoặc câu trả lời không hợp lệ; `source=empty` khi DB không có địa điểm đang hoạt động. Không coi HTTP 200 là đã gọi Gemini thành công: kiểm tra `source`.

Tin nhắn tối đa 2.000 ký tự, mỗi tin lịch sử tối đa 4.000 ký tự. HTTP 400 cho dữ liệu sai, 429 khi giới hạn 15 yêu cầu/phút/IP hoặc 8 yêu cầu đồng thời/process; 500 khi DB không đọc được. Rate limit hiện tại theo process, cần shared store khi chạy nhiều instance.

## Kiểm thử

```powershell
cd backend
npm.cmd test
npm.cmd run build
```

```powershell
cd mobile
npm.cmd run typecheck
npm.cmd run lint
```

Test backend dùng dependencies giả lập, không tiêu quota Gemini hoặc ghi vào Supabase. Trước nghiệm thu trên cấu hình thật:

1. `GET /api/places` kiểm tra 16 địa điểm đang hoạt động trong DB dự kiến; API chat không sử dụng seed như fallback.
2. Hỏi “Ăn gì ở Đà Nẵng dưới 100.000đ?”, tiếp tục “Còn Hội An thì sao?”, đổi VI/EN và kiểm tra thẻ khớp DB.
3. Chọn ngày, bấm thêm địa điểm hai lần và xác nhận chỉ có một bản ghi trong ngày. Bấm Xem chi tiết và Xem lịch.
4. Hỏi về trời mưa; kiểm tra thời điểm và nhiệt độ hiển thị. Tắt mạng rồi kiểm tra thông báo lỗi và Thử lại.
5. Mở bản đồ Khám phá và từng ngày trên web/điện thoại; kiểm tra ghim, thứ tự điểm và khả năng kéo/phóng to.
6. Kiểm tra bản ghi mới `ai_logs` với `endpoint='chat'`, `is_success=true` sau một phản hồi `source=gemini`.

Máy làm việc hiện chưa có `.env` cho backend/mobile, nên chưa xác nhận gọi Gemini, 16 bản ghi Supabase hoặc ghi log trên dịch vụ thật. Chạy lint toàn app hiện có lỗi React Hooks trong các màn hình/component có sẵn; cần xử lý riêng trước khi dùng lint toàn dự án làm cổng CI.
