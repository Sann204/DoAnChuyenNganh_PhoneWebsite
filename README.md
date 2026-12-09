# PhoneStore

Cửa hàng điện thoại và phụ kiện dùng Next.js, FastAPI và PostgreSQL. Khách có thể lọc theo hãng, danh mục và giá, so sánh thông số, lưu yêu thích, chọn đúng SKU, đánh giá sao và bình luận sản phẩm, áp mã giảm giá, thanh toán COD hoặc VietQR và theo dõi đơn hàng. Ma trận tương thích chọn phụ kiện còn hàng cho từng thiết bị. Bộ gợi ý cá nhân hóa dùng Time-Decay, TF-IDF và TruncatedSVD.

## Chạy trên máy

```sh
docker compose up --build -d
```

- Cửa hàng ở [http://localhost:3000](http://localhost:3000).
- Giỏ hàng ở [http://localhost:3000/gio-hang](http://localhost:3000/gio-hang).
- Quản trị ở [http://localhost:3000/admin](http://localhost:3000/admin).
- Tổng quan kinh doanh ở [http://localhost:3000/admin/kinh-doanh](http://localhost:3000/admin/kinh-doanh).
- Tài liệu API ở [http://localhost:8000/docs](http://localhost:8000/docs).

Compose mặc định phục vụ trên loopback. Khi PostgreSQL khởi tạo volume mới, các file trong `database/` tạo schema và nạp danh mục mẫu. Giỏ hàng và danh sách yêu thích được lưu trong trình duyệt. Tài khoản, đơn hàng, tồn kho và ma trận tương thích được lưu trong PostgreSQL.

### Tài khoản mẫu tại máy

Khi `ENABLE_DEMO_ACCOUNTS=true`, cơ sở dữ liệu mẫu có tài khoản quản trị `admin@phonestore.vn` và tài khoản khách `khachhang_iphone@gmail.com`. Mật khẩu mẫu là `123456`. Tài khoản quản trị mẫu của bản cài đặt này nằm trong `matkhau.txt` ở thư mục dự án. Khách cũng có thể tự đăng ký bằng mật khẩu từ 8 ký tự. JWT có hạn 8 giờ, và khi `JWT_SECRET` trống, backend tạo khóa tạm lúc khởi động.

Nút **Dùng tài khoản khách mẫu** trong hộp đăng nhập chỉ xuất hiện khi tài khoản mẫu được bật và còn hoạt động. Với tài khoản riêng, dùng đúng địa chỉ email đã đăng ký, gồm cả dấu chấm trong tên miền. Họ tên, điện thoại và địa chỉ nhận hàng mặc định được đọc lại từ PostgreSQL khi đăng nhập.

Trong giỏ hàng, chọn tỉnh/thành phố, nhập xã/phường và địa chỉ chi tiết. Email liên hệ là tùy chọn. Nút **Dùng vị trí hiện tại** xin quyền truy cập vị trí của trình duyệt để gắn tọa độ vào đơn. Thông tin giao hàng được lưu cùng đơn trong PostgreSQL và hiển thị cho khách đặt đơn cùng quản trị viên. [Danh mục tỉnh, thành phố](https://vanban.chinhphu.vn/?classid=1&docid=214409&pageid=27160)

Đơn COD đi qua **Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn tất**. Khi đơn đang chờ xác nhận, khách có thể gửi yêu cầu hủy. Quản trị viên chọn **Chờ duyệt hủy** để duyệt hoặc từ chối. Trong lúc chờ duyệt, đơn vẫn giữ hàng. Quản trị có thể hủy đơn đang xử lý. Hủy thành công hoàn lại tồn kho. Khi đơn hoàn tất, hệ thống ghi nhận sự kiện mua và đồng bộ thiết bị của khách nếu đơn có điện thoại.

### Giảm giá và thanh toán VietQR

Trong giỏ hàng, bấm **Mã giảm giá** để xem mã của tài khoản. Mỗi mã dùng cho một đơn, mất khỏi ví ngay khi tạo đơn thành công và được lưu với mã đơn trong lịch sử quản trị. Đơn bị hủy vẫn giữ lịch sử sử dụng mã. Mã chung `PHONE5` đã ngừng nhận.

Thưởng thành viên tính trên tổng tiền sau giảm giá của các đơn đã hoàn tất. Mỗi tài khoản nhận một mã ở mỗi mốc, có hiệu lực 90 ngày.

| Chi tiêu | Giảm | Mức giảm tối đa | Đơn tối thiểu |
| --- | --- | --- | --- |
| 5.000.000 ₫ | 3% | 150.000 ₫ | 1.000.000 ₫ |
| 15.000.000 ₫ | 5% | 300.000 ₫ | 2.000.000 ₫ |
| 30.000.000 ₫ | 8% | 600.000 ₫ | 3.000.000 ₫ |

Trong **Quản trị → Mã giảm giá**, chọn một khách hàng để cấp mã và xem lịch sử. Chọn **Tất cả khách hàng** để cấp một mã riêng cho mỗi khách đang hoạt động. Mức giảm và thời hạn do quản trị nhập.

Để nhận tiền qua VietQR, điền ba giá trị sau vào `.env` của máy chủ rồi chạy `docker compose up -d backend`:

- `VIETQR_BANK_BIN` là mã BIN sáu chữ số của ngân hàng nhận.
- `VIETQR_ACCOUNT_NUMBER` là số tài khoản nhận tiền của cửa hàng.
- `VIETQR_ACCOUNT_NAME` là tên người nhận hiển thị cho khách kiểm tra.

Mã QR được tạo tại máy chủ từ số tiền của đơn sau giảm giá và mã đơn. Trong **Đơn hàng → Đối soát VietQR**, đối chiếu tiền vào, số tiền và nội dung chuyển khoản với sao kê, rồi nhập mã giao dịch ngân hàng để xác nhận. Bộ lọc **Đã thanh toán qua VietQR** hiển thị các đơn đã ghi nhận tiền. Hộp QR và lịch sử mua hàng tự cập nhật trạng thái thanh toán. Sau khi nhận tiền, quản trị viên có thể xác nhận đơn để chuẩn bị giao hàng. [Dịch vụ VietQR của NAPAS](https://napas.com.vn/dich-vu-chuyen-tien-nhanh-napas-247)

Để đối soát tự động, cần có tài khoản BIDV nhận được thông báo ghi có từ SePay và URL HTTPS mà SePay truy cập được. Tạo webhook tiền vào, dùng JSON và xác thực **API Key**, trỏ đến `/api/v1/payments/sepay/webhook`, rồi cấu hình cùng khóa tại `SEPAY_WEBHOOK_API_KEY` trong `.env` và khởi động lại backend. Chỉ ghi nhận giao dịch đúng tài khoản nhận lúc đặt đơn, mã đơn và số tiền. Khi kết nối BIDV cá nhân qua API, SePay chỉ nhận webhook cho giao dịch qua tài khoản ảo (VA). Nếu dùng cách đó, cấu hình số VA nhận tiền tại `VIETQR_ACCOUNT_NUMBER`. Trong thời gian chưa kết nối được nguồn báo có, xác nhận từ sao kê trong trang quản trị. [Tài liệu webhook SePay](https://docs.sepay.vn/tich-hop-webhooks.html) · [Kết nối BIDV cá nhân](https://docs.sepay.vn/ket-noi-bidv.html)

### Nội dung sản phẩm

Vào **Quản trị → Quản lý Sản phẩm & Kho → Sửa** và chọn SKU cần chỉnh. Trong **Thư viện ảnh phiên bản**, thêm URL HTTPS và chú thích cho tối đa 6 ảnh. Dùng các nút mũi tên để đổi thứ tự. Ảnh đầu tiên là ảnh bìa. Lưu thay đổi trước khi chỉnh phiên bản khác.

Mỗi mô tả hỗ trợ phụ đề bằng dòng bắt đầu với `## `. Các mẫu có bảng cấu hình theo nhóm và liên kết nguồn thông số. Ảnh sử dụng liên kết trực tiếp của các hãng và nhà bán lẻ. Số ảnh phụ thuộc vào tư liệu của từng phiên bản.

Banner và bộ ảnh chi tiết tự chuyển khi khung đang hiển thị. Mỗi khung có nút dừng và phát, các ảnh phóng to được giữ để xem.

Mỗi sản phẩm có mục **Đánh giá & Bình luận** đặt cạnh bảng thông số kỹ thuật: khách hàng đã mua và hoàn tất đơn hàng cho sản phẩm mới có thể gửi đánh giá 1–5 sao kèm nhận xét (hỗ trợ lọc theo số sao, sắp xếp, chỉnh sửa/xóa đánh giá của mình và cập nhật điểm trung bình tự động), trong khi mục **Bình luận & Hỏi đáp** cho phép khách đã đăng nhập đặt câu hỏi và trao đổi tự do. Trong **Quản trị → Đánh giá & Bình luận**, quản trị viên có thể lọc các đánh giá/câu hỏi chưa phản hồi, trả lời chính thức với tư cách cửa hàng hoặc xóa nội dung vi phạm.

Migration danh mục tháng 12/2026 thêm 58 điện thoại và 42 phụ kiện, bao gồm các mẫu mới xuất hiện trên banner. Giá nhập ban đầu là giá tham khảo, tồn kho khởi tạo bằng 0. Vào **Quản lý Sản phẩm & Kho → Sửa** để xác nhận giá và nhập số lượng thực tế trước khi mở bán. Sản phẩm, giá, tồn và ảnh đã có được giữ nguyên khi cập nhật.

### Kinh doanh và tồn kho

Trong nhóm điều hướng quản trị, mở **Tổng quan kinh doanh** và chọn khoảng ngày để xem số đơn đặt, số đơn hoàn tất, số sản phẩm đã bán và doanh thu sau giảm giá. Doanh thu được tính theo ngày hoàn tất ở múi giờ Việt Nam. Với đơn cũ thiếu ngày hoàn tất, báo cáo dùng thời điểm ghi nhận tiền COD nếu có, sau đó dùng ngày tạo đơn.

Bấm **Xem báo cáo** để áp dụng khoảng ngày, rồi bấm **Xuất Excel** để tải tệp `.xlsx`. Tệp có bảng tổng quan và chi tiết theo ngày, gồm đơn đặt, đơn hoàn tất, số sản phẩm, giảm giá, doanh thu, chi phí đã ghi và chênh lệch thu – chi.

Dùng **Ghi khoản chi vận hành** để nhập ngày, nội dung, nhóm chi và số tiền như giá vốn, vận chuyển, nhân sự, mặt bằng, marketing và phí nền tảng. Chênh lệch thu–chi sử dụng các khoản chi đã nhập.

PostgreSQL khóa các SKU trong giao dịch đặt hàng, kiểm tra lại số lượng, rồi lưu đơn và trừ tồn cùng lúc. Với SKU cuối cùng, một yêu cầu thành công và yêu cầu còn lại nhận thông báo hết hàng. Hủy đơn đủ điều kiện hoàn tồn một lần. Mở **Sản phẩm & Kho → Lịch sử kho và phiên đặt hàng** để xem số lượng trước/sau và kết quả các yêu cầu đã gửi kể từ khi cập nhật.

### Kiểm thử

Chạy với dữ liệu mẫu trong cơ sở dữ liệu kiểm thử riêng. Script tạo tài khoản, đơn hàng, SKU và khoản chi kiểm thử.

```sh
API_URL=http://127.0.0.1:8000 ./scripts/run_e2e_tests.sh
```

Các ca bao phủ phân quyền, hồ sơ, bộ lọc và phụ kiện, quản lý bộ ảnh, tính giá và đặt đơn, hai khách tranh SKU cuối cùng, nhật ký kho, hoàn tồn, và tổng hợp doanh thu cùng chi phí. Khi có cấu hình thử, script kiểm tra cả đối soát VietQR. Lệnh `python3 scripts/generate_tokens.py EMAIL` lấy token kiểm thử qua API đăng nhập và nhắc nhập mật khẩu.

### Tư vấn AI

Đặt `GEMINI_API_KEY` trong `.env` của máy chủ để dùng Google Gemini. Mô hình mặc định là `gemini-flash-latest` và có thể đổi qua `GEMINI_MODEL`. Có thể đặt `GEMINI_FALLBACK_MODEL` thành mô hình dự phòng, chẳng hạn `gemini-3.5-flash-lite`, khi mô hình chính trả HTTP 503 hoặc quá thời gian chờ. Sau khi đổi cấu hình, chạy `docker compose up -d backend`. Khóa API chỉ dùng ở backend. Gemini nhận câu hỏi, tối đa sáu lượt trò chuyện gần nhất và thông tin sản phẩm công khai được chọn từ danh mục. [Tài liệu Gemini API](https://aistudio.google.com/docs/api-key)

Khi chưa đặt `GEMINI_API_KEY`, chatbot có thể dùng `CHAT_API_KEY` hoặc `OPENAI_API_KEY`. Mặc định API dùng `https://api.openai.com/v1` và mô hình `gpt-4.1-mini`. Với máy chủ AI nội bộ tương thích Chat Completions, đặt `CHAT_API_BASE_URL` là URL gốc mà container backend truy cập được, thường kết thúc bằng `/v1`, và đặt `CHAT_MODEL` là tên mô hình trên máy chủ đó.

### Vận hành ngoài máy phát triển

Đặt `ENABLE_DEMO_ACCOUNTS=false` và `JWT_SECRET` đủ mạnh, cấp tài khoản quản trị riêng, cấu hình HTTPS và bảo vệ kết nối PostgreSQL. Nạp danh mục, giá, tồn kho và ảnh sản phẩm của cửa hàng. Tiến độ giao hàng được quản trị cập nhật theo trạng thái đơn.
