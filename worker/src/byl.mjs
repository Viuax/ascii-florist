/*
 * byl.mn adapter. Not set up yet: fill these two in once the merchant
 * account exists. Everything else in the Worker is already wired to them.
 *
 * createInvoice(order, env) -> the byl.mn payment page URL for order.amount (₮).
 *   - Send order.id as your reference so the webhook can find the order.
 *   - Set the return/success URL to  new URL("checkout.html?order=" + order.id, env.SITE_URL)
 *     so the customer lands back on checkout, which shows their link once paid.
 *
 * parseWebhook(request, env) -> {orderId, amount, ref}
 *   - Verify the request really comes from byl.mn (their signature/secret)
 *     before trusting it; throw HttpError(401) if not.
 *   - Return only for a completed payment; throw otherwise.
 *
 * Secrets go in Worker secrets (wrangler secret put BYL_...), never in this file.
 */
class NotReady extends Error {
  constructor() {
    super("byl.mn payments are not set up yet");
    this.status = 501;
  }
}

export async function createInvoice(order, env) {
  throw new NotReady();
}

export async function parseWebhook(request, env) {
  throw new NotReady();
}
