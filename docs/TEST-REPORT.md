# Báo cáo kiểm thử (26/12/2026)

## Đã chạy
`node --test test/offline/*.test.mjs`
```
# tests 71
# pass 71
# fail 0
# skipped 0
```
Gồm 47 ca conformance, 6 vector chữ ký có kết quả đúng/sai xác định (vector chữ hoa là implementation-defined, bỏ qua), 7 kiểm thử evidence/Merkle (cỡ batch 1–65), 2 kiểm tra nhất quán, 3 kiểm thử tích hợp (`host.env`; `bindings.sh` với `abigen` giả), 4 kiểm thử PKI (`issue.sh` với `step` giả ký bằng openssl; `check.sh` thật; danh sách cổng firewall), 2 kiểm thử chế độ compose (cert dev thật bằng openssl; chế độ online không có service blockchain).

Ca conformance chạy trên bộ đánh giá viết trong repo này. Nó chứng tỏ bundle và bộ ca khớp nhau, **không** chứng tỏ Host đúng.

Kiểm tra cú pháp: `deploy.ts`, `hardhat.config.ts`, `release.mjs`, test contract, `generate.sh`, YAML. Không phải kiểm tra kiểu.

## Chưa chạy
Hai file compose chưa chạy bằng Docker; `genesis.sh`, test tích hợp và image test cũng vậy. Job CI `compose-modes` chạy chế độ blockchain test; chế độ online chỉ được kiểm cấu hình.

PKI: chưa chạy với `step`/`step-ca` thật; file `.nft` chưa được `nft -c` hay nạp thử; service systemd chưa chạy. Job CI `pki` kiểm tra hai việc đầu.

Các workflow GitHub chưa chạy lần nào; `shellcheck`, `actionlint`, `nginx -t` cũng chưa. Lần push đầu tiên là lần kiểm chứng thật: job `e2e` và `host-bindings` có khả năng cần chỉnh nhất.

Môi trường viết repo không tải được gói và không có `solc`, Besu.
| Việc | Lệnh | Tiêu chí đạt |
|---|---|---|
| Biên dịch | `npm install && npm run compile` | không lỗi |
| Test contract (gồm Merkle Solidity khớp JS) | `npm run test:contracts` | tất cả đạt |
| Mạng QBFT | `make up` | block tăng mỗi ~2 giây |
| Deploy, release | `npm run deploy`, `make release VERSION=v0.1.0` | có file địa chỉ và `.tgz` |
| Dừng 2 validator | `docker compose -f network/docker-compose.yml stop validator3 validator4` | block ngừng tăng, đọc vẫn trả lời |
| Binding Go | `abigen` ở repo host | sinh được mã |

Phiên bản Hardhat, toolbox và image Besu 24.12.0 được chọn theo hiểu biết sẵn có, chưa xác minh trên registry. Chưa có `package-lock.json`.
