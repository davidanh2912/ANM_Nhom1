# KeyVault · Quản lý mật khẩu và xác thực hai lớp

**Đồ án An ninh mạng · HaUI**
Bản thiết kế triển khai cho một máy chủ, một tiến trình API và một CSDL SQLite. Số trang tài liệu tham khảo được tính từ trang đầu tệp PDF, trừ khi ghi rõ trang in.

## (a) Thiết kế và cơ sở lý thuyết

### 1. Threat model và bề mặt tấn công

**Tài sản.** Mật khẩu chính và khóa kho quyết định khả năng đọc dữ liệu. Mật khẩu đăng nhập, TOTP, mã dự phòng và cookie quyết định quyền gọi API. Tên tài khoản, email, danh sách phiên, kích thước bản mã và thời điểm truy cập cũng cần được bảo vệ.

**Ranh giới tin cậy.** Trình duyệt nhận mã ứng dụng từ cùng origin qua TLS. Máy chủ biết danh tính, xử lý mật khẩu đăng nhập trong bộ nhớ và có khả năng giải mã seed TOTP. Chỉ trình duyệt có mật khẩu chính và khóa giải mã kho. Quản trị viên có thể thực hiện sao lưu CSDL mà không cần mở kho.

**Bề mặt tấn công.** Xét người ngoài gửi yêu cầu qua mạng, người có tài khoản hợp lệ tìm cách truy cập kho khác, kẻ có bản sao CSDL, người có cookie bị đánh cắp và mã độc trên thiết bị. Điểm vào gồm màn hình đăng nhập, liên kết ứng dụng xác thực, khôi phục, refresh, CRUD, xoay khóa, clipboard, gói JavaScript, tệp khóa và bản sao lưu.

| STRIDE | Tình huống | Kiểm soát đã triển khai | Giới hạn |
|---|---|---|---|
| S · Giả mạo | Dò mật khẩu, phishing, phát lại TOTP, chiếm phiên | Argon2id, hạn mức theo IP và tài khoản, TOTP bắt buộc, bước thời gian tăng dần, cookie HttpOnly, xoay refresh và thu hồi khi dùng lại | Trang giả có thể chuyển tiếp OTP theo thời gian thực. Email mới chỉ là tên đăng nhập |
| T · Sửa đổi | MITM, tráo bản mã, ghi đè dữ liệu mới bằng bản cũ, sửa bản sao lưu | TLS 1.3, AES-GCM với dữ liệu xác thực bổ sung, kiểm tra phiên bản, giao dịch nguyên tử, snapshot có tag | Khôi phục toàn bộ DB về trạng thái cũ hợp lệ vẫn có thể vượt kiểm tra GCM |
| R · Chối bỏ | Phủ nhận lần đăng nhập, đổi khóa hoặc xóa mục | Nhật ký định danh người dùng, loại sự kiện và giờ máy chủ. Thao tác ghi kho và sự kiện nằm trong cùng giao dịch | Người sửa được DB có thể sửa cả nhật ký. Chưa có kho log bất biến độc lập |
| I · Lộ lọt | Đọc trộm DB, XSS, log, trình quản lý clipboard | Mã hóa ở client, không tải favicon ngoài, React hiển thị văn bản, CSP, no-store, ẩn lại sau 15 giây, thử xóa clipboard, tự khóa | Thiết bị đã bị chiếm quyền có thể đọc RAM, ghi phím hoặc chụp màn hình |
| D · Từ chối dịch vụ | Làm cạn RAM qua Argon2, body quá lớn, mất tệp | Tối đa 4 tác vụ Argon2 đồng thời, giới hạn body, timeout, WAL, sao lưu mã hóa và phục hồi thử | Một máy chủ vẫn là điểm lỗi đơn. Hạn mức theo tài khoản có thể làm gián đoạn đăng nhập |
| E · Leo quyền | Truy cập sai chủ, SQL injection, CSRF, dùng nhầm cookie khi chuyển tài khoản | Lấy chủ sở hữu từ session, ràng buộc cả user_id và id, câu lệnh tham số hóa, Zod strict, kiểm tra origin, CSRF và ngữ cảnh phiên | XSS chạy trong origin hợp lệ vẫn có thể hành động thay người dùng |

**Đối chiếu học liệu.** Bài giảng của TS. Lê Thị Anh, trang 6–8, dùng tam giác CIA. Bí mật thể hiện ở việc lộ DB không trực tiếp cung cấp bản rõ kho. Toàn vẹn thể hiện ở tag, ngữ cảnh của bản mã và việc từ chối ghi đè phiên bản. Sẵn sàng thể hiện ở hạn mức có thời hạn, mã dự phòng, thùng rác và khả năng phục hồi. Trang 14–16 và 21–24 phân biệt phát lại, xác thực, điều khiển truy cập và toàn vẹn. Trong KeyVault, xác minh TOTP chỉ cấp phiên. Mỗi truy vấn vẫn phải kiểm tra chủ tài nguyên. Trang 259 giải thích nguy cơ đoán mật khẩu và phần mềm thu thập thông tin.

*William Stallings, Network Security Essentials, ấn bản 6*, chương 4, trang PDF 123–124, đặt vấn đề xác thực và phân phối khóa. Mục 11.3, trang PDF 400, giải thích vai trò của salt trước tấn công từ điển ngoại tuyến. KeyVault dùng salt độc lập cho đăng nhập và dẫn xuất khóa. Salt không làm mật khẩu yếu trở nên khó đoán.

Báo cáo Viettel Threat Intelligence 6 tháng đầu 2026, bảng 3, trang PDF 13 (trang in 14), mô tả stealer thu thập cookie, token và thông tin tự điền. Báo cáo Check Point *Cyber Security Report 2026*, chương 7, trang 86, nhấn mạnh lạm dụng danh tính và token. Hai rủi ro này là cơ sở cho thời hạn phiên ngắn, thu hồi theo thiết bị và xác minh lại trước thao tác nhạy cảm.

### 2. Sơ đồ kiến trúc

```mermaid
flowchart LR
  subgraph C["Thiết bị của người dùng"]
    UI["React · giao diện tiếng Việt"]
    VC["Vault Crypto Module<br/>Web Crypto · PBKDF2 và AES-GCM"]
    UI <-->|"Bản rõ và khóa trong RAM"| VC
    APP["Ứng dụng Authenticator"]
  end
  subgraph S["Máy chủ KeyVault"]
    GW["HTTPS gateway<br/>Host · Origin · CSRF · giới hạn"]
    AUTH["Auth & Sessions<br/>Argon2id · rotation"]
    VAULT["Vault API<br/>Chủ sở hữu · phiên bản"]
    MFA["2FA Service<br/>TOTP · mã dự phòng"]
    AUDIT["Audit Service<br/>Chỉ ghi loại sự kiện"]
    GW --> AUTH
    AUTH <--> MFA
    AUTH --> VAULT
    AUTH --> AUDIT
    VAULT --> AUDIT
    MFA --> AUDIT
  end
  UI <-->|"TLS 1.3 · JSON và cookie"| GW
  UI <-->|"Quét QR và nhập OTP"| APP
  KEK["Khóa bọc seed tách khỏi DB"] --> MFA
  AUTH --> DB[("SQLite · WAL")]
  MFA --> DB
  VAULT -->|"Bản mã và metadata"| DB
  AUDIT --> DB
  DB --> SNAP["Snapshot AES-GCM<br/>khóa sao lưu độc lập"]
```

Gateway và các dịch vụ là các mô-đun logic trong cùng tiến trình. Phần tĩnh và API dùng chung origin. Không có CORS đa miền, JavaScript CDN, dịch vụ QR hoặc yêu cầu mạng tới các website được lưu. Giao diện dùng biểu tượng cục bộ.

**Phân công mật mã.** Theo bài giảng HaUI trang 39, 58–64, 118 và 133–137, mật mã đối xứng, mật mã bất đối xứng, hàm băm và TLS giải quyết các bài toán khác nhau. TLS xác thực máy chủ bằng chứng thư và chữ ký khóa công khai, thỏa thuận bí mật phiên, sau đó dùng khóa đối xứng bảo vệ đường truyền. Trình duyệt dùng AES-256-GCM riêng cho kho. Máy chủ dùng Argon2id để kiểm tra mật khẩu đăng nhập. Không có cặp khóa bất đối xứng riêng để quản trị viên mở kho.

**Phạm vi zero-knowledge.** Với mã client đã kiểm tra và thiết bị tin cậy, backend không nhận mật khẩu chính, khóa kho, tên dịch vụ, tên đăng nhập của mục, URL, mật khẩu lưu, thư mục, trạng thái yêu thích hoặc ghi chú. Backend biết email tài khoản, KDF salt, khóa kho đã bọc, số mục, ID, phiên bản, độ dài, hoạt động và thiết bị ở mức loại trình duyệt. Đây là mô hình mã hóa kho phía client. Máy chủ phân phối JavaScript độc hại vẫn có thể đánh cắp dữ liệu sau khi người dùng mở kho. Người có bản sao DB có thể thử đoán mật khẩu chính ngoại tuyến.

### 3. Luồng nghiệp vụ

#### 3.1 Đăng ký và khởi tạo

1. Chuẩn hóa email về chữ thường. Giao diện yêu cầu hai mật khẩu khác nhau, mỗi mật khẩu 15–256 ký tự. Nên dùng hai cụm từ dài, độc lập. Mật khẩu chính chỉ được nhập vào biểu mẫu cục bộ.
2. Client sinh salt 16 byte. PBKDF2-HMAC-SHA256 chạy 600.000 vòng trên UTF-8 của mật khẩu chính, tạo khóa chính AES 256 bit. Tham số được cố định cho định dạng v1 theo [khuyến nghị về PBKDF2 của OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Web Crypto có sẵn trong trình duyệt giúp giảm số phụ thuộc xử lý bí mật. PBKDF2 ít tốn bộ nhớ hơn Argon2id nên mật khẩu chính dài là đặc biệt quan trọng.
3. Client sinh **khóa kho độc lập 32 byte** bằng CSPRNG và bọc bằng khóa chính. Mỗi lượt AES-GCM sinh IV 12 byte mới, tag 16 byte, AAD là JSON UTF-8 của `["KeyVault-v1",email,generation]`. Không tái dùng IV với cùng khóa. [Quy tắc IV và AAD của AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams).
4. Qua HTTPS, API nhận email, mật khẩu đăng nhập, salt KDF và gói khóa. API sinh salt đăng nhập riêng 16 byte, dùng [Argon2id của Node.js](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptoargon2algorithm-parameters-callback) với 65.536 KiB, ba lượt, một luồng và đầu ra 32 byte. Không lưu hoặc log mật khẩu đăng nhập. Cấu hình này cần được đo tải trước khi tăng số worker. Phiên bản hiện hành cố định tham số Argon2id trong mã nguồn.
5. Cấp challenge đăng ký 5 phút. Máy chủ sinh seed 20 byte, chỉ trả Base32 cho challenge thiết lập, bọc AES-GCM bằng khóa TOTP riêng với AAD theo user. Client tạo QR otpauth cục bộ. Chỉ sau khi xác nhận mã đầu tiên mới có phiên và 10 mã dự phòng. Nếu dừng giữa chừng, đăng nhập bằng mật khẩu tài khoản để tiếp tục thiết lập.
6. Lưu riêng các mã dự phòng, nhập lại mật khẩu chính để mở kho. Việc yêu cầu nhập lại giúp sớm phát hiện người đăng ký không nhớ mật khẩu chính.

#### 3.2 Đăng nhập, 2FA và cấp phiên

1. Backend kiểm tra hạn mức, chạy Argon2id cả khi email không tồn tại và so sánh trong thời gian hằng với đầu vào có độ dài cố định. Sai thông tin trả cùng lỗi. Đúng mật khẩu chỉ nhận cookie challenge ngẫu nhiên. DB lưu digest của challenge.
2. TOTP dùng HMAC-SHA-1, sáu chữ số, bộ đếm 64 bit big-endian, bước 30 giây, cửa sổ lệch ±1 bước. HMAC-SHA-1 ở đây phục vụ tương thích Authenticator. Thuật toán băm mật khẩu đăng nhập là Argon2id. Xem [RFC 6238, mục 5.2 và phụ lục B](https://www.rfc-editor.org/rfc/rfc6238.html).
3. Trong giao dịch ghi, kiểm tra bước khớp lớn hơn `last_step`, cập nhật có điều kiện và tiêu thụ challenge. Nếu thất bại, rollback, bộ đếm thử sai vẫn được giữ. Mã vừa dùng để đăng nhập không dùng lại được để đổi khóa. Cần đồng bộ đồng hồ máy chủ.
4. Máy chủ cấp access ngẫu nhiên 256 bit trong 5 phút và refresh ngẫu nhiên 256 bit có hạn tuyệt đối 12 giờ kể từ lúc đăng nhập. Tất cả cookie dùng tiền tố `__Host-`, Path=/, Secure, HttpOnly, SameSite=Strict và không có Domain. Xem [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
5. Khi access hết hạn, client tuần tự hóa refresh qua Web Locks khi khả dụng. Server thay cả hai token, giữ digest refresh cũ gắn với phiên. Dùng lại refresh cũ làm mất hiệu lực phiên đó ngay, gồm cả access mới. Áp dụng nguyên tắc xoay và phát hiện phát lại tại [RFC 9700 mục 4.14.2](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14.2).
6. Trình duyệt lấy gói khóa, dẫn xuất khóa chính và mở khóa kho cục bộ. Khóa Web Crypto không cho xuất. Mật khẩu chính sai dẫn đến kiểm tra tag thất bại. Sau 5 phút không tương tác, ứng dụng bỏ tham chiếu đến kho và khóa. Khóa kho giữ phiên để có thể mở lại. Đăng xuất thu hồi phiên và xóa cookie. Các tab nhận tín hiệu đổi phiên, kho đang mở kiểm tra lại phiên mỗi phút. JavaScript và bộ thu gom rác không bảo đảm xóa vật lý mọi bản sao chuỗi trong RAM.

#### 3.3 Thêm, sửa, xem, sao chép và xóa

| Thao tác | Trình duyệt | Máy chủ |
|---|---|---|
| Thêm | Sinh UUIDv4, revision 1. Mã hóa toàn bộ nội dung với AAD `["Item-v1",email,generation,id,revision]` | Chỉ chấp nhận generation hiện hành, ID mới, đúng kích thước và chủ từ session |
| Xem và tìm | Giải mã khi mở kho, lọc cục bộ. Chỉ hiển thị khi tag hợp lệ. Ẩn mật khẩu sau 15 giây | Trả bản mã của đúng user. Có nhật ký tải kho, không theo dõi thao tác đọc từng ký tự |
| Sửa | Tăng revision, sinh IV mới. Cờ yêu thích, thư mục và ngày sửa đều nằm trong bản mã | UPDATE với revision trước. Trả 409 nếu có thay đổi đồng thời |
| Sao chép | Ghi clipboard. Sau 30 giây hoặc khi khóa, thử so dấu băm nội dung hiện tại rồi xóa nếu còn khớp | Không gọi API |
| Xóa và khôi phục | Di chuyển vào thùng rác bằng cờ đã mã hóa. Khôi phục bằng cách đảo cờ | PUT có phiên bản. Xóa vĩnh viễn dùng DELETE có xác nhận và kiểm tra phiên bản |

Clipboard cần quyền trình duyệt và tab có focus. Khi tab mất focus, việc dọn có thể chờ tới lúc quay lại. Khi bị chặn, ứng dụng báo cần xóa thủ công. Đóng tab, lịch sử clipboard và đồng bộ hệ điều hành nằm ngoài khả năng kiểm soát. Xóa một hàng không xóa tức thì dữ liệu khỏi WAL hay bản sao lưu cũ.

**Điểm sức khỏe** là trung bình điểm từng mục còn hoạt động. Dưới 10 ký tự hoặc dưới 6 ký tự phân biệt được 30 điểm. Từ 16 ký tự, ít nhất 3 trong 4 nhóm chữ thường, chữ hoa, số, ký tự khác và đủ 6 ký tự phân biệt được 100 điểm. Các mục còn lại được 70 điểm. Đây là chỉ báo cục bộ, không ước lượng chính xác entropy hoặc phát hiện rò rỉ.

#### 3.4 Khôi phục và xoay khóa

| Sự cố hoặc yêu cầu | Điều kiện | Kết quả |
|---|---|---|
| Mất điện thoại | Mật khẩu tài khoản và một mã dự phòng | Tiêu thụ mã trong DB, thu hồi mọi phiên, yêu cầu QR và OTP mới trước khi cấp phiên. Bộ mã cũ bị thay thế sau khi liên kết thành công |
| Quên mật khẩu đăng nhập | Email, TOTP mới và một mã dự phòng | Băm mật khẩu đăng nhập mới với salt mới, tiêu thụ cả hai bằng chứng trong một giao dịch, thu hồi phiên và challenge. Khóa kho giữ nguyên |
| Đổi mật khẩu đăng nhập | Phiên hợp lệ, mật khẩu hiện tại và TOTP mới | Thay verifier, thu hồi mọi phiên và challenge |
| Thay bộ mã dự phòng | Phiên, mật khẩu đăng nhập và TOTP mới | 10 mã mới, mỗi mã 120 bit ngẫu nhiên. Lưu SHA-256 theo ngữ cảnh user và mã. Entropy cao cho phép dùng digest nhanh. Chỉ hiển thị một lần |
| Đổi mật khẩu chính hoặc nghi lộ khóa | Phiên, mật khẩu đăng nhập, OTP mới, kiểm tra mật khẩu chính hiện tại trên client | Tạo salt và khóa kho mới, tăng generation, mã hóa lại **mọi** mục kể cả thùng rác. API đối chiếu tập ID và từng revision trong một giao dịch, thay gói khóa, thu hồi mọi phiên. Xung đột làm rollback toàn bộ |
| Quên mật khẩu chính | Không có khóa khôi phục kho hoặc cơ chế ký gửi | **Không thể giải mã kho cũ**. Mã dự phòng chỉ giải quyết xác thực. Bản sao lưu cũng cần mật khẩu chính tương ứng |

Xoay khóa không làm mất khả năng giải mã các bản sao đã bị lấy trước đó nếu kẻ khác có khóa cũ. Khi nghi lộ dữ liệu, cần đổi cả mật khẩu tại các dịch vụ liên quan. Không dùng lại mật khẩu chính trong bước đặt lại mật khẩu đăng nhập vì backend không thể kiểm tra hai giá trị khi không biết mật khẩu chính.

### 4. Thiết kế cơ sở dữ liệu

DDL đầy đủ nằm trong [server/schema.sql](../server/schema.sql). Các bảng dùng SQLite STRICT, khóa ngoại bật và ON DELETE CASCADE cho dữ liệu phụ thuộc. Số thời gian là mili giây Unix, trừ last_step là chỉ số bước TOTP.

| Bảng | Nội dung | Chỉ mục và ràng buộc chính |
|---|---|---|
| users | id, email, salt, verifier, kdf_salt, wrapped, generation | PK id, email UNIQUE NOCASE, generation dương, wrapped JSON |
| vault_items | user_id, id, revision, box | PK ghép (user_id,id) phục vụ truy vấn danh sách theo chủ. revision dương, box JSON hợp lệ |
| two_factor_auth | user_id, secret đã bọc, last_step | user_id vừa là PK vừa là FK, mỗi người một seed hiện hành |
| recovery_codes | user_id, digest | PK ghép. DELETE có điều kiện khi tiêu thụ. Không lưu mã thô |
| challenges | digest, user_id, kind, pending đã bọc, expires | PK digest, CHECK loại login/enroll/recover, index chủ và hạn |
| sessions | id, user_id, device, created, access, access_until, refresh, expires | PK id, UNIQUE trên từng digest token. Index (user_id,created) và expires. Tên trình duyệt rút gọn đại diện thiết bị |
| spent_refresh | digest, session_id | PK digest, index session_id, xóa theo phiên |
| audit_logs | id, user_id, event, time | PK id, index (user_id,id DESC). Không có trường văn bản tự do của người dùng |
| limits | bucket, attempts, expires | PK bucket bằng digest phạm vi, index expires. Cửa sổ cố định, dọn hạn mỗi phút |

WAL và synchronous FULL hỗ trợ khôi phục sau sự cố. Ghi nhạy cảm dùng BEGIN IMMEDIATE. Server kiểm tra cấu trúc gói trước khi ghi, không thể kiểm tra tag kho vì không có khóa. Audit hiện chưa có chính sách hết hạn, cần quản lý dung lượng. Hướng dẫn sao lưu, thử phục hồi và giới hạn vận hành ở [README](../README.md).

### 5. Đặc tả API

Tất cả đường dẫn dưới đây có tiền tố `/api`. Chỉ HTTPS, cùng origin và header `X-KeyVault: 1`. Gọi GET /csrf để lấy token và cookie ràng buộc trình duyệt. Mọi POST, PUT, DELETE gửi Origin chính xác, `Content-Type: application/json`, `X-CSRF-Token` khớp cookie và body JSON kể cả khi chỉ là `{}`. Dùng cookie phiên và `X-Session-Id` từ /auth/me cho các thao tác ký hiệu **P**. Header này phát hiện tab cũ, không thay thế access token.

**Quy ước.** Tất cả phản hồi thành công dùng HTTP 200. Trường nhị phân là Base64URL chuẩn không padding. `box = {iv, ciphertext, tag}` có IV 12 byte, tag 16 byte. `wrapped` là box với ciphertext 32 byte. `salt` truyền qua API là salt KDF 16 byte. `item = {id, revision, generation, box}`. `proof = {password, otp}` chứa mật khẩu **đăng nhập** và chuỗi sáu chữ số. Server từ chối trường thừa trong các schema ghi. Xem [validation.js](../server/validation.js).

| Phương thức và đường dẫn | Đầu vào | Kết quả |
|---|---|---|
| GET /csrf | Header ứng dụng | csrf, Set-Cookie CSRF |
| POST /auth/register | email, password, salt, wrapped | next=setup, cookie challenge |
| POST /auth/login | email, password | next=verify hoặc setup nếu chưa liên kết. Cookie challenge |
| POST /2fa/setup | {} và challenge enroll/recover | secret Base32 của seed đang chờ |
| POST /2fa/verify | otp hoặc recovery cùng challenge | authenticated và cookie phiên. Trả codes khi vừa liên kết. Khi nhận recovery trả next=setup |
| GET /auth/me | Access cookie | sessionId, email, salt, wrapped, generation, remaining |
| POST /auth/refresh | {} và refresh cookie | Hai cookie mới, giữ trần thời gian của phiên |
| POST /auth/logout | {} | Thu hồi phiên hiện tại, xóa cookie phiên và challenge |
| POST /auth/reset | email, newPassword, otp, recovery | authenticated=false |
| POST /auth/password **P** | proof và newPassword | authenticated=false |
| POST /2fa/codes **P** | proof | codes mới |
| GET /vault **P** | Không có body | generation và items gồm id, revision, box |
| GET /vault/{id} **P** | UUIDv4 | id, revision, box |
| POST /vault **P** | item mới | ok=true |
| PUT /vault/{id} **P** | item có ID khớp và revision tăng 1 | ok=true |
| DELETE /vault/{id} **P** | generation và revision hiện tại | ok=true |
| POST /vault/rotate-key **P** | proof, generation kế tiếp, salt, wrapped, items toàn bộ phiên bản mới | authenticated=false |
| GET /audit-logs **P** | Không có body | Tối đa 100 sự kiện mới nhất của chủ phiên, gồm event và time |
| GET /sessions **P** | Không có body | id, device, created, expires, current mỗi phiên |
| DELETE /sessions **P** | {} | Thu hồi phiên khác và challenge còn mở |

**Lỗi.** API trả một khóa JSON, ví dụ `{"error":"STALE_VAULT"}`. Không trả stack trace, truy vấn, token hoặc thông tin xác thực.

| HTTP | Mã | Xử lý phía client |
|---|---|---|
| 400 | INVALID_INPUT | Kiểm tra JSON, trường và độ dài |
| 401 | AUTH_FAILED, CHALLENGE_EXPIRED | Kiểm tra thông tin, đợi mã mới hoặc đăng nhập lại |
| 401 | SESSION_EXPIRED, SESSION_CHANGED | Chỉ thử refresh một lần khi hết hạn. Nếu phiên đã đổi, đóng kho |
| 403 | CSRF, FORBIDDEN | Kiểm tra origin và token, không bỏ kiểm tra |
| 404 | NOT_FOUND | Không có tài nguyên trong phạm vi được phép |
| 409 | REGISTRATION_FAILED, STALE_VAULT, VAULT_FULL | Kiểm tra email, mở lại bản mới hoặc dọn thùng rác. Không tự ghi đè |
| 413, 415 | BODY_TOO_LARGE, JSON_REQUIRED | Thu nhỏ nội dung hoặc sửa định dạng |
| 429 | RATE_LIMIT | Chờ hết cửa sổ giới hạn |
| 500, 503 | INTERNAL, BUSY | Kiểm tra vận hành hoặc thử lại sau. Đọc lại trạng thái trước khi gửi lại thao tác ghi |

**Hạn mức** tính cả lần hợp lệ. Tổng 240 yêu cầu API/IP/phút, đăng ký 8/IP/giờ, đăng nhập 10/email và 40/IP trong 10 phút, xác minh 5/challenge và 8/người trong 5 phút, reset 5/email và 8/IP trong 10 phút, refresh 60/IP/phút, thao tác cần proof 8/người trong 5 phút. Body thường tối đa 24 KiB, xoay khóa tối đa 4.000.000 byte. Kho chứa tối đa 200 mục kể cả thùng rác, mỗi bản rõ JSON tối đa 12 KiB. Giới hạn này cho phép xoay toàn bộ khóa trong một giao dịch.

## (b) Cấu trúc thư mục

```text
ANM_Nhom1/
├── web/
│   ├── main.jsx, Auth.jsx, Dashboard.jsx    Phiên giao diện và điều hướng
│   ├── Records.jsx, Health.jsx, Security.jsx
│   ├── crypto.js, clipboard.js, api.js      Mã hóa tại client, bộ nhớ tạm và gọi API
│   ├── ui.jsx, model.js, Logos.jsx, styles.css
│   └── index.html, public/                  Tài nguyên cùng origin
├── server/
│   ├── main.js, local.js, http.js           Cấu hình, HTTPS, CSRF, CSP
│   ├── api.js, validation.js                Quyền sở hữu, nghiệp vụ và giao dịch
│   ├── security.js, schema.sql              Argon2id, seed, TOTP và DDL
│   └── snapshot.js                          Sao lưu và phục hồi
├── scripts/                                 Build và CLI sao lưu
├── tests/                                   Unit, HTTPS và Chrome
├── docs/                                    Thiết kế và nguồn hình minh họa
├── package.json, pnpm-lock.yaml, pnpm-workspace.yaml
└── README.md
```

`dist/` là bản build. `.local/` chỉ chứa cấu hình và dữ liệu cục bộ. Cả hai đều được loại khỏi Git.

## (c) Code mẫu lấy từ phần triển khai

**Tạo khóa kho** trong [web/crypto.js](../web/crypto.js). Hàm masterKey dẫn xuất khóa bọc. seal tách tag khỏi kết quả Web Crypto. importVault đặt extractable=false.

```js
export async function createVault(email, password, generation = 1) {
  const salt = encode(random(16)), raw = random(32)
  try {
    const master = await masterKey(password, salt)
    const wrapped = await seal(master, raw, wrapContext(email, generation))
    return { key: await importVault(raw), salt, wrapped }
  } finally {
    raw.fill(0)
  }
}
```

**Băm mật khẩu tài khoản** trong [server/security.js](../server/security.js). Khi đăng nhập, truyền lại salt của người dùng. Khi tạo hoặc đổi mật khẩu, sinh salt mới.

```js
export async function hashPassword(password, salt = token(16)) {
  const hash = await derive("argon2id", {
    message: Buffer.from(password),
    nonce: Buffer.from(salt, "base64url"),
    memory: 65536, passes: 3, parallelism: 1, tagLength: 32,
  })
  return { salt, verifier: hash.toString("base64url") }
}
```

**TOTP và chống phát lại** trong [security.js](../server/security.js) và [api.js](../server/api.js). Điều kiện trong UPDATE buộc bước thời gian tăng kể cả khi nhiều yêu cầu cùng đến. Giao dịch tiêu thụ challenge và cấp phiên chỉ commit sau khi điều kiện này thỏa mãn.

```js
export function matchStep(seed, code, last, now = Date.now()) {
  const current = Math.floor(now / 30000)
  let matched = -1
  for (const step of [current - 1, current, current + 1]) {
    if (equal(totp(seed, step), code)) matched = step
  }
  return matched > last ? matched : null
}
```

```sql
UPDATE two_factor_auth
SET last_step = ?
WHERE user_id = ? AND last_step < ?
```

Tham số thứ nhất và thứ ba là bước khớp, tham số thứ hai lấy từ challenge hoặc session. Nếu không có hàng nào thay đổi, API từ chối xác minh.

## (d) Danh sách kiểm thử bảo mật

Các ca tự động dùng dữ liệu ngẫu nhiên mới, DB tạm và chứng thư HTTPS riêng. Xem [hướng dẫn chạy](../README.md).

| Nhóm | Ca kiểm thử | Kết quả mong đợi |
|---|---|---|
| Unit U1 | Sáu vector HMAC-SHA-1 của RFC 6238, biên ±1, ±2, mã đã dùng, Base32 | Khớp vector, chỉ chấp nhận cửa sổ cho phép và bước tăng |
| U2 | Dùng sai khóa bọc seed hoặc sai chủ | Lỗi xác thực GCM |
| U3 | Cùng mật khẩu với salt khác và cùng salt | Verifier khác ở lần sinh mới, trùng khi kiểm tra đúng |
| U4 | Mật khẩu chính sai, thay email, generation, ID, revision, IV, tag, ciphertext | Không trả bản rõ. Hai lần mã hóa sinh IV khác, khóa kho không xuất được |
| U5 | Bộ sinh mật khẩu và mã dự phòng | Đúng độ dài và nhóm ký tự. 10 mã độc lập, mỗi mã 24 ký tự Base32 |
| HTTPS I1 | Origin sai, CSRF sai, sai Content-Type, trường ngoài schema, body quá lớn | 403, 415, 400 hoặc 413, không kèm chi tiết nội bộ |
| I2 | Sai mật khẩu, chỉ có mật khẩu, thử dùng lại OTP, challenge, access và refresh cũ | Từ chối, thu hồi đúng phiên bị phát lại và có audit |
| I3 | CRUD hai chủ, ID sai, session tab cũ, version cũ, thiếu mục khi xoay, tìm chuỗi bí mật trong DB/WAL/audit | Cô lập chủ, rollback toàn bộ nếu thiếu, mở lại được bằng khóa mới. Không có các chuỗi thử dạng rõ |
| I4 | Mất điện thoại, phát lại mã dự phòng, liên kết seed mới, thay bộ mã | Không cấp phiên trước khi liên kết. Bộ mã cũ hết hiệu lực |
| I5 | Reset với OTP đã dùng rồi thử lại đúng | Không mất mã khi giao dịch lỗi, thu hồi phiên và challenge, kho cũ mở được |
| I6 | Đổi mật khẩu khi có hai phiên | Cả access và refresh ở cả hai phiên bị từ chối |
| I7 | Gửi sai 5 lần cho một challenge | Lần thứ 6 trả 429 |
| I8 | Khôi phục snapshot sai khóa, đúng khóa và ghi đè đường dẫn có sẵn | Từ chối sai khóa và ghi đè, bản đúng giữ kho, loại session và mã cũ |
| Chrome E1 | Năm kích thước 320–1440 px, tìm, lọc, lưới, tự khóa | Không tràn ngang, kết quả đúng, khóa sau thời hạn |
| E2 | Clipboard giả lập, giữ nguyên hoặc bị thay | Xóa sau 30 giây nếu còn khớp, giữ nội dung mới |
| E3 | Đăng ký, OTP, mở kho, tạo, khóa lại, sửa tên chứa thẻ b vô hại, xóa mềm, khôi phục, đăng xuất | Thẻ hiện dưới dạng chữ. Không thấy ba chuỗi thử gồm mật khẩu chính, tên mục và mật khẩu mục trong URL hay request body |

**Các ca cần làm thêm trước khi triển khai thực tế**

- Kiểm tra trình duyệt thật với quyền đọc clipboard bị từ chối, tab nền và hệ điều hành có lịch sử clipboard. Thử ứng dụng Authenticator độc lập với thiết bị lệch giờ.
- Kiểm tra nhiều tiến trình, tải đồng thời, kích thước tối đa, ổ đĩa đầy, mất điện khi xoay khóa và thời gian phục hồi trên hạ tầng đích.
- Kiểm tra vòng đời chứng thư, quyền đọc tệp bí mật, nhật ký proxy và cảnh báo sử dụng lại refresh. Kiểm tra các trường đầu vào chứa dấu nháy, Unicode và ký tự HTML ở môi trường thử riêng.
- Đánh giá độc lập mã client, quy trình phát hành và khả năng phát hiện rollback DB. Các bài kiểm thử chức năng chưa chứng minh hệ thống an toàn trước mọi tấn công.
