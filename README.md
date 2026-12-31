# lidan — blockchain và PKI của TrustChain

Gộp `trustchain-blockchain` và `trustchain-pki` (GBUILD §5–6): mạng Besu QBFT 4 validator, 4 smart contract, CA nội bộ và firewall ([PKI](docs/PKI.md)).
Chỉ **Host** nói chuyện với chain; Front-end không bao giờ gọi trực tiếp (API.md).

> Trạng thái: phần JavaScript offline đã chạy và đạt. **Solidity, script deploy và mạng Besu chưa được biên dịch hay chạy.** Xem [docs/TEST-REPORT.md](docs/TEST-REPORT.md).

## Hai chế độ Docker Compose
    make online        # Frontend → Server → Backend, không blockchain
    make chain-test    # blockchain thật + test tích hợp
Xem [docs/MODES.md](docs/MODES.md).

## Chạy
    npm run test:offline                 # không cần cài gì
    npm install && npm run compile && npm run test:contracts
    make up                              # cần Docker
    npm run keys
    export DEPLOYER_KEY=... HOST1_ADDRESS=0x... HOST2_ADDRESS=0x...
    npm run deploy                       # sinh deployments-lab.json
    make release VERSION=v0.1.0          # abi-v0.1.0.tgz cho repo host

`DEPLOYER_KEY` là khoá admin, không đặt trên Host. Script không tự đọc file `.env`.

## Thư mục
| Đường dẫn | Nội dung |
|---|---|
| `contracts/` | IdentityRegistry, PolicyContract, EvidenceLog, RevocationList |
| `lib/` | Cài đặt tham chiếu cho evidence/Merkle và bộ đánh giá policy (chỉ để kiểm thử) |
| `spec/` | Bản sao bundle v7, conformance, vector chữ ký |
| `pki/` | step-ca, cấp và kiểm tra cert, rule nftables |
| `network/` | QBFT config, docker-compose, script sinh khoá |
| `docs/` | Kiến trúc, đặc tả, ràng buộc, báo cáo, [deploy và tích hợp](docs/DEPLOYMENT.md) |
| `integration/host/` | Script sinh binding Go cho repo host |
| `.github/workflows/` | CI, release, deploy |
