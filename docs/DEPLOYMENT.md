# Deploy và tích hợp

Thứ tự: CA và chứng chỉ (`lidan/pki`) → chain (`lidan`) → `bdatlogistics` → `gonna` (kèm giám sát) → `fteslogistics`. Lần đầu back-end làm sau `gonna` vì cần khoá công khai token.

## 1. Chuẩn bị GitHub
    git init -b main && git add -A && git commit -m "lidan v0.1.0"
    git update-index --chmod=+x network/generate.sh integration/host/bindings.sh scripts/ci/*.sh && git commit --amend --no-edit
    gh repo create OWNER/lidan --private --source=. --push

* Chạy `npm install` một lần trên máy có mạng rồi commit `package-lock.json`.
* Branch protection cho `main`: yêu cầu `offline`, `contracts`, `host-bindings`, `e2e`.

| Workflow | Khi nào | Làm gì |
|---|---|---|
| `ci.yml` | PR, push `main` | test offline, compile, test contract, sinh binding Go, dựng mạng 4 node |
| `release.yml` | tag `vX.Y.Z` | chạy lại CI, đính `abi-vX.Y.Z.tgz`, checksum, bundle vào Release |
| `deploy.yml` | bấm tay, chọn tag | cập nhật mạng trên VM, kiểm tra; deploy contract nếu được chọn |

## 2. Chuẩn bị Blockchain VM
1. Cài Docker + Compose v2, `make`, `curl`, `git`. Đăng ký self-hosted runner với nhãn `lidan-blockchain`. **Chỉ dùng cho repo private**; runner có quyền Docker tương đương root.
2. Tạo thư mục trạng thái thuộc user của runner, ví dụ `/var/lib/lidan`. Thư mục này giữ khoá validator và địa chỉ contract, **nằm ngoài workspace** để checkout không xoá mất. Cần sao lưu.
3. Cấp chứng chỉ theo [PKI.md](PKI.md). `CERT_DIR` là thư mục chứa `ca.crt`, `tls.crt`, `tls.key` của `blockchain.lab.local`.
4. Trên mỗi Host, phân giải `blockchain.lab.local` về IP LAN của VM. Firewall chỉ cho Host vào cổng 8545.

## 3. Khoá
| Khoá | Tạo ở đâu | lidan nhận gì |
|---|---|---|
| Admin (secp256k1) | máy quản trị / Vault | `DEPLOYER_KEY` (secret) |
| Giao dịch của Host 1, 2 (secp256k1) | trên Host / Vault | chỉ địa chỉ |
| Đăng nhập người dùng (P-256) | phía người dùng | chỉ khoá công khai |

Khoá công khai đặt trong một file JSON trên VM: `{"u-mgr": {"x": "0x<32 byte>", "y": "0x<32 byte>"}, ...}`, đủ mọi id trong `config/identities.json`. Từ raw hex `04‖x‖y`: `x` là 64 ký tự sau `04`, `y` là 64 ký tự cuối. `npm run keys` chỉ dành cho lab.

## 4. Deploy lần đầu
GitHub → Settings → Environments → `lab` (cho phép tag `v*`; bật người duyệt nếu gói GitHub hỗ trợ):

| Loại | Tên | Ví dụ |
|---|---|---|
| secret | `DEPLOYER_KEY` | `0x…` |
| variable | `LIDAN_STATE_DIR` | `/var/lib/lidan` |
| variable | `CHAIN_LAN_IP` | `10.0.0.20` |
| variable | `CERT_DIR` | `/etc/lidan/certs` |
| variable | `HOST1_ADDRESS`, `HOST2_ADDRESS` | địa chỉ ví Host |
| variable | `IDENTITY_PUBKEYS_FILE` | `/etc/lidan/public-keys.json` |

    git tag v0.1.0 && git push origin v0.1.0        # đợi workflow release xong
    gh workflow run deploy.yml --ref v0.1.0 -f contracts=true

Những lần sau để `contracts=false`. `contracts=true` bị từ chối nếu contract cũ còn trên chain.

Deploy tay (không qua GitHub): export các biến trên, rồi `make up`, chạy compose với `docker-compose.rpc-proxy.yml`, `npm run deploy`, `npx hardhat run scripts/verify-deployment.ts --network lab`.

## 5. Tích hợp Host (`gonna`)
### 5.1 Binding
Chép `integration/host/bindings.sh` vào `scripts/`, `deps.env` vào gốc repo (sửa `OWNER`). Cần `gh`, `abigen` 1.14.12 (cùng bản `go-ethereum` trong `go.mod`).

    make bindings        # target: bash scripts/bindings.sh

Trong CI của Host, đặt `GH_TOKEN` là token chỉ đọc `contents` của repo lidan.

### 5.2 Cấu hình
    gh release download v0.1.0 --repo OWNER/lidan --pattern deployments-lab.json
    node scripts/host-env.mjs deployments-lab.json host-1 > host-1.env   # chạy trong repo lidan

Thêm vào file đó (tên biến là đề xuất): `CHAIN_TLS_CA`, `CHAIN_TLS_CERT`, `CHAIN_TLS_KEY`, và khoá giao dịch lấy từ Vault. Tải `policy-bundle-v7.json` từ cùng Release.

### 5.3 Kết nối (mẫu, chưa biên dịch)
```go
cert, err := tls.LoadX509KeyPair(os.Getenv("CHAIN_TLS_CERT"), os.Getenv("CHAIN_TLS_KEY"))
// kiểm tra err; nạp CHAIN_TLS_CA vào pool
hc := &http.Client{Timeout: 5 * time.Second, Transport: &http.Transport{
    TLSClientConfig: &tls.Config{Certificates: []tls.Certificate{cert}, RootCAs: pool, MinVersion: tls.VersionTLS12}}}
rc, err := rpc.DialOptions(ctx, os.Getenv("CHAIN_RPC"), rpc.WithHTTPClient(hc))
client := ethclient.NewClient(rc)
policy, err := chainclient.NewPolicyContract(common.HexToAddress(os.Getenv("POLICY_CONTRACT_ADDR")), client)
state, err := policy.GetState(&bind.CallOpts{Context: ctx})

opts, err := bind.NewKeyedTransactorWithChainID(hostKey, big.NewInt(424242))
opts.GasPrice = big.NewInt(0) // mạng không tính phí
```
Sau mỗi giao dịch dùng `bind.WaitMined` và kiểm tra `receipt.Status`.

### 5.4 Thứ tự làm và cách nghiệm thu
| Bước | Đạt khi |
|---|---|
| Đọc `getState`, so SHA-256 bundle | khớp; sai thì Host không khởi động |
| Fail-closed theo tuổi block | dừng 2 validator → 503 `FAIL_CLOSED` |
| Đăng nhập: `getIdentity`, `isRevoked` | thu hồi → `IDENTITY_REVOKED` |
| Đổi rule | version tăng, Host kia thấy trong ≤ 30 giây |
| Evidence: `anchor` | khởi động lại Host vẫn nối đúng `headOf` |
| Contract | 47 ca conformance, `examples.json` |

Quy tắc dữ liệu: xem `SPECIFICATION.md`.

## 6. Các phần khác
| Repo | Cần từ/cho lidan |
|---|---|
| mọi máy | cert từ `lidan/pki` |
| `gonna` | ABI, địa chỉ; giám sát nằm trong `gonna/ops`, metrics Besu **chưa bật** |
| `bdatlogistics`, `fteslogistics` | không kết nối chain |

## 7. Nâng cấp và lỗi thường gặp
* Đổi ABI: tăng MAJOR, deploy bộ contract mới, Host cập nhật `deps.env` và địa chỉ. Contract không có proxy, nên **evidence, thu hồi và danh tính ở bộ cũ không tự chuyển sang**. Giữ địa chỉ cũ để kiểm toán, và thu hồi lại các danh tính đã bị thu hồi.
* Rollback mạng: chạy `deploy.yml` từ tag trước. Giao dịch đã ghi trên chain không hoàn tác được.

| Triệu chứng | Kiểm tra |
|---|---|
| Proxy trả 403 | CN của cert Host |
| Lỗi TLS | CA, SAN, phân giải tên |
| `ChainBroken` | Host phải lấy `headOf` trước khi gắn `prev_hash` |
| `VersionConflict` | đọc lại `getState` |
| `UnknownHost` | ví Host chưa `bindHost` |
