# Ràng buộc và mâu thuẫn

## Đối chiếu ràng buộc
| Ràng buộc (nguồn) | Đáp ứng | Đã kiểm chứng |
|---|---|---|
| Đúng 4 contract, tên như GBUILD §6 | `contracts/` | chưa biên dịch |
| Chữ ký ECDSA P-256 raw r‖s (openapi, vectors) | lưu `pubKeyX/Y`, Host xác minh | vector: đạt |
| Policy v7, 14 rule, 47 ca (conformance) | `PolicyContract` + `bundleHash` | offline: đạt |
| Đổi rule tăng `policyVersion` | `setRuleEnabled` | chưa chạy |
| Thu hồi danh tính | `RevocationList` | chưa chạy |
| Chuỗi hash evidence, `verify` | `lib/evidence.mjs`, `EvidenceLog` | JS đạt; Solidity chưa chạy |
| Fail-closed (API.md) | yêu cầu với Host | ngoài repo |
| Artifact `abi-vX.Y.Z.tgz`, `deployments-<env>.json` (GBUILD §3) | `release.mjs`, `deploy.ts` | chưa chạy |

## Cần hai bên chốt
1. **Thiếu `gonna-host-spec.md` và phụ lục.** ABI, định dạng evidence ở đây có thể lệch.
2. **Thuật toán khoá.** GBUILD §10 dùng `ethers` để ký challenge DID/wallet (thường là secp256k1) và OIDC. Hợp đồng API dùng P-256 qua `/auth/login`. Repo theo API.
3. **Policy engine.** GBUILD §8 dùng OPA/rego; tài liệu contract dùng DSL JSON và bundle. Repo neo hash bundle JSON.
4. **Posture do client tự khai** (`X-Device-Posture`, gồm `mfa`, `managedDevice`). Host "tính lại risk score" từ chính dữ liệu đó, nên client bị sửa có thể vượt rule MFA và thiết bị tin cậy. Cần bằng chứng từ nguồn khác (OIDC `amr`, chứng thư thiết bị). Đưa lên chain không giải quyết được.
5. **`IDENTITY_REVOKED`**: openapi ghi 403 cho API dữ liệu, mock trả 401 khi đăng nhập. Đã ghi trong openapi, nhưng `LoginUnauthorized` không liệt kê mã này.
6. **Múi giờ của rule off-hours** (`env.hour`) chưa thấy quy định trong các file đã đọc. Hai Host phải dùng cùng một múi giờ.

## Lệch với hướng dẫn 4 repo (cần chốt)
1. Contract phải khớp `contracts/interfaces/IGonnaHost.sol`. **lidan chưa có file này**, nên chưa đối chiếu; ABI hiện tại có thể không khớp `gonna`.
2. Hướng dẫn ghi `lidan` không tự deploy; repo đang có `deploy.yml` chạy trên runner `lidan-blockchain`. Bỏ hoặc giữ.
3. Hướng dẫn yêu cầu commit `deployments/deployments-lab.json`; repo đang ghi file ở `LIDAN_STATE_DIR` và đính vào Release.
4. Bộ `integration-kit.zip` cũng có phần cho lidan (`gitignore.add`, CI mẫu). Chưa đối chiếu.
