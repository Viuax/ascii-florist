/*
 * Site settings.
 *   api:       base URL of the payment Worker, e.g. "https://ascii-florist-pay.<you>.workers.dev"
 *   publicKey: link-signing public key from `npm run keygen`
 *   freeLinks: true = testing mode: "get the link" is free (no payment) and
 *              recipients never see the "preview" label. Set to false to charge.
 *   instagram: the shop's Instagram handle; "request custom development" in the
 *              gallery opens a DM to it (the button stays greyed out while empty)
 * While api or publicKey is empty (and freeLinks is off), checkout can't take
 * payments and every link shows as a preview.
 * (`npm run dev` serves its own copy with a local key, keeping freeLinks from here.)
 */
window.FLORIST_CONFIG = { api: "", publicKey: "", freeLinks: true, instagram: "wt9wr" };
