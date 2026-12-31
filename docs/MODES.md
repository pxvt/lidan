# Hai chế độ Docker Compose

| | Online | Blockchain test |
|---|---|---|
| File | `compose.online.yaml` | `compose.chaintest.yaml` |
| Chạy | frontend, gonna, backend, redis, postgres | 4 validator, proxy mTLS, container test |
| Blockchain | không chạy (`CHAIN_MODE=dev`) | chạy thật (Besu QBFT) |
| Cert | `pki/scripts/dev-certs.sh` (openssl) | như bên |
| Lệnh | `make online` / `make online-down` | `make chain-test` / `make chain-down` |

Cả hai dành cho máy local. Deploy nhiều máy vẫn theo `DEPLOYMENT.md` và `PKI.md` (step-ca).

## Online
    cp deploy/online/env.example deploy/online/.env    # điền image, mật khẩu (chỉ chữ và số), đường dẫn registry.json
    cp <gonna>/deploy/host.env.example deploy/online/gonna.env
    make online

Thêm vào `/etc/hosts`: `127.0.0.1 app1.lab.local host1.lab.local`, cho trình duyệt tin `runtime/certs/frontend/ca.crt`, mở `https://app1.lab.local`. Image front-end phải build với `VITE_HOST_URL=https://host1.lab.local:8443`.

**Giới hạn:**
* `gonna` chưa gọi back-end thật (chưa có client gRPC), nên chặng Server → Backend mới dựng container, **chưa có dữ liệu đi qua**. Khi có, đặt `BACKEND_MODE` tương ứng.
* Trong `gonna.env`, địa chỉ Redis phải là `redis:6379` (tên service), không phải `host1.lab.local:6379` như khi deploy nhiều máy.
* Đường dẫn mount trong container đánh dấu `(assumed)` là giả định. Đối chiếu `gonna/deploy/compose.prod.yml` và Dockerfile front-end, rồi ghi đè bằng `GONNA_CERT_PATH`, `GONNA_REGISTRY_PATH`, `FRONTEND_CERT_PATH`.

## Blockchain test
    make chain-test

1. Sinh cert, genesis, khoá validator; bật mạng.
2. Trong container `tests`: deploy contract, chạy `verify-deployment`.
3. Đóng vai Server, gọi qua proxy mTLS: chặn cert lạ, đọc danh tính, thu hồi, đổi rule, neo evidence và kiểm Merkle proof.
4. Đạt thì xoá container và volume. Lỗi thì giữ lại để xem `docker compose -f compose.chaintest.yaml logs`.

**Server ở chế độ này là bộ mô phỏng trong test**, không phải `gonna`: `gonna` chưa có adapter Besu. Khi có, thêm service `gonna` vào `compose.chaintest.yaml` (mạng `chain`, `CHAIN_RPC=https://rpc-proxy:8545`, cert `runtime/certs/gonna`) và chuyển test sang gọi API của nó.

Kiểm tra mất quorum (khi mạng còn chạy): `COMPOSE=compose.chaintest.yaml bash scripts/ci/test-quorum.sh`.

Lần build đầu cần internet (image, npm, `solc`). Subnet dùng: `172.29.0.0/24`.
