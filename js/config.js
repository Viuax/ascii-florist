/*
 * Site settings.
 *   api:       base URL of the payment Worker, e.g. "https://ascii-florist-pay.<you>.workers.dev"
 *   publicKey: link-signing public key from `npm run keygen`
 * While either is empty, checkout can't take payments and every link shows as a preview.
 * (`npm run dev` serves its own copy of this file with a local key.)
 */
window.FLORIST_CONFIG = { api: "", publicKey: "" };
