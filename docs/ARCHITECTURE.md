# Kiến trúc

```mermaid
flowchart LR
  FE[Front-end SPA] -->|HTTPS API| H1[Host 1] & H2[Host 2]
  H1 & H2 -->|JSON-RPC qua mTLS| RPC
  H1 & H2 -->|token| BE[Back-end]
  subgraph lidan [Besu QBFT, 4 validator]
    RPC --> IR[IdentityRegistry] & PC[PolicyContract] & RL[RevocationList] & EL[EvidenceLog]
  end
```

## Phân chia on-chain / off-chain
| Dữ liệu / việc | Nơi | Lý do |
|---|---|---|
| Khoá công khai P-256, thuộc tính phân quyền | chain | nguồn tin cậy chung cho 2 Host |
| Họ tên người dùng | off-chain (Host giữ) | chain không xoá được |
| Xác minh chữ ký, nonce, timestamp, token, risk score | Host | phụ thuộc request |
| Đánh giá RBAC/ABAC, masking | Host | Host là điểm thực thi duy nhất (openapi) |
| File policy | Host giữ; chain giữ SHA-256, version, cờ bật/tắt | phát hiện sửa file |
| Bản ghi evidence | off-chain; chain giữ Merkle root và đầu chuỗi | riêng tư, dung lượng |
| Dữ liệu nghiệp vụ | Back-end | không thuộc chain |

## Luồng đăng nhập
1. Host kiểm tra rate limit, nonce, độ lệch giờ.
2. Đọc `getIdentity` và `isRevoked`; xác minh chữ ký.
3. Đọc `getState`, so hash bundle, đánh giá policy.
4. Ghi evidence đồng bộ (GBUILD §8): gom toàn bộ hàng đợi **kèm bản ghi này** thành một batch rồi `anchor`, để không đứt `prev_hash`.
5. Cấp token.

Block 2 giây, nên đăng nhập phải chờ ít nhất tới block kế tiếp. Cần đo thật.

## Ranh giới tin cậy
| Khoá | Được làm | Nếu bị lộ |
|---|---|---|
| Admin (ngoài Host) | đăng ký danh tính, công bố bundle, cấp quyền | mất quản trị |
| Host | thu hồi/khôi phục, bật/tắt rule, ghi evidence cho đúng hostId | **tắt được rule** và khôi phục danh tính đã thu hồi. Vẫn để lại event |

API cho phép admin đổi rule và thu hồi qua Host, nên Host cần quyền này. MFA chỉ được Host kiểm tra. Muốn chặt hơn: khoá ký riêng cho thao tác quản trị hoặc duyệt nhiều chữ ký.

## PKI
`pki/` cấp cert cho host1, host2, app1, app2, backend, blockchain và chứa rule firewall. Xem [PKI.md](PKI.md).

## Giới hạn
* 4 validator chịu được 1 nút lỗi. Đặt chung một máy thì không có khả năng chịu lỗi thật.
* RPC chỉ mở ở 127.0.0.1. Host vào qua proxy mTLS; cert và firewall lấy từ `pki/`.
