// Makes the link-signing key pair. Usage: npm run keygen
// The private key goes into the Worker as a secret; the public key goes into js/config.js.
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const priv = await crypto.subtle.exportKey("jwk", pair.privateKey);
const pub = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");

console.log(`1. Store the private key in the Worker (paste the JSON when asked):
   cd worker && npx wrangler secret put PRIVATE_KEY

${JSON.stringify(priv)}

2. Put the public key in js/config.js:
   publicKey: "${pub}"

Keep the private key secret. Anyone who has it can make paid links.`);
