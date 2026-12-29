.PHONY: install test build up down deploy release
install: ; npm install
test:    ; npm run test:offline && npm run test:contracts
build:   ; npx hardhat compile
up:      ; (test -d "$${LIDAN_STATE_DIR:-network}/networkFiles" || ./network/generate.sh) && docker compose -f network/docker-compose.yml up -d
down:    ; docker compose -f network/docker-compose.yml down
deploy:  ; npm run deploy
release: build ; node scripts/release.mjs $(VERSION)
