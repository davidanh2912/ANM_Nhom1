# KeyVault

Website quản lý mật khẩu và xác thực hai lớp bằng tiếng Việt cho đồ án An ninh mạng HaUI. Stack gồm React, Web Crypto, Node.js, SQLite và HTTPS. Ứng dụng chạy một origin và không cần dịch vụ đám mây.

**[Bản nộp đã đóng gói · ANM_Nhom1.zip](nop-bai/ANM_Nhom1.zip)** có mã nguồn, tài liệu và ứng dụng đã build. Giải nén, mở terminal tại thư mục có `chay.mjs`, chạy `node chay.mjs` rồi mở [https://localhost:8443](https://localhost:8443). Cần Node.js từ 24.7 và OpenSSL. Bản này không cần cài pnpm. Xem `DOC-TRUOC.txt` trong ZIP.

Mỗi thư mục chạy lần đầu tự tạo database SQLite, khóa và chứng thư riêng. Những tài khoản đã đăng ký trên máy khác không tự đồng bộ. Khi nộp bài hãy dùng ZIP nguyên gốc để tránh gửi kèm thư mục `.local` sau khi chạy.

**[Vấn đáp về khóa bí mật, chứng thư HTTPS và database](docs/KHOA-VA-CHUNG-THU.md)** có lệnh trình diễn chỉ hiển thị thông tin công khai, độ dài khóa và tên bảng.

**[Ôn tập kiến thức, chức năng và 10 câu hỏi vấn đáp có đáp án](docs/ON-TAP.md)**

**[Đọc tài liệu thiết kế, mô hình STRIDE, sơ đồ kiến trúc, API, mẫu mã và test case](docs/THIET-KE.md)**

![Kho mật khẩu mẫu trên máy tính](docs/giao-dien.png)

[Xem giao diện trên điện thoại](docs/di-dong.png)

## Chạy cục bộ

Cần Node.js từ 24.7, pnpm, OpenSSL trên PATH và trình duyệt hỗ trợ Web Crypto. Môi trường đã thử dùng Node 24.24, pnpm 11 và Chrome. Dùng thư mục gốc dự án.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Mở [https://localhost:8443](https://localhost:8443) bằng đúng tên localhost. Server chỉ lắng nghe trên 127.0.0.1, build một lần khi khởi động. Sau khi sửa giao diện, khởi động lại lệnh trên. Có thể dùng `PORT=9443 pnpm dev` khi cổng mặc định bận.

**Chứng thư cục bộ.** Lần chạy đầu sinh chứng thư tự ký cho localhost và khóa riêng trong `.local/`. Trình duyệt có thể cảnh báo vì chứng thư chưa thuộc chuỗi tin cậy. Đối chiếu dấu vân tay dưới đây trước khi tin cậy riêng chứng thư phát triển trên máy của bạn hoặc dùng chứng thư do CA phát triển đã được tin cậy cấp. Không tắt kiểm tra TLS. Ứng dụng không tự sửa kho chứng thư hệ điều hành.

```sh
openssl x509 -in .local/localhost.pem -noout -sha256 -fingerprint -dates
```

### Dùng thử

1. Lần đầu mở sẽ thấy **Tài khoản mẫu**. Các mật khẩu ngẫu nhiên chỉ ở trong tab. Thử bộ lọc, yêu thích, trình tạo mật khẩu, báo cáo và thùng rác với dữ liệu giả. Đóng hoặc tải lại tab sẽ mất mọi chỉnh sửa mẫu.
2. Chọn ảnh đại diện **MA → Tạo tài khoản**. Chọn mật khẩu đăng nhập và mật khẩu chính khác nhau, mỗi mật khẩu tối thiểu 15 ký tự. Email chỉ là tên định danh trong bản đồ án.
3. Dùng ứng dụng Authenticator quét QR hoặc nhập khóa Base32, xác nhận mã 6 chữ số. Lưu 10 mã dự phòng ngoại tuyến, sau đó nhập mật khẩu chính để mở kho trống của bạn.
4. Chọn **Thêm mật khẩu**, nhập tên, tài khoản và mật khẩu. Trong **Cài đặt**, thử xem phiên, đổi mật khẩu, đổi mã dự phòng hoặc đổi mật khẩu chính và xoay khóa. Chờ mã TOTP mới nếu vừa dùng mã hiện tại.
5. **Khóa kho** loại dữ liệu đã giải mã khỏi giao diện. **Đăng xuất** thu hồi phiên trên server. Kho tự khóa sau 5 phút không hoạt động. Mật khẩu được hiện tối đa 15 giây. Clipboard chỉ có thể tự xóa khi quyền trình duyệt và trạng thái tab cho phép.

Mất điện thoại cần mật khẩu đăng nhập và một mã dự phòng. Quên mật khẩu đăng nhập cần TOTP cùng mã dự phòng. **Quên mật khẩu chính đồng nghĩa mất khả năng giải mã kho.** Không gửi hoặc nhập mật khẩu chính vào trường mật khẩu đăng nhập.

## Xác minh

```sh
pnpm test
pnpm run test:browser
pnpm audit --prod
```

Lệnh đầu chạy 13 ca Node gồm mã hóa, xác thực, HTTPS, kiểm thử âm và sao lưu. Lệnh thứ hai dùng Chrome đã cài, tài khoản thử riêng, khóa công khai TLS được ghim cho chính chứng thư thử và clipboard giả lập. Lệnh này build lại, ghi ảnh kho mẫu trong `tmp/`. Các bài kiểm thử dùng cổng 18445 và 18446, tự xóa CSDL tạm khi kết thúc. Lệnh cuối kiểm tra cảnh báo phụ thuộc đã công bố tại thời điểm chạy.

## Cấu hình ngoài môi trường cục bộ

Chạy `pnpm run build`, cấu hình biến môi trường qua trình quản lý dịch vụ rồi chạy `pnpm start`. API không hạ xuống HTTP khi thiếu chứng thư. Dùng tài khoản hệ điều hành riêng và thư mục dữ liệu ngoài thư mục tĩnh.

| Biến | Ý nghĩa |
|---|---|
| APP_ORIGIN | Origin HTTPS chính xác, gồm cổng nếu khác 443, không có dấu / cuối |
| TLS_CERT_FILE, TLS_KEY_FILE | Đường dẫn chứng thư PEM với chuỗi hợp lệ và khóa riêng |
| TOTP_KEY_FILE | Tệp nhị phân ngẫu nhiên 32 byte để bọc seed, cấp qua kho bí mật riêng |
| DATABASE_FILE | Đường dẫn tệp SQLite, thư mục cha chỉ dịch vụ được ghi |
| BIND_HOST, PORT | Mặc định 127.0.0.1 và 8443. Nếu dùng proxy, duy trì TLS tới backend và Host chính xác |
| BACKUP_KEY_FILE | Tệp nhị phân độc lập 32 byte dùng riêng cho CLI sao lưu |

Môi trường cục bộ tự tạo `.local/totp.key` và `.local/vault.sqlite`. Thư mục này để thử nghiệm, không đưa vào Git hoặc gửi kèm báo cáo. Trên máy chủ thực, lưu khóa TOTP, TLS và khóa sao lưu độc lập. Đừng tạo lại khóa TOTP khi mở DB cũ. Nếu mất khóa này, máy chủ không thể giải mã seed đã lưu.

## Sao lưu và phục hồi thử

Lệnh sau tạo khóa sao lưu cục bộ một lần, dùng quyền hạn chế và không ghi đè khóa có sẵn. Cất một bản khóa ở nơi an toàn tách biệt với dữ liệu sao lưu. Thay tên đầu ra cho lần chạy khác.

```sh
export BACKUP_KEY_FILE="$PWD/.local/backup.key"
node --input-type=module -e 'import {writeFileSync} from "node:fs"; import {randomBytes} from "node:crypto"; writeFileSync(process.env.BACKUP_KEY_FILE,randomBytes(32),{mode:0o600,flag:"wx"})'
node scripts/snapshot.js save .local/vault.sqlite .local/checkpoint.kvb
node scripts/snapshot.js restore .local/checkpoint.kvb .local/restored.sqlite
```

Công cụ lấy snapshot SQLite nhất quán, loại bỏ phiên, challenge, hạn mức và mã dự phòng, chạy kiểm tra toàn vẹn rồi mã hóa AES-256-GCM. Tệp SQLite tạm có trong thư mục riêng trong lúc chạy. Dùng ổ đĩa mã hóa. Công cụ đọc toàn tệp vào RAM nên chỉ phù hợp với quy mô nhỏ. CSDL phục hồi được ghi vào đường dẫn mới sau khi kiểm chứng tag và tính toàn vẹn. Không chép đè CSDL đang được phục vụ.

Khi diễn tập, chạy một instance cô lập trỏ DATABASE_FILE đến tệp phục hồi cùng khóa TOTP tương ứng. Đợi hai bước TOTP để tránh dùng lại mã trong cửa sổ cũ. Đăng nhập, mở mục thử và tạo lại bộ mã dự phòng. Khi phục hồi thật, dừng ghi, giữ nguyên bản gốc để đối soát, rà soát mọi lần đổi mật khẩu và seed sau mốc sao lưu trước khi cấp lại quyền truy cập. Các thay đổi sau thời điểm sao lưu sẽ mất. Cần lịch sao lưu, cảnh báo dung lượng và diễn tập định kỳ riêng cho hạ tầng đích.

## Giới hạn triển khai

- Đây là bản đồ án một tiến trình, tối đa 200 mục mỗi người, chưa có cụm dự phòng, dịch vụ xác minh quyền sở hữu email hoặc audit bất biến. Máy chủ sau proxy dùng IP kết nối thực tế. Cần đặt hạn mức theo IP tại proxy tin cậy nếu có nhiều người dùng chung địa chỉ.
- TOTP không chống hoàn toàn phishing chuyển tiếp trực tiếp. Trước khi triển khai rộng cần xem xét WebAuthn, kiểm tra độc lập, khả năng chống rollback, phát hành JavaScript an toàn, cấu hình CA, KMS, giám sát và kiểm thử tải.
- Bảo mật kho giả định client tin cậy. Trình duyệt bị kiểm soát, mã độc, máy chủ phát mã JavaScript bị thay đổi và lịch sử clipboard có thể làm lộ bản rõ. Chưa có kiểm toán độc lập. Dùng dữ liệu thử cho đồ án.

Xem [nguồn tài nguyên giao diện](docs/ASSETS.md).
