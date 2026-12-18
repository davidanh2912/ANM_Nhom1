# Ôn tập An ninh mạng với KeyVault

**[Ôn riêng về khóa bí mật, chứng thư HTTPS và database](KHOA-VA-CHUNG-THU.md)** · Câu trả lời 30 giây, tám câu hỏi mở rộng và bốn bước kiểm tra trước lớp.

**Câu hỏi xuyên suốt** — An đã nhập đúng mật khẩu đăng nhập và mã xác thực trên điện thoại. Vì sao An vẫn chưa đọc được mật khẩu GitHub đã lưu?

Máy chủ đã xác minh danh tính của An và cấp phiên để lấy **bản mã**. Muốn đọc nội dung, trình duyệt còn phải dùng **mật khẩu chính** để mở khóa kho. Hai bước này bảo vệ hai việc khác nhau.

| Thời gian ôn | Nội dung nên học |
|---|---|
| 5 phút | Đọc [ba loại mật khẩu](#mat-khau), [sơ đồ khóa](#khoa) và [bảng số liệu](#thong-so). |
| 15 phút | Học thêm [luồng đăng nhập](#dang-nhap), [chức năng của kho](#chuc-nang), [phiên](#phien) và [khôi phục](#khoi-phuc). |
| 30 phút | Đọc [CIA và các nguy cơ](#cia), [cơ sở dữ liệu](#csdl), sau đó [thực hành và tự vấn đáp](#van-dap). |

> **Khi thực hành** — Tài khoản mẫu chỉ giữ dữ liệu trong tab. Muốn quan sát API, mã hóa và 2FA, hãy dùng tài khoản thử riêng với dữ liệu giả. Không trình chiếu QR, seed, cookie, mã dự phòng hoặc mật khẩu thật.

<a id="mat-khau"></a>

## 1. Ba loại mật khẩu và hai yếu tố xác thực

Giả sử An dùng KeyVault để quản lý tài khoản GitHub.

| Thứ An nhập | Dùng để làm gì? | Hệ thống xử lý ở đâu? |
|---|---|---|
| Mật khẩu đăng nhập KeyVault | Chứng minh An biết bí mật của tài khoản | Gửi qua HTTPS. Máy chủ dùng Argon2id để kiểm tra, lưu salt và kết quả băm. |
| Mật khẩu chính (Master Password) | Mở khóa kho của An | Trình duyệt dẫn xuất khóa. Ứng dụng không gửi giá trị này lên API. |
| Mật khẩu GitHub | Đăng nhập vào một dịch vụ được An lưu trong kho | Trình duyệt mã hóa cùng tên dịch vụ, tên đăng nhập, URL và ghi chú trước khi gửi. |

**Hai mật khẩu có tạo thành 2FA không?** Cả hai cùng thuộc nhóm *điều người dùng biết*. Hai yếu tố đăng nhập của KeyVault là mật khẩu tài khoản và khả năng tạo mã bằng ứng dụng đang giữ bí mật TOTP. Mật khẩu chính được dùng ở bước giải mã sau đó.

Ba câu hỏi giúp phân biệt các bước bảo vệ.

- **Xác thực (Authentication)** — Người đang đăng nhập có chứng minh được danh tính của An không?
- **Phân quyền (Authorization)** — Phiên của An có được đọc hoặc sửa mục đang yêu cầu không?
- **Giải mã (Decryption)** — Trình duyệt có đúng khóa để biến bản mã thành nội dung đọc được không?

**Ví dụ.** Bình đã đăng nhập hợp lệ vào tài khoản của Bình. Dù biết mã định danh của một mục thuộc An, Bình vẫn không có quyền lấy mục đó. API lấy chủ sở hữu từ phiên và kiểm tra cả `user_id` lẫn `id`.

<a id="khoa"></a>

## 2. Băm, dẫn xuất khóa và mã hóa

### 2.1 Chọn công cụ theo việc cần làm

| Kiến thức | Cách hiểu | Ứng dụng trong KeyVault |
|---|---|---|
| Băm mật khẩu bằng Argon2id | Tạo giá trị để kiểm tra lần nhập sau. Mỗi lần thử cần cả thời gian và bộ nhớ. | Máy chủ kiểm tra mật khẩu đăng nhập. |
| Hàm dẫn xuất khóa (KDF) | Từ mật khẩu, salt và tham số cố định, tạo lại cùng một khóa. | Trình duyệt dùng PBKDF2-HMAC-SHA256 để tạo khóa chính. |
| Mã hóa đối xứng | Cùng một khóa bí mật dùng để mã hóa và giải mã. | AES-256-GCM bảo vệ khóa kho và từng mục. |
| Mật mã bất đối xứng | Khóa công khai và khóa riêng có vai trò khác nhau. | Trong TLS, trình duyệt xác minh chứng thư và chữ ký của máy chủ. Sau bắt tay, các khóa phiên đối xứng bảo vệ dữ liệu truyền đi. |
| HMAC | Tạo giá trị kiểm tra từ thông điệp và khóa bí mật dùng chung. | Điện thoại và máy chủ cùng tính mã TOTP từ seed và bước thời gian. |
| Base32, Base64URL | Biểu diễn dữ liệu nhị phân bằng ký tự để tiện truyền, có thể chuyển ngược mà không cần khóa. | Base32 biểu diễn seed, Base64URL biểu diễn IV, bản mã và tag trong JSON. |

**Vì sao không băm luôn mật khẩu GitHub?** Khi An cần sao chép mật khẩu GitHub, ứng dụng phải khôi phục được đúng chuỗi ban đầu. Với mật khẩu đăng nhập KeyVault, máy chủ chỉ cần kiểm tra chuỗi An vừa nhập có khớp hay không.

### 2.2 Đăng ký và tạo kho

Giao diện yêu cầu mật khẩu đăng nhập và mật khẩu chính khác nhau, mỗi mật khẩu từ 15 đến 256 ký tự. Hai nhánh xử lý dùng hai salt ngẫu nhiên độc lập.

```text
Máy chủ
Mật khẩu đăng nhập + salt đăng nhập → Argon2id → giá trị kiểm tra (verifier)

Trình duyệt
Mật khẩu chính + salt kho → PBKDF2 → khóa chính
Bộ sinh số ngẫu nhiên an toàn      → khóa kho 256 bit

Khóa chính + khóa kho      → AES-GCM → gói khóa đã mã hóa (wrapped)
Khóa kho   + nội dung mục  → AES-GCM → gói dữ liệu đã mã hóa (box)
```

**Bọc khóa** là dùng một khóa để mã hóa một khóa khác. Khi mở kho, trình duyệt lấy salt và `wrapped`, tạo lại khóa chính, giải mã `wrapped` để lấy khóa kho, rồi giải mã các mục. Khóa kho được sinh ngẫu nhiên độc lập. Mỗi lần đăng nhập, trình duyệt cần lấy lại đúng khóa kho đã tạo trước đó.

**Salt có cần giấu không?** Có thể lưu salt cạnh kết quả băm. Hai người đặt cùng mật khẩu nhưng được cấp salt khác nhau sẽ có kết quả băm khác nhau với xác suất rất cao. Người có bản sao cơ sở dữ liệu vẫn có thể thử đoán từng mật khẩu ngoại tuyến. Chi phí của Argon2id và PBKDF2 làm mỗi lần thử tốn công hơn. Xem [hướng dẫn lưu mật khẩu của OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

### 2.3 Bốn thành phần cần nhớ khi đọc AES-GCM

| Thành phần | Vai trò | Ví dụ trong mã |
|---|---|---|
| IV, còn gọi là nonce | Giá trị dùng cho một lần mã hóa. Phải tránh lặp IV với cùng khóa. | `random(12)` tạo 12 byte mới cho mỗi lần mã hóa. |
| Ciphertext | Phần dữ liệu được che giấu. | Nội dung mục sau khi mã hóa. |
| Authentication tag | Giá trị để kiểm tra tính xác thực và toàn vẹn khi giải mã. | Tag 16 byte. Kiểm tra thất bại thì không trả bản rõ. |
| AAD | Dữ liệu bổ sung được xác thực nhưng không bị mã hóa trong phép GCM. | Ứng dụng dựng lại từ nhãn định dạng, email, đời khóa, ID và phiên bản mục. |

**Ví dụ tráo bản mã.** Mục GitHub có ID A, mục ngân hàng có ID B. Nếu ai đó sao chép cả IV, ciphertext và tag từ A sang B, trình duyệt vẫn dựng AAD với ID B khi đọc B. Tag không còn khớp, nên giải mã thất bại. Nếu toàn bộ cơ sở dữ liệu bị thay bằng một bản cũ hợp lệ kèm đúng các phiên bản cũ, GCM riêng lẻ không phát hiện được việc quay lui đó.

**Zero-Knowledge trong phạm vi đồ án.** Máy chủ có thể lưu và trả kho mà không có khóa đọc nội dung. Máy chủ vẫn thấy email KeyVault, số mục, ID, phiên bản, kích thước bản mã và nhật ký. Máy chủ cũng có thể giải mã seed TOTP bằng khóa riêng của dịch vụ. Mô hình này phụ thuộc vào trình duyệt, thiết bị và mã JavaScript đáng tin cậy.

Đọc mã theo thứ tự [masterKey](../web/crypto.js#L12) → [createVault](../web/crypto.js#L75) → [unlock](../web/crypto.js#L86) → [encryptItem và decryptItem](../web/crypto.js#L98). Đối chiếu với [hashPassword trên máy chủ](../server/security.js#L18) và [tham số AES-GCM trên MDN](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams).

<a id="dang-nhap"></a>

## 3. Đăng nhập và xác thực hai lớp

### 3.1 Lần đầu liên kết Authenticator

1. Sau đăng ký, máy chủ cấp **challenge**, tức yêu cầu xác minh tạm thời có hạn 5 phút. Challenge chỉ cho phép tiếp tục bước xác minh tương ứng.
2. Máy chủ tạo **seed**, tức bí mật dùng chung dài 20 byte. Trình duyệt tạo QR ngay trên thiết bị. Authenticator quét QR để nhận seed và cấu hình.
3. An nhập mã 6 chữ số đầu tiên. Khi xác minh thành công, máy chủ kích hoạt 2FA, cấp phiên và trả 10 mã dự phòng một lần. An cần lưu chúng ở nơi tách biệt với kho.
4. An nhập mật khẩu chính để mở kho. Nếu đã liên kết từ trước, các lần đăng nhập sau chỉ cần mã hiện hành của ứng dụng ở bước 2FA.

**Vì sao QR nhạy cảm hơn một mã OTP?** QR chứa bí mật cho phép tạo các mã tiếp theo. Một mã OTP chỉ ứng với một bước thời gian. Ứng dụng có thể tạo mã lúc điện thoại ngoại tuyến vì đã có seed và đồng hồ.

### 3.2 Điện thoại và máy chủ tính cùng mã bằng cách nào?

```text
Bước thời gian T = floor(số giây Unix / 30)
H                = HMAC-SHA-1(seed, T biểu diễn bằng 8 byte)
Mã hiển thị       = lấy giá trị 31 bit theo quy tắc HOTP, chia lấy dư cho 1.000.000
                    rồi thêm số 0 vào đầu cho đủ 6 chữ số
```

KeyVault dùng HMAC-SHA-1 trong TOTP để tương thích ứng dụng xác thực. Mật khẩu đăng nhập được bảo vệ bằng Argon2id. Xem [RFC 6238, mục 4 và 5](https://www.rfc-editor.org/rfc/rfc6238.html) và [hàm totp](../server/security.js#L75).

### 3.3 Chống phát lại và chống thử sai khác nhau thế nào?

Giả sử máy chủ đang ở bước 100. Hệ thống xét các bước 99, 100 và 101 để dung sai đồng hồ. Sau khi chấp nhận mã ở bước 100, máy chủ lưu `last_step = 100`.

| Yêu cầu tiếp theo | Kết quả | Lý do |
|---|---|---|
| Gửi lại mã bước 100 ngay lập tức | Từ chối | Bước này đã được dùng. |
| Gửi mã bước 99 | Từ chối | Bước cũ hơn lần đã chấp nhận. |
| Gửi mã bước 101 với challenge mới hợp lệ | Có thể chấp nhận | Nằm trong cửa sổ và lớn hơn 100. |
| Dùng lại challenge đã cấp phiên | Từ chối | Máy chủ đã tiêu thụ challenge đó. |

**Chống phát lại** kiểm tra xem bằng chứng từng hợp lệ có bị dùng lại hay không. **Giới hạn tần suất** hạn chế số lần thử. KeyVault giới hạn 5 lượt xác minh trên mỗi challenge và 8 lượt trên mỗi người trong 5 phút, tính cả lượt thành công. Vượt hạn mức trả HTTP 429.

**Khi demo**, nếu vừa dùng OTP để đăng nhập rồi muốn đổi mật khẩu, hãy chờ mã mới. Một OTP chưa từng dùng vẫn có thể bị trang giả chuyển tiếp theo thời gian thực. [NIST giải thích giới hạn chống phishing của OTP](https://pages.nist.gov/800-63-4/sp800-63b.html#single-factor-otp).

Đọc [kiểm tra bước thời gian](../server/security.js#L82), [cập nhật last_step có điều kiện](../server/api.js#L145) và [luồng xác minh, cấp phiên](../server/api.js#L285).

<a id="chuc-nang"></a>

## 4. Giải thích các chức năng trên giao diện

### 4.1 Theo dấu một lần lưu mật khẩu GitHub

1. **React** nhận dữ liệu từ biểu mẫu. Hàm [save](../web/Dashboard.jsx#L138) tạo UUID cho mục mới, đặt `revision = 1` và ghi thời điểm sửa.
2. **Web Crypto** mã hóa nội dung mục ngay trên trình duyệt. Tên dịch vụ, URL, tên đăng nhập, mật khẩu, ghi chú, thư mục và cờ yêu thích đều ở trong bản mã.
3. **API Node.js** nhận `POST /api/vault` với `id`, `revision`, `generation` và `box`. Máy chủ kiểm tra phiên, cấu trúc dữ liệu, đời khóa và giới hạn kho.
4. **SQLite** lưu mục theo chủ sở hữu và ghi sự kiện trong cùng giao dịch. Sau khi API báo thành công, React cập nhật danh sách.

Khi mở kho lần sau, `GET /api/vault` trả các bản mã. Trình duyệt giải mã khi mở kho. Nút hình con mắt chỉ thay đổi phần đang hiển thị. Vì thế, việc che bằng dấu chấm chủ yếu giúp tránh người bên cạnh nhìn thấy.

### 4.2 Các thao tác thường gặp

| Chức năng | Cách hoạt động và điều cần nhớ |
|---|---|
| Tìm kiếm, lọc, sắp xếp | Chạy trên các mục đã giải mã trong bộ nhớ. Tìm theo tên, tài khoản, URL hoặc thư mục. Dùng Ctrl/⌘ + K để chọn ô tìm kiếm. |
| Yêu thích, thư mục | Lưu thuộc tính trong từng mục mã hóa. Thư mục tự tạo chưa chứa mục nào chỉ tồn tại trong phiên giao diện. |
| Hiện mật khẩu | Tự che lại sau 15 giây. Khóa kho khi rời máy. |
| Sao chép | Thử xóa sau 30 giây. Ứng dụng so dấu băm để tránh xóa nhầm nội dung vừa được chép sau đó. Cần quyền đọc, ghi và tab có tiêu điểm. Lịch sử hệ điều hành có thể giữ bản sao. |
| Chỉnh sửa | Tăng `revision`, dùng IV mới và gửi PUT. Nếu bản trên máy chủ đã thay đổi, API trả 409 để tránh ghi đè. |
| Thùng rác, khôi phục | Thay đổi cờ `deleted` trong mục rồi mã hóa lại bằng PUT. Mục vẫn chiếm chỗ trong kho. |
| Xóa vĩnh viễn | DELETE xóa hàng hiện hành sau xác nhận và kiểm tra phiên bản. Bản sao lưu cũ có thể vẫn giữ dữ liệu. |
| Nhật ký hoạt động | Hiển thị tối đa 100 sự kiện gần nhất của chủ phiên. Máy chủ biết lần tải kho, không biết từng lần người dùng bấm hiện mật khẩu cục bộ. |
| Phiên đăng nhập | Xem loại trình duyệt và thời điểm tạo phiên, thu hồi các phiên khác. Tên trình duyệt chỉ mang tính mô tả. |

### 4.3 Trình tạo mật khẩu và điểm sức khỏe

[Trình tạo](../web/crypto.js#L121) dùng nguồn số ngẫu nhiên phục vụ mật mã của trình duyệt. Giao diện cho chọn 12–48 ký tự, mặc định 20. Chữ hoa và chữ thường luôn có mặt, chữ số và ký tự đặc biệt có thể bật hoặc tắt. Hàm `pick` loại các giá trị dư trước khi chia lấy dư để mỗi ký tự có xác suất được chọn như nhau.

[Hàm strength](../web/model.js#L4) xét độ dài, số ký tự khác nhau và bốn nhóm ký tự. [Báo cáo](../web/Health.jsx#L6) tính trung bình trên các mục ngoài thùng rác.

| Mức | Điều kiện, xét từ trên xuống | Điểm |
|---|---|---|
| Yếu | Dưới 10 ký tự hoặc dưới 6 ký tự khác nhau | 30 |
| Mạnh | Đã qua điều kiện trên, dài từ 16 ký tự và có ít nhất 3 nhóm | 100 |
| Trung bình | Các trường hợp còn lại | 70 |

**Tự tính.** Kho có 8 mật khẩu mạnh, 2 trung bình và 2 yếu. Điểm làm tròn là `(8 × 100 + 2 × 70 + 2 × 30) / 12 ≈ 83`. Con số 83 không phải xác suất an toàn 83%. Công thức chưa kiểm tra mật khẩu bị lộ, trùng giữa các dịch vụ hay chứa mẫu dễ đoán.

<a id="phien"></a>

## 5. Phiên đăng nhập và cookie

**Phiên** là trạng thái máy chủ duy trì sau khi người dùng xác thực thành công. **Token** là giá trị ngẫu nhiên để trình duyệt chứng minh đang giữ phiên đó. **Cookie** là cách trình duyệt lưu và tự gửi token theo các quy tắc đã đặt. KeyVault dùng token ngẫu nhiên và tra cứu dấu băm trong SQLite.

| Thành phần | Có hiệu lực bao lâu? | Dùng cho việc gì? |
|---|---|---|
| Challenge | 5 phút | Hoàn thành bước 2FA đang chờ. |
| Access token | 5 phút, tối đa đến hạn của phiên | Gọi API được bảo vệ. |
| Refresh token | Tối đa đến mốc 12 giờ tính từ lúc đăng nhập | Xin cặp token mới khi access hết hạn. |
| Kho đang mở | Tự khóa sau 5 phút không tương tác | Giữ khóa kho và nội dung đã giải mã trong bộ nhớ ứng dụng. |

### 5.1 Xoay refresh token

Giả sử cặp token ban đầu là A1 và R1. Khi A1 hết hạn, trình duyệt gửi R1. Máy chủ cấp A2 và R2, lưu dấu băm R1 trong bảng `spent_refresh` gắn với phiên. Nếu R1 xuất hiện lần nữa, máy chủ thu hồi cả phiên, kể cả A2 và R2. Các phiên độc lập trên thiết bị khác vẫn có thể hoạt động.

Việc chấp nhận rủi ro phải đăng nhập lại giúp hạn chế thiệt hại khi token bị sao chép. Client dùng Web Locks khi trình duyệt hỗ trợ để giảm khả năng hai tab cùng làm mới một phiên. Xem [nguyên tắc refresh token rotation trong RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14.2), [client](../web/api.js#L43) và [server](../server/api.js#L172).

### 5.2 Ba thuộc tính cookie

- **HttpOnly** ngăn JavaScript đọc giá trị cookie qua `document.cookie`. Trình duyệt vẫn có thể gửi cookie kèm yêu cầu phát sinh từ trang.
- **Secure** yêu cầu truyền cookie qua kết nối HTTPS.
- **SameSite=Strict** hạn chế gửi cookie trong yêu cầu đến từ site khác. API còn kiểm tra Origin và token CSRF cho thao tác ghi.

**Khóa kho hay đăng xuất?** Khi khóa kho, giao diện bỏ tham chiếu tới khóa và dữ liệu đã giải mã. Nếu phiên còn hiệu lực, An có thể nhập lại mật khẩu chính để mở kho. Khi đăng xuất thành công, máy chủ thu hồi phiên hiện tại. Lần truy cập tiếp theo cần đăng nhập và xác minh 2FA lại. Trên máy dùng chung, nên đăng xuất trước khi rời máy.

<a id="khoi-phuc"></a>

## 6. Khôi phục tài khoản và xoay khóa

| Tình huống | Cần có | Điều xảy ra |
|---|---|---|
| Mất điện thoại | Mật khẩu đăng nhập và một mã dự phòng | Tiêu thụ mã, thu hồi mọi phiên, yêu cầu liên kết Authenticator mới. Khi xác minh xong, cấp bộ mã dự phòng mới. |
| Quên mật khẩu đăng nhập | Email, TOTP mới, một mã dự phòng và mật khẩu đăng nhập mới | Tạo salt và giá trị băm mới, thu hồi phiên và challenge. Vẫn dùng mật khẩu chính cũ để mở kho. |
| Đổi mật khẩu đăng nhập | Phiên, mật khẩu đăng nhập hiện tại và TOTP mới | Thay giá trị kiểm tra đăng nhập và thu hồi mọi phiên. Nội dung kho không cần mã hóa lại. |
| Đổi bộ mã dự phòng | Phiên, mật khẩu đăng nhập và TOTP mới | Hủy bộ cũ và hiển thị 10 mã mới một lần. |
| Đổi mật khẩu chính và xoay khóa | Kho đang mở, mật khẩu chính hiện tại và mới, mật khẩu đăng nhập, TOTP mới | Trình duyệt tạo khóa kho mới, mã hóa lại toàn bộ mục kể cả thùng rác. Máy chủ kiểm tra phiên bản, ghi đồng thời và thu hồi các phiên. |
| Quên mật khẩu chính khi kho đã khóa | Không còn khóa kho đang dùng | Thiết kế hiện tại không có cơ chế giải mã kho cũ. Mã dự phòng hỗ trợ xác thực tài khoản. |

**Vì sao lưu seed TOTP dạng mã hóa, còn mã dự phòng dạng băm?** Máy chủ phải lấy lại seed để tính TOTP theo thời gian. Với mã dự phòng, máy chủ chỉ cần băm mã người dùng vừa nhập rồi so khớp và xóa bản ghi đã dùng. Mỗi mã được sinh từ 15 byte ngẫu nhiên, tương đương 120 bit. Vì mã này có độ ngẫu nhiên cao, dự án dùng SHA-256 kèm ngữ cảnh người dùng. Mật khẩu do con người chọn cần cơ chế tốn công hơn như Argon2id.

**Sao lưu CSDL khác khôi phục tài khoản ở đâu?** [Công cụ sao lưu](../server/snapshot.js) phục vụ sự cố máy chủ. Nó mã hóa bản sao bằng khóa riêng, loại phiên, challenge, hạn mức và mã dự phòng. Sau phục hồi cần khóa bọc seed TOTP tương ứng, liên kết xác thực còn dùng được và mật khẩu chính phù hợp với thời điểm sao lưu. Người dùng cần tạo lại mã dự phòng. Bản sao lưu không thể thay thế mật khẩu chính.

<a id="cia"></a>

## 7. Liên hệ giáo trình HaUI và các nguy cơ thường gặp

### 7.1 Tam giác CIA

| Mục tiêu | Câu hỏi khi thiết kế | Cơ chế minh họa |
|---|---|---|
| Confidentiality · Bí mật | Ai có thể đọc thông tin? | Mã hóa kho tại client, HTTPS, kiểm tra chủ sở hữu, tự khóa. |
| Integrity · Toàn vẹn | Có phát hiện được sửa sai hoặc tráo dữ liệu không? | Tag AES-GCM, AAD, kiểm tra phiên bản và giao dịch SQLite. |
| Availability · Sẵn sàng | Người hợp lệ có thể tiếp tục sử dụng khi gặp sự cố không? | Mã dự phòng, giới hạn tải, thùng rác, sao lưu và diễn tập phục hồi. |

**Một đánh đổi nên trình bày khi vấn đáp.** Giới hạn số lần thử làm giảm khả năng đoán OTP, nhưng người dùng hợp lệ có thể phải đợi khi hết lượt. Tương tự, việc chỉ cho người dùng giữ bí mật mở kho tăng tính bí mật và làm việc phục hồi khó hơn nếu quên mật khẩu chính.

### 7.2 Tấn công và phòng thủ theo chiều sâu

| Nguy cơ | Điều có thể xảy ra | Cách KeyVault giảm rủi ro |
|---|---|---|
| Brute-force | Thử nhiều mật khẩu hoặc OTP | Argon2id làm tăng chi phí mỗi lần đoán mật khẩu. API giới hạn yêu cầu theo IP, tài khoản và challenge. |
| Phishing | Người dùng nhập thông tin trên trang giả | Mã TOTP giảm rủi ro khi chỉ lộ mật khẩu. Vẫn cần kiểm tra đúng tên miền vì mã có thể bị chuyển tiếp tức thời. |
| Replay | Dùng lại dữ liệu đã được chấp nhận | Ghi bước TOTP đã dùng, tiêu thụ challenge, phát hiện refresh cũ. |
| MITM | Kẻ trung gian đọc hoặc sửa lưu lượng | TLS 1.3 với chứng thư được kiểm tra. Chứng thư tự ký cục bộ cần được xác minh khi dùng thử. |
| Session hijacking | Người khác dùng token phiên bị lấy cắp | Cookie bảo vệ, access ngắn hạn, xoay refresh, thu hồi phiên, yêu cầu xác minh lại khi đổi khóa. |
| XSS | Nội dung do người dùng nhập bị thực thi như mã trong trang | React hiển thị trường văn bản dưới dạng chữ, CSP hạn chế nguồn script, không tải mã từ CDN. |
| CSRF | Trang khác khiến trình duyệt gửi yêu cầu ghi kèm cookie | SameSite=Strict, kiểm tra Origin và đối chiếu header CSRF với cookie. |
| SQL injection | Dữ liệu đầu vào làm thay đổi ý nghĩa câu truy vấn | Gắn giá trị vào tham số SQL và kiểm tra cấu trúc đầu vào bằng Zod. |
| Truy cập sai chủ (IDOR) | Người có tài khoản yêu cầu mục thuộc người khác | Tra cứu theo cả ID mục và ID người dùng lấy từ phiên. |

**Phân biệt XSS và CSRF.** XSS liên quan tới việc mã lạ chạy trong chính trang. CSRF lợi dụng trình duyệt đang có phiên để phát sinh hành động từ nơi khác. HttpOnly chặn việc đọc cookie trực tiếp, nhưng mã độc đang chạy trong trang vẫn có thể gọi API hoặc đọc dữ liệu kho đã mở.

**Phòng thủ theo chiều sâu** nghĩa là nhiều lớp cùng bảo vệ tài sản. Ví dụ, nếu chỉ lộ mật khẩu đăng nhập thì vẫn còn TOTP. Nếu lộ bản sao CSDL thì nội dung kho vẫn được mã hóa. Nếu thiết bị đã bị kiểm soát lúc kho mở, các lớp trên không bảo đảm chống được phần mềm ghi phím hoặc đọc màn hình.

**Gợi nhớ STRIDE.** Sáu nhóm nguy cơ lần lượt là giả mạo, sửa đổi, chối bỏ, lộ thông tin, từ chối dịch vụ và leo quyền. CIA mô tả mục tiêu cần bảo vệ. STRIDE giúp đặt câu hỏi về các mối đe dọa. Xem thêm [bảng STRIDE và sơ đồ kiến trúc](THIET-KE.md).

<a id="csdl"></a>

## 8. Cơ sở dữ liệu, phiên bản và lỗi API

### 8.1 Chín bảng theo nhiệm vụ

| Nhóm | Bảng trong [schema.sql](../server/schema.sql) | Cần nhớ |
|---|---|---|
| Danh tính và kho | `users`, `vault_items` | Email, verifier, hai salt, gói khóa đã bọc, đời khóa. Mỗi mục có chủ, ID, phiên bản và bản mã. |
| Xác minh | `two_factor_auth`, `challenges`, `recovery_codes` | Seed đã bọc, bước đã dùng, yêu cầu ngắn hạn và dấu băm mã dự phòng. |
| Quản lý phiên | `sessions`, `spent_refresh` | Phiên theo trình duyệt, hạn dùng và dấu băm token đã xoay. |
| Theo dõi và giới hạn | `audit_logs`, `limits` | Ai thực hiện loại sự kiện nào vào lúc nào, số lượt trong mỗi cửa sổ thời gian. |

Khóa chính ghép `(user_id, id)` xác định một mục trong kho của một người. Khóa ngoại ràng buộc quan hệ giữa các bảng. Chỉ mục `(user_id, id DESC)` giúp truy vấn nhật ký gần nhất theo người dùng. Quyền truy cập vẫn do API kiểm tra.

### 8.2 Hai thiết bị cùng sửa một mục

- **revision** là phiên bản của từng mục. Máy A và B cùng đọc phiên bản 3. A lưu trước, phiên bản trong DB thành 4. B cũng muốn ghi từ 3 lên 4 nhưng điều kiện phiên bản cũ không còn khớp. Server trả `409 STALE_VAULT`. B cần tải lại dữ liệu trước khi sửa tiếp.
- **generation** là đời khóa của cả kho. Sau khi xoay khóa từ đời 1 lên 2, server từ chối ghi bản mã thuộc đời 1.
- **Giao dịch nguyên tử** bảo đảm toàn bộ thay đổi cùng thành công hoặc cùng bị hủy. Nếu xoay khóa mà thiếu một mục, server rollback để tránh kho có một phần dùng khóa cũ và phần còn lại dùng khóa mới.

**Cách đọc mã lỗi.** `400` báo dữ liệu đầu vào không hợp lệ. `401` báo xác thực hoặc phiên không hợp lệ. `403` có thể do Origin hoặc CSRF. `404` có thể do mục không tồn tại trong phạm vi được phép. `409` thường liên quan xung đột phiên bản. `429` báo vượt hạn mức.

<a id="thong-so"></a>

## 9. Bảng số liệu ôn nhanh

Các giá trị dưới đây thuộc cấu hình KeyVault hiện tại. Khi trình bày, hãy giải thích thêm mục đích của từng giá trị.

| Nội dung | Giá trị |
|---|---|
| Argon2id | Salt 16 byte, bộ nhớ 64 MiB, 3 lượt, mức song song 1, kết quả 32 byte |
| PBKDF2-HMAC-SHA256 | Salt riêng 16 byte, 600.000 vòng, khóa chính 256 bit |
| AES-256-GCM | Khóa 32 byte, IV 12 byte, tag 16 byte |
| TOTP | Seed 20 byte, 6 chữ số, bước 30 giây, xét ±1 bước |
| Mã dự phòng | 10 mã, mỗi mã 120 bit ngẫu nhiên, dùng một lần |
| Đăng nhập | 10 lượt/email và 40 lượt/IP trong 10 phút |
| Challenge / access / trần phiên | 5 phút / 5 phút / 12 giờ |
| Hiện mật khẩu / thử xóa clipboard / tự khóa | 15 giây / 30 giây / 5 phút không tương tác |
| Giới hạn kho | 200 mục gồm thùng rác, tối đa 12 KiB bản rõ JSON mỗi mục |

<a id="van-dap"></a>

## 10. Thực hành và tự vấn đáp

### Bài trình bày khoảng một phút

> Nhóm em xây dựng KeyVault để quản lý mật khẩu và xác thực hai lớp. Khi đăng nhập, máy chủ kiểm tra mật khẩu bằng Argon2id rồi yêu cầu mã TOTP. Sau khi xác minh đủ hai yếu tố, người dùng có phiên để tải kho đã mã hóa. Trình duyệt dùng mật khẩu chính và PBKDF2 để mở khóa kho, rồi dùng AES-256-GCM để giải mã từng mục. Nếu bản mã bị sửa hoặc bị tráo sang mục khác, việc kiểm tra tag sẽ thất bại. Hệ thống còn kiểm tra chủ sở hữu và phiên bản trước khi ghi. Khi mất điện thoại, người dùng có thể dùng mã dự phòng để liên kết lại ứng dụng xác thực. Giới hạn quan trọng là nếu quên mật khẩu chính sau khi khóa kho, máy chủ không thể mở lại dữ liệu thay người dùng.

### Tự kiểm tra trước khi xem đáp án

1. Tại sao đăng nhập thành công mà vẫn phải mở kho?
2. Vì sao hai người có cùng mật khẩu đăng nhập thường có kết quả băm khác nhau?
3. Có thể dùng Base64URL để giữ bí mật cho mật khẩu không?
4. Nếu đổi tên một dịch vụ nhưng giữ nguyên mật khẩu đã lưu, có cần mã hóa lại mục không?
5. Tại sao OTP còn hiển thị trên điện thoại mà hệ thống đã từ chối?
6. Khi refresh token cũ xuất hiện lại, điều gì xảy ra với token mới?
7. Tại sao hai máy cùng chỉnh sửa một mục có thể nhận lỗi 409?
8. Tìm kiếm trong kho có gửi tên dịch vụ cho máy chủ không?
9. Mất điện thoại khác quên mật khẩu chính như thế nào?
10. Điểm sức khỏe 100 có chứng minh mọi mật khẩu đều an toàn không?

<details>
<summary><strong>Mở đáp án sau khi tự trả lời</strong></summary>

1. Phiên cấp quyền tải bản mã. Mật khẩu chính giúp trình duyệt lấy khóa giải mã.
2. Máy chủ sinh salt độc lập cho từng lần tạo mật khẩu.
3. Không. Base64URL có thể đảo ngược mà không cần khóa.
4. Có. Tên dịch vụ nằm trong nội dung đã mã hóa. Khi sửa phải tăng revision và dùng IV mới.
5. Mã có thể đã được dùng ở bước thời gian đó. Đồng hồ lệch, challenge hết hạn hoặc vượt hạn mức cũng có thể khiến xác minh thất bại.
6. Máy chủ thu hồi phiên liên quan, làm mất hiệu lực cả cặp token mới của phiên đó.
7. Một máy đã ghi phiên bản mới hơn. Điều kiện kiểm tra revision của máy còn lại không khớp.
8. Không. Giao diện lọc trên dữ liệu đã giải mã trong bộ nhớ.
9. Mã dự phòng cùng mật khẩu đăng nhập cho phép liên kết lại điện thoại. Khi thiếu mật khẩu chính và khóa kho, không thể giải mã dữ liệu cũ.
10. Không. Điểm dựa trên độ dài và độ đa dạng ký tự, chưa kiểm tra việc dùng lại hoặc bị lộ.

</details>

### Ba bài thực hành có kết quả quan sát được

| Việc cần làm | Kết quả mong đợi | Kiến thức cần giải thích |
|---|---|---|
| Trong kho mẫu, đánh dấu yêu thích rồi đưa mục vào thùng rác và khôi phục | Danh sách và số lượng mục thay đổi. Khôi phục lấy lại được mục. | Lọc cục bộ và xóa mềm. Kho mẫu không kiểm tra được lưu trữ server. |
| Trong tài khoản thử, thêm một mục giả, khóa kho, mở lại rồi đăng xuất | Khi phiên còn hiệu lực, mở khóa chỉ cần mật khẩu chính. Sau đăng xuất cần xác thực lại. | Vòng đời khóa và vòng đời phiên. |
| Chạy `pnpm test` từ thư mục dự án, chọn một ca kiểm thử và giải thích kết quả | Các ca kiểm tra thay tag, dùng lại OTP, truy cập sai chủ và xoay khóa thiếu mục đều yêu cầu hệ thống từ chối thao tác sai. | Một kiểm thử âm thành công khi hệ thống từ chối đúng tình huống. |

### Đọc mã khi giảng viên hỏi sâu

- [Biểu mẫu đăng ký và đăng nhập](../web/Auth.jsx#L56) → [xử lý xác thực](../server/api.js#L235) → [mở kho](../web/main.jsx#L35).
- [Đổi mật khẩu và xoay khóa trên client](../web/Security.jsx#L57) → [kiểm tra toàn bộ mục và giao dịch trên server](../server/api.js#L466).
- [Cookie, Origin và CSRF](../server/http.js#L117) → [schema kiểm tra dữ liệu](../server/validation.js) → [kiểm tra quyền và phiên bản](../server/api.js#L399).
- [Kiểm thử mật mã](../tests/crypto.test.js) · [Kiểm thử tích hợp HTTPS](../tests/api.test.js) · [Kiểm thử giao diện Chrome](../tests/browser.js).
- Bài giảng An ninh mạng HaUI của TS. Lê Thị Anh, trang PDF 6–8 về CIA, 14–16 về phát lại, 21–24 về xác thực và truy cập, 39 và 58–64 về mật mã, 118 về hàm băm, 133–137 về TLS, 259 về đoán mật khẩu. Xem [đối chiếu học liệu và thiết kế chi tiết](THIET-KE.md) hoặc [hướng dẫn chạy dự án](../README.md).
