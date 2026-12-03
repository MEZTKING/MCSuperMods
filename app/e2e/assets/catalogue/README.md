# Catalogue fixtures (e2e, B862)

`cert.pem` and `key.pem` are a **test-only** certificate and key for the names `plugin.test`, `other.test` and `private.test` (a copy of `app/test/fixtures/plugin-broker/`). `plugins-catalogue-path.spec.ts` serves a stand-in for the community repository's `plugins/` folder with them on 127.0.0.1, and points the app's catalogue at it with the e2e seam `MSM_E2E_CATALOGUE` (`app/src/main/e2e-hooks.ts`). The Ed25519 key pair that signs the index is made fresh by the spec in each run; nothing here is used outside the tests.
