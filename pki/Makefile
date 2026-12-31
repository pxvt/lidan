NAMES := host1 host2 app1 app2 backend blockchain
OUT ?= $(CURDIR)/out
export PKI_OUT := $(OUT)

.PHONY: init issue issue-all check
init:      ; bash scripts/init-ca.sh
issue:     ; bash scripts/issue.sh $(NAME).lab.local $(SAN)
issue-all: ; for n in $(NAMES); do bash scripts/issue.sh $$n.lab.local || exit 1; done
check:     ; for n in $(NAMES); do bash scripts/check.sh $(OUT)/$$n.lab.local $$n.lab.local || exit 1; done
