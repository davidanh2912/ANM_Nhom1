# Vấn đáp KeyVault · Khóa bí mật, chứng thư HTTPS và cơ sở dữ liệu

## Câu trả lời trong 30 giây

**Cô hỏi “Cô tải bài về máy khác thì lấy khóa và database ở đâu?”**

> Dạ, khi chạy lần đầu, ứng dụng tạo một cặp khóa TLS và chứng thư tự ký cho localhost, sinh một khóa riêng để bảo vệ bí mật 2FA, rồi tạo 9 bảng SQLite từ tệp schema.sql. Mỗi máy giữ các tệp này trong thư mục .local của bản cài đó. Cô có thể xem kho mẫu ngay hoặc tự đăng ký để thử 2FA. Khóa mở nội dung kho của từng người dùng được xử lý trong trình duyệt. Nhóm em có thể trình bày thông số và kiểm tra chứng thư mà không cần công bố khóa bí mật.

## 1. Có những khóa nào, ai giữ và dùng để làm gì?

| Thành phần | Nơi tạo và lưu | Chức năng |
|---|---|---|
| Chứng thư X.509 của máy chủ | OpenSSL tạo `.local/localhost.pem`. Máy chủ gửi chứng thư cho trình duyệt khi bắt tay TLS. | Chứa khóa **công khai**, tên máy, thời hạn và chữ ký. Có thể trình bày các thông tin này. |
| Khóa riêng TLS | OpenSSL tạo `.local/localhost.key`, RSA 3.072 bit trong cấu hình chạy thử. | Máy chủ dùng khóa riêng để ký trong quá trình bắt tay TLS 1.3 và chứng minh mình sở hữu khóa tương ứng. Giữ kín tệp này. |
| Khóa bọc seed TOTP | Node.js sinh 32 byte ngẫu nhiên bằng `randomBytes(32)` và lưu ở `.local/totp.key`. | Máy chủ dùng AES-256-GCM để bảo vệ seed của từng tài khoản. Khóa này dùng chung trong một bản cài, không dùng để mở kho của người dùng. |
| Seed TOTP từng tài khoản | Máy chủ sinh 20 byte ngẫu nhiên khi liên kết. Authenticator nhận qua QR. SQLite lưu bản đã mã hóa. | Điện thoại và máy chủ dùng cùng seed và bước thời gian để tính OTP 6 chữ số. Phải giữ kín cả QR lẫn chuỗi Base32. |
| Khóa chính (Master Key) | Trình duyệt dùng PBKDF2-HMAC-SHA256, 600.000 vòng, mật khẩu chính và salt 16 byte để dẫn xuất khóa 256 bit. | Bọc và mở khóa kho. Máy chủ lưu salt và gói khóa đã bọc, không nhận mật khẩu chính qua luồng mở kho. |
| Khóa kho (Vault Key) | Trình duyệt sinh riêng 32 byte ngẫu nhiên khi tạo kho. Khóa được bọc trước khi lưu ở `users.wrapped`. | Mã hóa và giải mã từng mục bằng AES-256-GCM. Khi xoay khóa, client tạo khóa kho mới và mã hóa lại toàn bộ mục. |
| Khóa sao lưu | Người vận hành cấp tệp 32 byte qua `BACKUP_KEY_FILE` khi dùng công cụ sao lưu. | Bảo vệ toàn bộ bản sao lưu. Khóa này độc lập với khóa TLS, TOTP và khóa kho. Chạy demo thông thường không cần tạo khóa sao lưu. |

**Điểm dễ nhầm.** Mật khẩu đăng nhập được kiểm tra bằng Argon2id. Máy chủ lưu salt và giá trị kiểm tra trong `users.salt` và `users.verifier`. Mật khẩu chính dùng cho một công việc khác ở trình duyệt. Salt, IV và tag có thể đi kèm bản mã. Chúng không thay thế khóa giải mã.

## 2. Từ lúc chạy chương trình đến khi đọc được mật khẩu

```text
Máy chủ khởi động ở chế độ local
  ├─ Tạo hoặc dùng lại localhost.key và localhost.pem   → phục vụ HTTPS
  ├─ Tạo hoặc đọc totp.key                            → bảo vệ seed 2FA
  └─ Mở vault.sqlite và chạy schema.sql               → khởi tạo 9 bảng

Khi tài khoản đăng nhập
  ├─ Máy chủ kiểm tra mật khẩu đăng nhập và TOTP      → cấp phiên
  ├─ Trình duyệt có phiên lấy salt và gói khóa        → nhập mật khẩu chính
  └─ Trình duyệt mở khóa kho rồi giải mã các mục       → hiện dữ liệu
```

- [server/local.js](../server/local.js#L12) tạo thư mục riêng, gọi OpenSSL và sinh khóa TOTP. Chứng thư có hạn 30 ngày. Khi khởi động, nếu thiếu tệp chứng thư, thiếu khóa TLS hoặc chứng thư còn dưới 24 giờ hiệu lực, ứng dụng tạo lại cặp khóa và chứng thư.
- [server/main.js](../server/main.js) chọn cấu hình cục bộ khi có `--local`. [server/http.js](../server/http.js#L67) dùng cặp khóa và chứng thư để mở máy chủ HTTPS, yêu cầu ít nhất TLS 1.3.
- [server/api.js](../server/api.js#L40) mở SQLite và chạy [server/schema.sql](../server/schema.sql). Các câu lệnh `CREATE TABLE IF NOT EXISTS` giữ nguyên các bảng đã có. Khởi động lại cùng thư mục sẽ dùng lại dữ liệu cũ.
- [server/security.js](../server/security.js#L31) bọc seed bằng khóa TOTP của máy chủ và ràng buộc với ID chủ sở hữu. [web/crypto.js](../web/crypto.js#L75) tạo và mở khóa kho ở trình duyệt.

**Nếu đã có database mà bị mất totp.key thì sao?** Chương trình dừng và yêu cầu khôi phục đúng khóa cũ. Sinh ngẫu nhiên khóa mới sẽ không mở được các seed trong database cũ. Vì vậy, đừng xóa thư mục `.local` của bản cài đang có dữ liệu cần giữ.

## 3. Thực hành trước lớp mà không lộ bí mật

Chạy chương trình trước, rồi mở terminal thứ hai tại thư mục gốc của **đúng bản đang chạy**. Nếu dùng ZIP nộp bài, đó là thư mục chứa `chay.mjs`. Nếu chạy mã nguồn từ Git, đó là thư mục chứa `package.json`.

### Bước 1 · Cho cô xem thông tin công khai của chứng thư

```sh
openssl x509 -in .local/localhost.pem -noout -subject -issuer -dates -sha256 -fingerprint
```

| Dòng hiển thị | Cách giải thích |
|---|---|
| Subject | Tên chủ thể trên chứng thư, ở đây là localhost. |
| Issuer | Bên ký chứng thư. Trong cấu hình tự ký của đồ án, tên này cũng là localhost. |
| notBefore và notAfter | Thời điểm bắt đầu và hết hiệu lực. |
| SHA-256 Fingerprint | Dấu vân tay tính trên chứng thư. So sánh với dấu vân tay của chứng thư máy chủ trong trình duyệt trên chính bản cài này. |

Để xem thêm trường tên máy và địa chỉ IP hợp lệ, chạy lệnh sau.

```sh
openssl x509 -in .local/localhost.pem -noout -text
```

Tìm `Subject Alternative Name` với `DNS:localhost` và `IP Address:127.0.0.1`, mục khóa công khai RSA 3.072 bit và mục đích `TLS Web Server Authentication`. Khi mở website dùng đúng địa chỉ **https://localhost:8443** nếu chạy cổng mặc định. API còn kiểm tra Host và Origin.

### Bước 2 · Chứng minh khóa TOTP có kích thước đúng

```sh
node -e "console.log(require('node:fs').statSync('.local/totp.key').size * 8, 'bit')"
```

Kết quả mong đợi là **256 bit**. Lệnh chỉ đọc kích thước tệp. Kích thước cho biết độ dài, còn nguồn ngẫu nhiên được kiểm tra trong [dòng sinh khóa](../server/local.js#L54).

### Bước 3 · Cho cô xem cấu trúc database

```sh
node -e "const db=new (require('node:sqlite').DatabaseSync)('.local/vault.sqlite',{readOnly:true}); console.table(db.prepare('SELECT name FROM sqlite_schema WHERE type=? ORDER BY name').all('table')); db.close()"
```

Lệnh chỉ liệt kê tên bảng ở chế độ đọc. Chín bảng gồm `users`, `vault_items`, `two_factor_auth`, `recovery_codes`, `challenges`, `sessions`, `spent_refresh`, `audit_logs` và `limits`. Khi thuyết trình, dùng [sơ đồ và mô tả cột](THIET-KE.md) thay cho việc chiếu dữ liệu người dùng.

### Bước 4 · Kiểm tra Git có bỏ qua tệp nhạy cảm không

Bước này áp dụng trong bản clone có thư mục Git. Bản ZIP chỉ cần ba bước trên.

```sh
git check-ignore -v .local/localhost.key .local/totp.key .local/localhost.pem .local/vault.sqlite
git ls-files -- .local
```

Lệnh đầu chỉ ra quy tắc trong [tệp loại trừ](../.gitignore). Lệnh sau cần trả về danh sách trống. Quy tắc Git không tự loại tệp khi nén cả thư mục bằng phần mềm khác. Hãy nộp ZIP nguyên gốc thay vì nén lại thư mục đã chạy.

## 4. Tám câu cô có thể hỏi thêm

**1. Vì sao trình duyệt cảnh báo dù địa chỉ có HTTPS?**

Chứng thư này do ứng dụng tự ký cho môi trường học tập. Trình duyệt chưa có chuỗi tin cậy đến một tổ chức cấp chứng thư (CA) mà nó tin tưởng. Cần kiểm tra dấu vân tay qua nguồn tin cậy. Khi triển khai thật, dùng chứng thư hợp lệ cho tên miền và không tắt kiểm tra TLS.

**2. Chứng thư có bí mật không? Vì sao không đưa luôn vào Git?**

Chứng thư chứa khóa công khai và được đưa cho trình duyệt trong bắt tay TLS. Tệp cần giữ kín là khóa riêng tương ứng. Mỗi bản cài tạo một cặp mới nên chứng thư của máy A không khớp khóa riêng của máy B. Một chứng thư mẫu cố định cũng sẽ hết hạn.

**3. RSA có trực tiếp mã hóa mọi mật khẩu gửi qua mạng không?**

Trong luồng TLS 1.3 dùng chứng thư của đồ án, RSA phục vụ xác thực máy chủ bằng chữ ký. Sau bắt tay, hai bên dùng khóa lưu lượng đối xứng để bảo vệ kết nối. Việc mã hóa nội dung kho bằng AES-GCM diễn ra riêng trong trình duyệt.

**4. Có HTTPS rồi thì vì sao còn mã hóa kho?**

HTTPS bảo vệ lúc truyền. Khi kết nối kết thúc tại máy chủ, máy chủ có thể đọc nội dung yêu cầu HTTP. Vì trình duyệt đã mã hóa mục trước khi gửi, phần nội dung kho mà API đọc được vẫn ở dạng bản mã.

**5. Lấy được file database và totp.key thì đọc được mật khẩu đã lưu không?**

Hai tệp này đủ để đe dọa bí mật của ứng dụng xác thực vì có thể giải mã seed TOTP. Chúng không trực tiếp cung cấp khóa kho. Tuy vậy, người có bản sao database có thể thử đoán mật khẩu chính ngoại tuyến. Vì thế vẫn cần mật khẩu chính mạnh và bảo vệ cả database lẫn khóa TOTP.

**6. Vì sao máy bạn khác có 12 mục mẫu nhưng bảng users lại trống?**

[Hàm demoData](../web/model.js#L11) tạo 12 mục giả trong bộ nhớ trình duyệt. Để thử lưu dữ liệu thật của ứng dụng, cần tạo tài khoản thử và xác nhận 2FA. Các bản chạy local có database riêng, nên tài khoản tạo trên máy A không tự xuất hiện trên máy B.

**7. Đổi chứng thư HTTPS có phải mã hóa lại toàn bộ kho không?**

Không. Chứng thư và khóa TLS phục vụ kết nối. Khi đổi mật khẩu chính bằng chức năng xoay khóa, ứng dụng mới tạo khóa kho mới và mã hóa lại từng mục.

**8. Nếu lỡ đưa khóa vào một file Markdown rồi xóa ở commit sau thì sao?**

Nội dung vẫn có thể còn trong lịch sử Git và các bản clone. Cần xử lý khóa như đã lộ, thay thế hoặc thu hồi theo loại khóa và đánh giá dữ liệu bị ảnh hưởng. Riêng khóa bọc seed cần kế hoạch chuyển đổi dữ liệu hoặc liên kết lại 2FA để tránh làm mất quyền truy cập.

## Tài liệu đối chiếu

- [TLS 1.3, RFC 8446 mục 4.4.3](https://www.rfc-editor.org/rfc/rfc8446.html#section-4.4.3) giải thích vai trò chữ ký CertificateVerify.
- [Tài liệu OpenSSL x509](https://docs.openssl.org/3.5/man1/openssl-x509/) mô tả trường chứng thư, thời hạn và fingerprint.
- [Hướng dẫn GitHub khi lộ dữ liệu nhạy cảm](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) giải thích ảnh hưởng của lịch sử Git và bản clone.
- [Ôn tập tổng hợp](ON-TAP.md) và [thiết kế hệ thống](THIET-KE.md) giải thích các luồng xác thực, quản lý phiên, mã hóa và khôi phục.
