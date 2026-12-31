# PKI (`pki/`)

CA nội bộ step-ca, chạy trên máy blockchain. Trạng thái CA (`STEPPATH`), mật khẩu và khoá **không vào git**.

## Cài lần đầu
Cần `step` và `step-ca`. Trỏ `ca.lab.local` về máy blockchain. Chạy từ thư mục gốc của repo đã clone.

    sudo useradd --system --home /etc/step-ca step
    sudo install -d -o step -g step -m 700 /etc/step-ca /var/lib/lidan-pki
    openssl rand -base64 24 | sudo -u step tee /etc/step-ca/password.txt >/dev/null
    sudo chmod 600 /etc/step-ca/password.txt
    export CA_ENV="STEPPATH=/etc/step-ca PKI_PASSWORD_FILE=/etc/step-ca/password.txt"
    sudo -u step env $CA_ENV make -C pki init
    sudo cp pki/step/step-ca.service /etc/systemd/system/
    sudo systemctl daemon-reload && sudo systemctl enable --now step-ca
    sudo -u step env $CA_ENV make -C pki issue-all OUT=/var/lib/lidan-pki

User `step` phải đọc được thư mục repo. Cần SAN là IP: `make -C pki issue NAME=host1 SAN=192.168.56.11`.

## Phân phát
Mỗi máy nhận đúng thư mục của mình (`tls.crt`, `tls.key`, `ca.crt`) qua kênh an toàn.

| Cert | Đặt tại | Tên file ở đích | Lưu ý |
|---|---|---|---|
| host1, host2 | `gonna`: `/opt/gonna/certs/` | `host.crt`, `host.key`, `ca.crt` | `chown 65532 host.key` |
| host1 (dùng lại) | `/opt/gonna/redis-certs/` | `redis.crt`, `redis.key`, `ca.crt` | `chown 999 redis.key` |
| app1, app2 | `/opt/frontend/certs/` | `tls.crt`, `tls.key` | |
| backend | `/opt/backend/certs/` | `backend.crt`, `backend.key`, `ca.crt` | |
| blockchain | `CERT_DIR` của lidan | giữ `tls.crt`, `tls.key`, `ca.crt` | dùng cho proxy RPC |

Máy người dùng và máy test cần tin `ca.crt`.

## Gia hạn
Cert sống 30 ngày. Kiểm tra: `sudo -u step make -C pki check OUT=/var/lib/lidan-pki` (báo lỗi khi còn dưới 7 ngày).
Cấp lại bằng `issue`, chép lại, rồi **restart container** (`gonna` chỉ đọc cert lúc khởi động). Với proxy RPC: `docker compose ... restart rpc-proxy`.
Chưa có tự động gia hạn.

## Firewall
`pki/firewall/{host,backend,blockchain}.nft`. Sửa `ADMIN`, `HOSTS`, `LAB`, giữ console mở, rồi làm **sau cùng**:

    sudo nft -c -f pki/firewall/host.nft && sudo nft -f pki/firewall/host.nft

Container gọi ngược vào cổng publish của chính máy đó (ví dụ `gonna` trên host1 nối Redis bằng `host1.lab.local:6379`) sẽ bị chặn, vì địa chỉ nguồn là mạng Docker. Nối bằng tên service, hoặc thêm dải Docker vào rule đó.

Gỡ: `sudo nft delete table inet lidan_fw`. Kiểm từ một máy không được phép trước khi đưa vào service khởi động. Máy app chưa có file rule.

## Rủi ro cần biết
* Ai có mật khẩu provisioner thì cấp được cert `host1` và vào được RPC. CA nằm chung máy với chain (chấp nhận cho lab).
* Khoá riêng được sinh trên máy CA rồi chép đi.
* Chưa có thu hồi cert chủ động: proxy không kiểm CRL. Cert bị lộ vẫn dùng được tới khi hết hạn, trừ khi chặn bằng firewall hoặc đổi CA.
