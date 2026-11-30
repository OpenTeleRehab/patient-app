SHELL=/bin/bash

colorOff=\033[0m
colorGreen=\033[92m
colorYellow=\033[33m
colorRed=\033[31m

define echo_title
	@echo -e "${colorGreen}*** ${1} ***${colorOff}"
endef
define echo_section
	@echo -e "${colorYellow}${1}${colorOff}"
endef
define echo_error
	@echo -e "${colorRed}${1}${colorOff}"
endef

# Firebase App Distribution (Android) and iOS archives (fastlane/Fastfile). Override on the command line:
#   make test-upload STAGE=latest GROUPS=qa
# STAGE loads .env.<STAGE> (.env.local for local) and exports it, so its URLs win over .env.local / .env in the
# Expo build as well as in fastlane. STAGE empty: only .env / .env.local apply, as for any build.
STAGE ?= latest
GROUPS ?= qa
TESTERS ?=
APK ?= android/app/build/outputs/apk/release/app-release.apk
# iOS export: ad-hoc (Firebase App Distribution), app-store, development, enterprise. Empty: app-store for live, else ad-hoc.
METHOD ?=
# Open the archive in Xcode's Organizer when build-ios finishes (OPEN=0 to skip, e.g. on CI)
OPEN ?= 1
FIREBASE_SERVICE_ACCOUNT ?= ./firebase-service-account.json
# Release signing, as the Jenkins build: the upload keystore and its passwords from the Ansible vault (vault password
# file from ansible.cfg). SIGN=0 signs with the debug key instead (refused for live).
SIGN ?= 1
KEYSTORE_VAULT ?= config/ansible/roles/deploy/files/release-key.keystore.vault
SIGNING_VARS_VAULT ?= config/ansible/group_vars/all/vault.yml
KEY_ALIAS ?= hi-org-release
# The Ansible deploy role decrypts the keystore itself and passes the ORG_GRADLE_PROJECT_HIV_UPLOAD_* properties in the
# environment: they're then used as given, without the vault.
SIGNING_FROM_ENV = $(if $(ORG_GRADLE_PROJECT_HIV_UPLOAD_STORE_FILE),1)
# CRASHLYTICS=1 also uploads the native symbols (as the Jenkins build does).
CRASHLYTICS ?= 0
# A daemon left running finds `node` (settings.gradle) on the PATH it started with, not this build's, and one older than
# a JDK update can't start processes at all ("Cannot run program node"), so each release build gets a fresh JVM.
GRADLE_TASKS = :app:assembleRelease :app:bundleRelease $(if $(filter 1,$(CRASHLYTICS)),:app:uploadCrashlyticsSymbolFileRelease) --no-daemon

export FIREBASE_SERVICE_ACCOUNT

FASTLANE_OPTIONS = $(if $(GROUPS),groups:"$(GROUPS)") $(if $(TESTERS),testers:"$(TESTERS)") $(if $(NOTES),notes:"$(NOTES)")
# The stage's env file; the Ansible deploy role passes the .env it renders (STAGE_FILE=<workspace>/.env).
STAGE_FILE ?= .env.$(STAGE)
STAGE_ENV = $(if $(STAGE),set -a && . "$(abspath $(STAGE_FILE))" && set +a && APP_STAGE=$(STAGE))
# The stages this checkout can build: one per .env.<stage> file (.env.local only exists on a developer's machine).
STAGES = $(sort $(patsubst .env.%,%,$(filter-out .env.example,$(wildcard .env.*))))

.PHONY: all help bundle-install check-stage check-signing check-credentials apply-patches build-android distribute-android test-upload build-ios

all: help

help:
	$(call echo_section,===== Firebase App Distribution (Android) / iOS archive =====)
	$(call echo_title,Install fastlane and its plugin (once))
	@echo "  make bundle-install"
	$(call echo_title,Test an upload: build the release APK for a stage and upload it)
	@echo "  make test-upload-<stage> [GROUPS=qa] [TESTERS=a@x.org,b@x.org] [NOTES='...']"
	$(call echo_title,Build the release APK and AAB for a stage)
	@echo "  make build-android-<stage> [SIGN=0] [CRASHLYTICS=1]"
	$(call echo_title,Upload an APK already built)
	@echo "  make distribute-android-<stage> [APK=path/to/app.apk] [GROUPS=qa]"
	$(call echo_title,Archive the iOS app for a stage and export the IPA into build/ios)
	@echo "  make build-ios-<stage> [METHOD=ad-hoc|app-store|development] [OPEN=0]"
	@echo ""
	@echo "  Stages: $(STAGES) (one per .env.<stage> file)"
	@echo "  Without -<stage> (make test-upload, ...) the stage is STAGE, default $(STAGE)"
	@echo "  Credentials: FIREBASE_SERVICE_ACCOUNT (default ./firebase-service-account.json)"
	@echo "  Signing: the release keystore from the Ansible vault; SIGN=0 for the debug key (not for live)"

bundle-install:
	$(call echo_title,Installing fastlane gems)
	bundle install

# Without the stage's file, the build would take the server URLs from .env.local: an app of that stage on the
# local backend.
check-stage:
	@if [ -n "$(STAGE)" ] && [ ! -f "$(abspath $(STAGE_FILE))" ]; then \
		echo -e "${colorRed}$(abspath $(STAGE_FILE)) not found. Stages: $(STAGES); add .env.$(STAGE) with the stage's URLs (as .env.latest) for a new one${colorOff}"; \
		exit 1; \
	fi

# A live APK with the debug key can't install over the store app, and uninstalling that deletes unsynced data.
check-signing:
	@if [ "$(SIGN)" = 0 ] && [ "$(STAGE)" = live ]; then \
		echo -e "${colorRed}A live build must be signed with the release key: drop SIGN=0${colorOff}"; \
		exit 1; \
	fi
	@if [ "$(SIGN)" != 0 ] && [ -n "$(SIGNING_FROM_ENV)" ] && [ ! -f "$(ORG_GRADLE_PROJECT_HIV_UPLOAD_STORE_FILE)" ]; then \
		echo -e "${colorRed}Keystore not found: $(ORG_GRADLE_PROJECT_HIV_UPLOAD_STORE_FILE)${colorOff}"; \
		exit 1; \
	fi
	@if [ "$(SIGN)" != 0 ] && [ -z "$(SIGNING_FROM_ENV)" ] && [ ! -f "$(KEYSTORE_VAULT)" ]; then \
		echo -e "${colorRed}$(KEYSTORE_VAULT) not found (or pass SIGN=0 for the debug key)${colorOff}"; \
		exit 1; \
	fi

check-credentials:
	@if [ ! -f "$(FIREBASE_SERVICE_ACCOUNT)" ]; then \
		echo -e "${colorRed}Service account key not found: $(FIREBASE_SERVICE_ACCOUNT) (see README, Distribute test builds)${colorOff}"; \
		exit 1; \
	fi

# The postinstall applies them, but an install that skipped scripts (or was cut short) leaves the libraries unpatched,
# and the build then fails late in Gradle or ships without the Twilio fixes. Already applied patches are left as they are.
apply-patches:
	$(call echo_title,Applying patches)
	npx patch-package --error-on-fail

# Each stage is its own app id, so the native project is regenerated for it. The keystore is decrypted into a
# temporary folder for the Gradle run only and its passwords go to Gradle through the environment, so neither is
# left on disk nor printed (make echoes the command, not the values).
build-android: check-stage check-signing apply-patches
	$(call echo_title,Building the release APK and AAB for $(or $(STAGE),the .env stage))
	$(STAGE_ENV) npx expo prebuild --platform android --clean --no-install
ifeq ($(SIGN),0)
	cd android && $(STAGE_ENV) ./gradlew $(GRADLE_TASKS)
else ifneq ($(SIGNING_FROM_ENV),)
	@echo "Signing with the keystore given in the environment"
	cd android && $(STAGE_ENV) ORG_GRADLE_PROJECT_HIV_UPLOAD_REQUIRED=true ./gradlew $(GRADLE_TASKS)
else
	@set -eo pipefail; \
	signing=$$(mktemp -d); trap 'rm -rf "$$signing"' EXIT; \
	ansible-vault decrypt "$(KEYSTORE_VAULT)" --output "$$signing/release.keystore" >/dev/null; \
	ansible-vault view "$(SIGNING_VARS_VAULT)" > "$$signing/vars.yml"; \
	vault_value() { python3 -c 'import sys, yaml; print(yaml.safe_load(open(sys.argv[1]))[sys.argv[2]])' "$$signing/vars.yml" "$$1"; }; \
	export ORG_GRADLE_PROJECT_HIV_UPLOAD_STORE_FILE="$$signing/release.keystore"; \
	ORG_GRADLE_PROJECT_HIV_UPLOAD_STORE_PASSWORD=$$(vault_value store_pass_vault); export ORG_GRADLE_PROJECT_HIV_UPLOAD_STORE_PASSWORD; \
	ORG_GRADLE_PROJECT_HIV_UPLOAD_KEY_PASSWORD=$$(vault_value key_pass_vault); export ORG_GRADLE_PROJECT_HIV_UPLOAD_KEY_PASSWORD; \
	export ORG_GRADLE_PROJECT_HIV_UPLOAD_KEY_ALIAS="$(KEY_ALIAS)"; \
	export ORG_GRADLE_PROJECT_HIV_UPLOAD_REQUIRED=true; \
	rm "$$signing/vars.yml"; \
	echo "Signing with the release key ($(KEY_ALIAS))"; \
	cd android && $(STAGE_ENV) ./gradlew $(GRADLE_TASKS)
endif

distribute-android: check-stage check-credentials
	$(call echo_title,Uploading $(APK) to Firebase App Distribution)
	$(STAGE_ENV) bundle exec fastlane android distribute apk:"$(APK)" $(FASTLANE_OPTIONS)

# Signing is automatic (Xcode's Apple account, or ASC_KEY_PATH / ASC_KEY_ID / ASC_ISSUER_ID), see fastlane/Fastfile.
build-ios: check-stage apply-patches
	$(call echo_title,Archiving the iOS app for $(or $(STAGE),the .env stage))
	$(STAGE_ENV) npx expo prebuild --platform ios --clean
	$(STAGE_ENV) bundle exec fastlane ios archive $(if $(METHOD),method:"$(METHOD)") $(if $(filter 1,$(OPEN)),open:true)

test-upload: NOTES ?= Test upload
test-upload: check-credentials build-android distribute-android

# The stage in the target name: make test-upload-latest is make test-upload STAGE=latest. Other variables given on
# the command line (GROUPS, NOTES, SIGN, ...) reach the sub-make through MAKEFLAGS.
test-upload-%:
	@$(MAKE) --no-print-directory test-upload STAGE=$*

build-android-%:
	@$(MAKE) --no-print-directory build-android STAGE=$*

distribute-android-%:
	@$(MAKE) --no-print-directory distribute-android STAGE=$*

build-ios-%:
	@$(MAKE) --no-print-directory build-ios STAGE=$*
