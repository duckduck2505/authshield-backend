# Ba CSDL AuthShield LMS

DBML chi tiết từ tài liệu thiết kế có 40 bảng. ZIP có ghi chú thiết kế cũ dùng `audit_db` và số bảng định danh khác. Bản chạy dùng tên và cách phân kho của 3 DOCX cùng các ràng buộc tương ứng. Mã nguồn DBML để đối chiếu nằm trong `migrations/source.dbml`.

| CSDL | Bảng của DBML | Bảng hỗ trợ ứng dụng | Kiểm soát tại PostgreSQL |
| --- | ---: | --- | --- |
| `auth_db` | 7 | `security_state` | FK nội kho, UUID, vai trò S1/S2 và phiên, MFA |
| `school_db` | 32 | `stored_files` | FK nội kho, pgvector 1.024 chiều, RLS ngữ liệu AI, SoD-01/02/04, kiểm tra ẩn danh và thời hạn phúc khảo |
| `worm_audit_db` | 1 | — | Quyền đọc và ghi nối tiếp, trigger chặn `UPDATE`, `DELETE`, `TRUNCATE`, HMAC chain do ứng dụng ghi |

Mỗi kho có bảng lịch sử phiên bản riêng trong schema `authshield_internal`. Tệp SQL V1 đóng băng và checksum SHA-256 giúp phát hiện sai phiên bản. PostgreSQL giữ FK nội kho. Tham chiếu liên kho dùng UUID hoặc ID audit và không có FK liên database. Tầng ứng dụng kiểm tra các tham chiếu trên luồng nghiệp vụ. Ba database dùng chung một instance PostgreSQL 16 và một volume cục bộ. Đây là cấu hình triển khai local. Khả năng chống quản trị viên máy chủ sửa dữ liệu cần kho WORM độc lập và quản lý quyền vận hành riêng.

## Khởi tạo hoặc chạy lại

Mở Docker Desktop. Từ thư mục backend đã cài dependencies trong README, chạy `python -m scripts.setup_db`. Lệnh tạo schema còn thiếu, xác nhận schema hiện có, cấp role runtime và tạo 4 role nghiệp vụ. Lệnh giữ nguyên dữ liệu và biến cấu hình đã có khi chạy lại. `authshield_owner` dành cho khởi tạo. `authshield_app` dùng auth và school. `authshield_audit_writer` dùng audit. Giá trị kết nối nằm trong `.env` địa phương.

```powershell
python -m scripts.setup_db
python -m scripts.manage create-admin admin-local admin-local@example.invalid
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Bước tạo admin chỉ chạy lần đầu và hỏi mật khẩu để bạn đặt. Bản mặc định có 4 vai trò, chưa có tài khoản hoặc dữ liệu trường. Khi đã có DB kiểu cũ, `setup_db` tạo ba kho với tên riêng. Việc chuyển dữ liệu cũ sang ba kho cần kế hoạch migration và đối soát, không tự chạy.

Với thư mục đã cài tài khoản demo, bỏ qua `create-admin` và dùng tài khoản thử nghiệm sẵn có. ZIP không chứa khóa Ed25519. Xem README để tạo khóa thử nghiệm và ký với đúng vai trò.

Nếu cần chạy một bản cô lập cạnh bản hiện có, chạy `python -m scripts.init_env` trong thư mục mới, rồi thêm `COMPOSE_PROJECT_NAME=authshield-check` và `AUTHSHIELD_DB_PORT=55484` vào `.env` **trước** `setup_db`. Khi chạy song song, chọn thêm cổng khác cho BE và FE. Dùng cùng thư mục và `.env` khi gọi `docker compose stop` để tránh dừng nhầm cụm.

`GET http://127.0.0.1:8000/api/health` kiểm tra API truy cập được cả ba kho. PostgreSQL chỉ mở địa chỉ loopback, cổng `55432`. Dừng PostgreSQL bằng `docker compose stop` từ thư mục backend với cùng `.env`. Lần sau `setup_db` dùng lại volume `authshield-db_database-data`. Sao lưu cả ba CSDL và quản lý riêng khóa `AUDIT_KEY`, `JWT_SECRET`, `ENCRYPTION_KEY`, `PASSWORD_PEPPER`. Đổi `AUDIT_KEY` hiện tại làm thay đổi kết quả kiểm chứng audit đã ghi.

## Kiểm thử và giới hạn vận hành

```powershell
$env:AUTHSHIELD_TEST_SPLIT='1'
python -m pytest tests/test_database_layout.py -q
Remove-Item Env:AUTHSHIELD_TEST_SPLIT
```

Kiểm thử kiểm tra tách kho, DDL khớp DBML, phân quyền, pgvector, RLS và rollback cả ba kho khi request hoặc prepare thất bại. Các probe rollback và không để lại dữ liệu trường mẫu. Test mặc định chạy `pytest -q` dùng SQLite tạm, kể cả khi `.env` đang cấu hình ba kho.

Backend dùng two-phase commit khi một request cần ghi vào nhiều kho. Nếu máy chủ mất điện giữa prepare và commit, DBA kiểm tra `pg_prepared_xacts` và đối soát theo từng giao dịch trước khi xử lý. Bản local chưa có bộ điều phối phục hồi tự động cho tình huống này. [Tài liệu PostgreSQL 16 về prepared transaction](https://www.postgresql.org/docs/16/sql-prepare-transaction.html)
