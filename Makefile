.PHONY: install test build up down deploy release
install: ; npm install
test:    ; npm run test:offline && npm run test:contracts
build:   ; npx hardhat compile
up:      ; (test -d "$${LIDAN_STATE_DIR:-network}/networkFiles" || ./network/generate.sh) && docker compose -f network/docker-compose.yml up -d
down:    ; docker compose -f network/docker-compose.yml down
deploy:  ; npm run deploy
release: build ; node scripts/release.mjs $(VERSION)

runtime-dirs:
	mkdir -p runtime/certs && chmod 700 runtime
	cd runtime/certs && mkdir -p gonna redis host1 frontend backend blockchain

export HOST_UID := $(shell id -u)
ONLINE := docker compose --env-file deploy/online/.env -f compose.online.yaml
CHAIN  := docker compose -f compose.chaintest.yaml

.PHONY: runtime-dirs online online-down chain-test chain-down
online:      runtime-dirs ; $(ONLINE) up -d
online-down: ; $(ONLINE) down
# Always a fresh chain; containers are removed when the tests pass.
chain-test:  runtime-dirs
	$(CHAIN) down -v --remove-orphans
	$(CHAIN) build tests
	$(CHAIN) run --rm tests
	$(CHAIN) down -v
chain-down:  ; $(CHAIN) down -v --remove-orphans
