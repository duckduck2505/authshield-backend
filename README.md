# AuthShield LMS

Bản tích hợp gồm web React/Vite từ `Multi-Layer-Authentication-Engine-main.zip` và backend FastAPI, SQLAlchemy. ZIP gốc dùng Spring Boot demo và dữ liệu giả lập; bản tích hợp dùng các API có dữ liệu lưu trong CSDL. Web chạy ở cổng `8080`, API ở `8000`. OpenAPI sinh từ code xem tại `http://127.0.0.1:8000/docs`.

## Chạy trên Windows

Mở [PDF hướng dẫn sử dụng](Huong-dan-su-dung-AuthShield-LMS.pdf) để xem cách chạy và thao tác theo từng vai trò. [Video kiểm thử 2 phút 39 giây](AuthShield-LMS-Video-kiem-thu.mp4) đi từ giải nén, cài lần đầu và đăng nhập Học sinh đến kiểm thử TOTP, duyệt phúc khảo S3 và áp dụng điểm mới.

Cài Python 3.12 hoặc 3.13 bản 64-bit, Node.js có npm (khuyên dùng Node.js 24) và Docker Desktop ở chế độ Linux containers. Mở Docker Desktop và đợi sẵn sàng. Giải nén ZIP vào thư mục có quyền ghi, rồi **bấm đúp `Bat-dau-AuthShield.bat`** trong thư mục chứa README. File BAT báo rõ nếu thiếu công cụ hoặc Docker Engine chưa chạy. Lần đầu cần Internet để tải thư viện và image PostgreSQL.

[Video cài đặt lần đầu trên Windows](demo/authshield-cai-dat-bat.mp4) quay từ lúc giải nén ZIP, mở BAT đến lúc web tự mở và đăng nhập tài khoản Học sinh.

BAT tạo cấu hình và ba DB riêng cho thư mục này, tạo tài khoản demo nếu DB còn trống, rồi mở trang đăng nhập khi FE gọi được BE và cả ba kho. Dùng URL hiện trên cửa sổ BAT. Nếu cổng mặc định đã bận, BAT chọn cổng loopback trống. Mật khẩu demo do BAT tạo được hiển thị trên cửa sổ và lưu trong `.launcher/thong-tin-demo.txt`. Lần sau BAT dùng lại dữ liệu và chỉ cài thư viện khi cần. Giữ cửa sổ BAT mở trong lúc dùng. Nhấn Ctrl+C để dừng BE/FE và giữ dữ liệu PostgreSQL. Hãy gửi ZIP gốc cho người khác. Thư mục đã chạy chứa cấu hình và mật khẩu cục bộ.

Kiểm tra công cụ trước khi cài bằng `Bat-dau-AuthShield.bat --check` trong Command Prompt, hoặc `& .\Bat-dau-AuthShield.bat --check` trong PowerShell.

### Cách chạy thủ công

Mở PowerShell tại thư mục chứa README này:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock.txt
.\.venv\Scripts\python.exe -m scripts.setup_db
.\.venv\Scripts\python.exe -m scripts.manage seed-showcase
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

`setup_db` cần Docker Desktop đang chạy. Nó tự tạo `.env` và định tuyến đến 3 CSDL PostgreSQL. `seed-showcase` chỉ chạy trên DB dev trống và in mật khẩu demo ngẫu nhiên một lần, trước khi API khởi động. Ghi lại mật khẩu. Ba tài khoản nhân sự cần thiết lập TOTP lần đầu. Thêm khóa hiển thị trên web vào ứng dụng xác thực và nhập mã 6 chữ số. Khi đăng nhập lại trong cùng chu kỳ 30 giây, chờ mã tiếp theo.

Tài khoản mẫu gồm `demo-admin`, `demo-board`, `demo-teacher`, `demo-student`, `demo-student2`. `demo-teacher` kiêm nhiệm BOARD. Nếu muốn DB sạch không có dữ liệu demo, thay bước `seed-showcase` bằng `.\.venv\Scripts\python.exe -m scripts.manage create-admin admin-local admin-local@example.invalid`. Chạy tạo dữ liệu hoặc tài khoản lần đầu là đủ.

Để có dữ liệu trình diễn phong phú hơn, dùng `python -m scripts.manage seed-showcase` trên DB dev trống. Lệnh tạo tài khoản trên, hai lớp để kiểm tra phân quyền, lịch dạy, điểm, điểm danh, học liệu, bài nộp, đơn nghỉ, hỏi đáp, công nợ và dữ liệu cho màn hình điều hành. Đây đều là dữ liệu giả lập. Lệnh không tạo giao dịch ngân hàng thật và không tự thiết lập TOTP cho nhân sự.

Khi thử ba vai trò nhân sự, giao diện hiện khóa TOTP ở lần đầu. Thêm khóa vào ứng dụng xác thực, lấy mã 6 số và nhập trên web. Có thể tạo mã trên cùng máy bằng `python -m scripts.totp_code`, rồi dán khóa vào lời nhắc trong terminal. Thao tác này chỉ tính mã từ khóa hiển thị, không lưu khóa mới.

Mở PowerShell thứ hai tại cùng thư mục:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Mở `http://127.0.0.1:8080`. Vite chuyển `/api` sang `http://127.0.0.1:8000`. Đổi đích proxy bằng `AUTHSHIELD_API_TARGET` trước khi chạy Vite. Khi tự host bản build, cấu hình reverse proxy cùng origin cho `/api`, hoặc đặt `VITE_API_ORIGIN` lúc build. `VITE_API_ORIGIN` chỉ chứa URL backend. Nếu FE và BE khác origin, thêm URL FE vào `CORS_ORIGINS` của backend.

## Thử TOTP và phúc khảo S3

Mở URL hiện trong cửa sổ BAT. Dùng mật khẩu demo để đăng nhập `demo-admin`, `demo-board` và `demo-teacher`. Đăng ký khóa ký thử theo phần [Ký S3 trong bản tích hợp](#ký-s3-trong-bản-tích-hợp).

### Lấy mã TOTP bằng PowerShell

Mở PowerShell từ thư mục chứa README và đặt đường dẫn tới Python và khóa demo:

```powershell
$demoPython = '.\.venv\Scripts\python.exe'
$demoScripts = '.\scripts'
$demoSigning = '.\demo-signing'
```

Đổi `$demoSigning` nếu bạn lưu khóa riêng ở thư mục khác.

1. Đăng nhập tài khoản cần thử. Lần đầu bấm **Bắt đầu thiết lập TOTP** ở màn hình **Xác thực hai yếu tố**.
2. Sao chép khóa chữ và số hiển thị trên FE. Lưu từng khóa riêng theo tên tài khoản trong trình quản lý mật khẩu để dùng lại.
3. Chạy `& $demoPython "$demoScripts\totp_code.py"`. Dán khóa vào lời nhắc `TOTP secret:` và nhấn Enter. Terminal cố ý ẩn nội dung đã dán. Sao chép kết quả 6 số, giữ cả số `0` đầu nếu có.
4. Dán mã vào ô **Mã TOTP 6 chữ số** rồi bấm **Xác thực S2**. Từ lần sau dùng khóa đã lưu vì FE không hiện lại khóa. Mã đổi mỗi 30 giây và một mã đã dùng không dùng lại được. Nếu vừa xác thực hoặc đang sát lúc mã đổi, đợi chu kỳ kế tiếp và chạy lại lệnh.

### Ký một thao tác S3

FE hiện ô **Thông điệp cần ký** sau khi bấm nút yêu cầu ký. Sao chép toàn bộ nội dung ô đó. Trong PowerShell, chọn `$demoRole = 'demo-teacher'` cho Giáo viên hoặc `$demoRole = 'demo-board'` cho Ban giám hiệu, rồi chạy:

```powershell
$demoRole = 'demo-teacher'
$message = (Get-Clipboard -Raw).Trim()
& $demoPython "$demoScripts\sign.py" sign "$demoSigning\$demoRole-private.pem" $message
```

Nhập passphrase bạn đã chọn khi tạo khóa. Dán dòng Base64 được in ra vào ô **Chữ ký Ed25519 dạng Base64**, bấm **Xác nhận chữ ký S3**. Xin thông điệp mới cho từng thao tác. Nếu để quá 2 phút, bấm **Tạo yêu cầu ký mới**. TOTP vào workspace và chữ ký Ed25519 là hai bước riêng.

### Gửi và duyệt một đơn mới

1. **Giáo viên**. Vào `demo-teacher`, chọn workspace **Giáo viên**, mở **Sổ điểm Bộ môn & Ký khóa S3**. Chọn `10A1 · Toán học · DRAFT` có điểm cuối kỳ 9,00. Bấm **Yêu cầu ký khóa bảng điểm** và ký bằng khóa `demo-teacher`. Trạng thái chuyển sang `LOCKED_S3`.
2. Vào **Đơn xin Sửa điểm (Maker)**. Chọn `10A1 · Toán học`, rồi chọn dòng điểm cuối kỳ `9.00`. Nhập điểm đề xuất `9.50`, lý do như `Đề nghị đối chiếu lại điểm câu 3.`, đính kèm một tệp `.txt` hoặc PDF chứa minh chứng giả lập. Bấm **Chuẩn bị đơn**, **Yêu cầu ký đơn**, rồi ký với khóa Giáo viên. Ghi lại mã `GA-...` mới và kiểm tra đơn ở `PENDING_APPROVAL`. Tiếng Anh có sẵn một đơn mẫu chờ duyệt, dùng Toán học để thử tạo đơn mới.
3. **Ban giám hiệu**. Đăng nhập `demo-board` trong cửa sổ riêng hoặc sau khi đăng xuất Giáo viên. Mở **Duyệt Mở khóa Điểm (Checker)**. Tìm đúng mã `GA-...` vừa tạo và bấm **Yêu cầu ký duyệt**. Sao chép thông điệp mới, ký với `$demoRole = 'demo-board'`, dán chữ ký và xác nhận. Đơn chuyển sang `APPROVED`. Chỉ điểm được phê duyệt có cửa sổ sửa 24 giờ từ lúc duyệt. Việc chuyển workspace của `demo-teacher` sang BOARD sẽ bị chặn khi duyệt đơn của chính tài khoản đó.
4. Quay lại **Đơn xin Sửa điểm (Maker)** ở `demo-teacher`, tải lại trang nếu cần, bấm **Áp dụng điểm đã duyệt** trong 24 giờ. Điểm mới là 9,50 và đơn chuyển `COMPLETED_EDIT`. Muốn khóa lại cả bảng Toán, quay về sổ điểm và ký khóa bảng sau khi xử lý đơn.

Mở [video kiểm thử phúc khảo S3 đầy đủ](demo/authshield-phuc-khao-s3.mp4) để xem lấy mã TOTP trên máy, giáo viên gửi đơn, Ban giám hiệu ký duyệt và giáo viên áp dụng điểm 9,50. [Video tổng quan](demo/authshield-test-demo.webm) minh họa luồng Học sinh và màn hình TOTP nhân sự. Test tự động cho luồng gửi và duyệt nằm trong `tests/test_workflows.py`, còn ca hết hạn 24 giờ nằm trong `tests/test_demo_acceptance.py`.

## Đổi token AI

Sửa `.env` **phía backend**, sau đó khởi động lại Uvicorn. Giữ API key trong `.env` hoặc secret manager. `.env` được bỏ qua bởi Git. Dùng API key của nhà cung cấp, không dùng token đăng nhập web ChatGPT. [Tài liệu xác thực API OpenAI](https://developers.openai.com/api/reference/overview/)

- **Ollama hoặc vLLM nội bộ**: đặt `AI_PROVIDER=local`, `AI_BASE_URL=http://localhost:11434/v1`, `AI_MODEL=qwen2.5:7b`. Đặt `AI_API_KEY` nếu server nội bộ yêu cầu. Nhập văn bản tự do vào Trợ lý AI trên FE. Khi chạy PostgreSQL và đã cài model nhúng 1.024 chiều như `bge-m3`, đặt `AI_EMBEDDING_MODEL=bge-m3` để bật tra cứu pgvector. Khi trống, tra cứu dùng từ khóa.
- **Cloud API tương thích OpenAI**: đặt `AI_PROVIDER=openai-compatible`, `AI_ALLOW_CLOUD=true`, `AI_BASE_URL=https://api.openai.com/v1`, `AI_MODEL=<model có quyền gọi Chat Completions>`, `AI_API_KEY=<API key>`. Luồng cloud chỉ gửi chủ đề và dạng bài định sẵn. Văn bản nhập tự do, điểm, hồ sơ, bài thi và học liệu nội bộ không được gửi cho cloud.
- **Tắt AI**: đặt `AI_PROVIDER=disabled` (mặc định).

`POST /api/v1/ai/assist` cần JWT và `X-Workspace-Context`. Nhân sự cần S2. `PUT /api/v1/ai/materials/{id}/index` dùng `reviewed_excerpt` đã rà thông tin cá nhân của học liệu thuộc giáo viên. OCR ảnh phúc khảo chỉ dùng model vision local, kết quả dành cho người thẩm định và không sửa điểm. Không đặt API key vào các biến `VITE_*`.

## Ký S3 trong bản tích hợp

S3 dùng thử chữ ký Ed25519 gắn với nội dung giao dịch, nonce, phiên và thời hạn. Backend xác minh chữ ký và tiêu thụ challenge một lần. Khóa bí mật đặt trên máy người ký, ngoài mã nguồn ứng dụng. Để kiểm thử với tài khoản mẫu:

```powershell
New-Item -ItemType Directory -Force demo-signing | Out-Null
.\.venv\Scripts\python.exe -m scripts.sign generate .\demo-signing\demo-teacher-private.pem .\demo-signing\demo-teacher-public.pem
.\.venv\Scripts\python.exe -m scripts.manage enroll-signing-key demo-teacher .\demo-signing\demo-teacher-public.pem
.\.venv\Scripts\python.exe -m scripts.sign generate .\demo-signing\demo-board-private.pem .\demo-signing\demo-board-public.pem
.\.venv\Scripts\python.exe -m scripts.manage enroll-signing-key demo-board .\demo-signing\demo-board-public.pem
```

Tạo bộ khóa riêng cho `demo-admin` theo cách tương tự nếu cần. Đăng nhập lại sau khi ghi khóa công khai. Khi UI hiện thông điệp challenge, ký đúng chuỗi bằng lệnh ở phần thử S3, rồi dán chữ ký Base64 vào hộp ký. Không gửi khóa riêng hoặc passphrase cho backend. Adapter này dành cho thử nghiệm luồng S3 và không thay thế WebAuthn/FIDO2, HSM hay chữ ký số chứng thực.

## PostgreSQL và lưu tệp

PostgreSQL 16 chạy cục bộ tại `127.0.0.1:55432` với `auth_db`, `school_db` và `worm_audit_db`. `scripts.setup_db` tự cấp role theo từng kho, lưu trên Docker volume và tự điền `AUTH_DATABASE_URL`, `SCHOOL_DATABASE_URL`, `AUDIT_DATABASE_URL`. Các bước kiểm tra, khởi động lại và lưu ý đưa sang máy khác nằm trong [hướng dẫn CSDL](DATABASE.md).

### Gộp dữ liệu sang MySQL/MariaDB để dùng phpMyAdmin

Từ cấu hình PostgreSQL hiện tại, chạy `.\.venv\Scripts\python.exe -m scripts.export_mysql`. Lệnh tạo `authshield-mysql.sql` ở thư mục gốc, gồm cấu trúc 42 bảng và dữ liệu đang có trong cả ba kho. Trong phpMyAdmin, chọn **Import** và tải file này lên một MySQL 8+ hoặc MariaDB tương thích. Cấu trúc chứa các bản ghi xác thực và nhật ký; giữ file riêng tư. Các tệp đính kèm nằm ngoài database tại `STORAGE_PATH`/S3 nên không được nhúng vào SQL dump.

Backend hỗ trợ chạy với một MySQL database bằng `DATABASE_URL=mysql+pymysql://USER:PASSWORD@127.0.0.1:3306/authshield?charset=utf8mb4`; để trống `AUTH_DATABASE_URL`, `SCHOOL_DATABASE_URL` và `AUDIT_DATABASE_URL`, rồi cài dependencies từ `requirements.lock.txt` và chạy `.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. Dùng mật khẩu URL-encode nếu có ký tự đặc biệt. Chỉ đổi `.env` sau khi đã sao lưu cấu hình PostgreSQL; file BAT demo hiện vẫn khởi chạy PostgreSQL.

MySQL/MariaDB không cung cấp PostgreSQL RLS hay cùng mô hình quyền tách biệt ba kho. Phân quyền API vẫn được kiểm tra trong ứng dụng và nhật ký có trigger chặn UPDATE/DELETE, nhưng không xem cấu hình một database này là thay thế tương đương cho triển khai PostgreSQL đã được harden.

SQLite vẫn hỗ trợ kiểm thử độc lập. Để dùng SQLite trong thư mục mới, để trống ba URL trên, chạy `python -m scripts.init_env`, sau đó `python -m scripts.manage init-db`. Không dùng chế độ SQLite với dữ liệu trường thật.

Tệp mặc định lưu ngoài web root tại `STORAGE_PATH`. Muốn dùng MinIO/S3, tạo bucket riêng tư, điền `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`. API kiểm tra quyền tải và SHA-256. Dùng giới hạn kích thước request và quét mã độc ở môi trường triển khai.

## Phạm vi và kiểm thử

- **PH1–PH2**: JWT và refresh xoay vòng, khóa lũy tiến, TOTP, phiên và workspace, quản lý tài khoản/role, năm học, lớp, môn, học kỳ, chính sách điểm, phân công.
- **PH3–PH5**: thời khóa biểu, điểm danh, đơn nghỉ, lớp chủ nhiệm và hạnh kiểm, điểm theo lớp/môn, khóa điểm S3, Maker–Checker 24 giờ, học liệu, bài tập, lượt nộp, phạt muộn, Q&A, công nợ.
- **PH6–PH7**: thống kê, audit có kiểm tra chain, thông báo/phản ánh, dự trù cơ sở vật chất, AI local/cloud, tra cứu theo quyền, OCR local và phản hồi của giáo viên.

DBML nguồn có 40 bảng dù tiêu đề ghi 36. `migrations/source.dbml` là bản trích để đối chiếu. Bản PostgreSQL chia 3 database trên cùng một máy chủ. Kho audit có quyền append-only và HMAC chain, còn RLS áp dụng cho bảng ngữ liệu AI. Các phần chưa bàn giao gồm IdP OIDC/PKCE, WebAuthn/FIDO2/PKI/HSM, ký PDF học bạ, ngân hàng thật, VNeID, SMS/Zalo, MOET, Excel nhập hàng loạt và khôi phục DB qua giao diện, thi online giới hạn giờ, huấn luyện hoặc triển khai LoRA. Các màn hình liên quan có thể mới ở mức đọc hoặc chưa có thao tác thật. Cần rà soát tích hợp và an toàn trước khi vận hành với dữ liệu học sinh thật.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend run build
```

Lệnh `pytest` mặc định tự tạo SQLite trong thư mục tạm. Bộ test riêng cho ba CSDL PostgreSQL nằm trong [hướng dẫn CSDL](DATABASE.md). Kiểm thử ứng dụng gồm TOTP và refresh replay, SoD-01, Maker–Checker cùng người bị chặn, khóa và sửa điểm, SHA-256, lượt nộp, phạt muộn, bảo vệ truy cập chéo, audit và lọc dữ liệu AI.
