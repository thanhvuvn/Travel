# Danh mục địa điểm Vivu AI

Danh mục gồm 28 điểm ở Đà Nẵng và 22 điểm ở Hội An. Có 28 điểm bổ sung so với bản 22 điểm trong video demo. Những điểm mới bắt đầu với 0 đánh giá. Đây là danh sách gợi ý cho chuyến đi, không phải bảng xếp hạng theo lượt khách.

## Cập nhật cơ sở dữ liệu đang sử dụng

Kiểm tra `DATABASE_URL` trong cấu hình backend để chọn đúng CSDL. Từ thư mục `backend` đã cài thư viện và tạo Prisma Client, chạy `npm.cmd run places:import`. Sau đó tải lại trang Khám phá. Lệnh chỉ thêm điểm còn thiếu, bỏ qua mã đã có và tên trùng trong cùng khu vực, kể cả điểm đã ẩn. Lệnh không cập nhật tài khoản, đánh giá hoặc lịch trình.

Nếu chỉ có công cụ quản trị PostgreSQL, có thể chạy [tệp SQL bổ sung](../BO_SUNG_28_DIA_DIEM.sql) trên CSDL đã có bảng `public.places`. Chỉ cần dùng một trong hai cách. Với CSDL trống, làm theo [hướng dẫn cài đặt](../HUONG_DAN_CAI_DAT.md) để chạy migration và seed.

## Cách đọc thông tin

Giờ tham quan, tọa độ và chi phí bình quân mỗi người là thông tin tham khảo. Giá món ăn tùy khẩu phần. Các di tích ở Hội An có thể dùng chung vé phố cổ. Nếu ghé nhiều điểm bằng cùng một vé, tổng chi phí do app cộng theo từng điểm có thể cao hơn thực tế. Ảnh minh họa dùng liên kết ngoài, cần kết nối Internet.

Đối chiếu chi phí và giờ hoạt động với [bảng giá tham quan Đà Nẵng năm 2026](https://danangfantasticity.com/cn/len-lich-kham-pha-da-nang-2026-cap-nhat-gia-ve-tham-quan-cac-diem-khu-du-lich). Tham khảo vị trí trên bản đồ [Đà Nẵng](https://en.wikivoyage.org/wiki/Da_Nang) và [Hội An](https://en.wikivoyage.org/wiki/Hoi_An) của cộng đồng Wikivoyage. Kiểm tra lịch hoạt động tại điểm đến trước khi đặt vé.

## Nguồn thông tin và ảnh minh họa

| Mã | Địa điểm | Trang nguồn |
| --- | --- | --- |
| dn15 | Ngũ Hành Sơn – Thủy Sơn | [danangfantasticity.com](https://danangfantasticity.com/en/heritage-landscape/the-marble-mountains) |
| dn16 | Bảo tàng Điêu khắc Chăm Đà Nẵng | [danangfantasticity.com](https://danangfantasticity.com/en/kham-pha/bao-tang-dieu-khac-cham) |
| dn17 | Chợ Cồn Đà Nẵng | [danangfantasticity.com](https://danangfantasticity.com/en/mua-sam/cho-con-da-nang-2) |
| dn18 | Nhà thờ Chính tòa Đà Nẵng | [danangfantasticity.com](https://danangfantasticity.com/en/co-so-ton-giao/nha-tho-giao-xu-chanh-toa-da-nang-vn) |
| dn19 | Làng đá mỹ nghệ Non Nước | [danangfantasticity.com](https://danangfantasticity.com/en/heritage-landscape/the-marble-mountains) |
| dn20 | Hải Vân Quan – Đỉnh đèo Hải Vân | [danangfantasticity.com](https://danangfantasticity.com/en/deo-hai-van-thien-ha-de-nhat-hung-quan) |
| dn21 | Bãi biển Non Nước | [danangfantasticity.com](https://danangfantasticity.com/en/bien-non-nuoc) |
| dn22 | Rạn Nam Ô | [danangfantasticity.com](https://danangfantasticity.com/en/kham-pha/ran-nam-o-dia-diem-sieu-chat-cho-nhung-tin-do-me-check-in) |
| dn23 | Công viên Biển Đông | [visitdanang.travel](https://visitdanang.travel/vi/cong-vien-bien-dong) |
| dn24 | Bảo tàng Đà Nẵng | [danangfantasticity.com](https://danangfantasticity.com/en/bao-tang-lich-su/bao-tang-da-nang-42-44-bach-dang-31-tran-phu) |
| dn25 | Bún chả cá 109 | [sgotrip.com](https://sgotrip.com/vi/post/local-food/bun-cha-ca-109-da-nang-42) |
| dn26 | Bún mắm Vân | [foodtourdanang.vn](https://foodtourdanang.vn/bun-mam-van) |
| dn27 | Cà phê Long – Lê Lợi | [tuoitre.vn](https://tuoitre.vn/ca-phe-long-ghe-dau-va-huong-ca-phe-thom-mot-goc-pho-da-nang-100260729132856049.htm) |
| dn28 | Hải sản Mộc Quán | [mocseafood.com](https://mocseafood.com/trang-chu) |
| ha09 | Làng rau Trà Quế | [danangfantasticity.com](https://danangfantasticity.com/en/nghe-trong-rau-tra-que-hoi-an) |
| ha10 | Rừng dừa Bảy Mẫu – Cẩm Thanh | [danangfantasticity.com](https://danangfantasticity.com/en/di-san-canh-quan/rung-dua-bay-mau) |
| ha11 | Bãi biển Cửa Đại | [danangfantasticity.com](https://danangfantasticity.com/en/bien-cua-dai) |
| ha12 | Hội quán Phúc Kiến | [danangfantasticity.com](https://danangfantasticity.com/en/hoi-quan-phuc-kien) |
| ha13 | Chợ Hội An | [danangfantasticity.com](https://danangfantasticity.com/en/mua-sam/cho-hoi-an) |
| ha14 | Chợ đêm Nguyễn Hoàng | [www.hoianworldheritage.org.vn](https://www.hoianworldheritage.org.vn/vi/news/Du-lich-Hoi-An/cong-tam-quan-tinh-te-con-sot-lai-cua-ngoi-chua-duoc-xay-tu-the-ky-17-o-hoi-an-2924.hwh) |
| ha15 | Nhà cổ Phùng Hưng | [www.hoianworldheritage.org.vn](https://www.hoianworldheritage.org.vn/vi/news/Diem-di-tich/Nha-co-Phung-Hung-12.hwh) |
| ha16 | Làng lụa Hội An | [mia.vn](https://mia.vn/cam-nang-du-lich/lang-lua-hoi-an-lang-lua-truyen-thong-tuoi-doi-300-nam-211) |
| ha17 | Đảo Ký ức Hội An | [danangfantasticity.com](https://danangfantasticity.com/en/attractive-sports-entertainment-and-activities/the-hoi-an-memories-show) |
| ha18 | Bảo tàng Gốm sứ Mậu dịch | [www.hoianworldheritage.org.vn](https://www.hoianworldheritage.org.vn/vi/news/Du-lich-Hoi-An/bao-tang-gom-su-mau-3017.hwh) |
| ha19 | Cổng chùa Bà Mụ | [www.hoianworldheritage.org.vn](https://www.hoianworldheritage.org.vn/vi/news/Du-lich-Hoi-An/cong-tam-quan-tinh-te-con-sot-lai-cua-ngoi-chua-duoc-xay-tu-the-ky-17-o-hoi-an-2924.hwh) |
| ha20 | Bánh bao bánh vạc Bông Hồng Trắng | [diachiviet.com](https://diachiviet.com/dia-diem-an-uong/bong-hong-trang-white-rose-hai-ba-trung/) |
| ha21 | Mót Hội An | [www.danangcafes.com](https://www.danangcafes.com/cafe/mot-hoi-an-nuoc-thao-moc-sa-chanh-meqkq9n0) |
| ha22 | Cơm gà Bà Buội | [gody.vn](https://gody.vn/chau-a/viet-nam/quang-nam/com-ga-ba-buoi) |
