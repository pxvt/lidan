# Đặc tả giao diện Host ↔ chain

**Đây là đề xuất.** `gonna-host-spec.md` và phụ lục (mô tả proto/ABI) không có trong project, nên cần đối chiếu trước khi khoá phiên bản.

## Kiểu dữ liệu
* `userId`, `role`, `department`, `org`, `warehouseIds`, `certifications`, `ruleId`, `hostId`: chuỗi ≤ 31 byte, mã hoá `bytes32`.
* `orgType`: 0 internal, 1 external. `scope`: 0 global, 1 site, 2 org.
* `bundleHash`: SHA-256 của đúng các byte file bundle (không chuẩn hoá lại).

## Hàm
| Contract | Đọc | Ghi (quyền) |
|---|---|---|
| IdentityRegistry | `getIdentity`, `userIds`, `exists` | `setIdentity` (ADMIN) |
| RevocationList | `isRevoked`, `isSessionRevoked` | `setRevoked`, `revokeSession` (OPERATOR) |
| PolicyContract | `getState` | `setRuleEnabled` (OPERATOR), `publishBundle` (ADMIN) |
| EvidenceLog | `headOf`, `getBatch`, `batchCount`, `verifyInclusion` | `anchor` (khoá đã bind), `bindHost` (ADMIN) |

## Ánh xạ API
| API | Chain |
|---|---|
| `GET /api/users` | `userIds` + `getIdentity` + `isRevoked` + tên lưu ở Host |
| `PATCH /api/users/{id}` | `setRevoked` |
| `GET /api/policy` | `getState` + nội dung rule từ file đã khớp hash |
| `PATCH /api/policy/rules/{id}` | `setRuleEnabled(id, enabled, version)`; `UnknownRule` → 404 |
| `GET /api/evidence` | bản ghi của Host + `getBatch` |
| Lệch fingerprint | `revokeSession(sha256(jti))` để cả 2 Host cùng huỷ phiên |

`VersionConflict` nghĩa là Host kia vừa đổi policy: đọc lại rồi để người dùng thao tác lại. openapi chưa có mã 409 cho trường hợp này.

## Evidence
* Canonical: JSON khoá sắp xếp, không khoảng trắng; bỏ `hash`, `signature`, `status`, `block`; chỉ nhận chuỗi ASCII in được (không có `< > &`) và số nguyên. Host phải percent-encode `resource` trước khi ghi.
* `hash = SHA-256(canonical)`, gồm cả `prev_hash`. Mỗi Host một chuỗi, bắt đầu bằng 64 số 0.
* Merkle: lá `SHA-256(0x00‖hash)`, nút `SHA-256(0x01‖trái‖phải)`, chia cây kiểu RFC 6962.
* `anchor(prevHead, head, root, count)`: `prevHead` phải bằng `headOf[hostId]`. Gửi lại đúng batch cũ thì không tạo thêm.
* Contract không kiểm tra được `head`, `count` có khớp với root. Việc này do `verify` off-chain làm.

## Yêu cầu bắt buộc với Host
1. **Fail-closed theo tuổi block.** Mất 2 validator thì chain ngừng tạo block nhưng RPC vẫn trả lời lệnh đọc. Nếu block mới nhất quá cũ (đề xuất > 10 giây) thì trả 503 `FAIL_CLOSED`.
2. Kiểm tra `isRevoked` ở mỗi request. Nếu cache (`DECISION_CACHE_TTL=30s`), thu hồi có thể trễ tới 30 giây; muốn nhanh hơn thì nghe event.
3. Mảng rỗng phải serialise thành `[]`, không được là `null` (openapi). Trong Go: khởi tạo `[]string{}`.
4. Hash file bundle khác `bundleHash` thì từ chối phục vụ.
5. Nonce chống replay phải dùng chung giữa 2 Host (ví dụ Redis), không đưa lên chain.
