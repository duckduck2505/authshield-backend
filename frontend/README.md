# AuthShield-LMS Web Portal

Cổng React 18, Vite, TypeScript và Tailwind CSS đi kèm backend FastAPI. Mặc định, entry point dùng API thật. Các màn hình prototype cũ được giữ trong mã nguồn để đối chiếu thiết kế.

## Chạy cổng Web

Sau khi khởi tạo cơ sở dữ liệu và chạy backend tại `127.0.0.1:8000`:

```powershell
cd frontend
npm ci
npm run dev
```

Mở `http://127.0.0.1:8080`. Đăng nhập bằng tài khoản đã tạo trên backend. Khi được yêu cầu, thêm khóa TOTP vào ứng dụng xác thực và nhập mã 6 chữ số.

Nếu backend dùng cổng khác, đặt `AUTHSHIELD_API_TARGET` trước khi chạy Vite:

```powershell
$env:AUTHSHIELD_API_TARGET = 'http://127.0.0.1:8001'
npm run dev
```

`npm run build` tạo thư mục `dist`. Khi triển khai, phục vụ `dist` qua máy chủ web và chuyển tiếp `/api` tới FastAPI. Nếu FE/BE dùng hai origin, đặt `VITE_API_ORIGIN` khi build và khai báo origin FE trong `CORS_ORIGINS` trên backend.

## Nghiệp vụ trên Web

- Đăng nhập, đổi mật khẩu tạm, thiết lập và xác thực TOTP, đổi workspace, xem và thu hồi phiên, xem lịch sử chuyển workspace.
- Học sinh xem hồ sơ, lịch học, điểm, rèn luyện, chuyên cần, học liệu và học phí. Có gửi đơn nghỉ, gửi câu hỏi và nộp bài dạng tệp.
- Giáo viên điểm danh, ghi sổ đầu bài, đăng học liệu, giao và chấm bài tập, nhập điểm và ký khóa bảng điểm. Có tạo đơn sửa điểm cuối kỳ, áp dụng sửa điểm đã được duyệt, xem hồ sơ lớp chủ nhiệm, xử lý đơn nghỉ và trả lời hỏi đáp.
- Ban giám hiệu xem thống kê và hồ sơ, ký duyệt phân công, phúc khảo và bảng điểm. Quản trị viên xem danh mục, tạo tài khoản, ký cấp vai trò và tra cứu nhật ký.
- Trợ lý AI dùng cấu hình phía server. Chế độ local nhận câu hỏi văn bản; chế độ cloud dùng danh sách chủ đề/tác vụ giáo dục giới hạn.

Chữ ký S3 trên Web sử dụng thông điệp thử thách từ backend và chữ ký Ed25519 Base64 từ người giữ khóa. Tham khảo script `scripts/sign.py` của backend để thử với khóa đã đăng ký. Chức năng này là adapter chữ ký của bản bàn giao.

Các chức năng chưa có giao diện tích hợp được ghi rõ trong màn hình tương ứng. Xem `/docs` của backend để tra API còn lại. API key AI được cấu hình trong `.env` của backend.
