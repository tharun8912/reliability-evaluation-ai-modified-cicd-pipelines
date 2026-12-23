import crypto from "node:crypto";

function encryptionKey() {
    const secret = process.env.GITHUB_CLIENT_SECRET;
    if (!secret || secret.length < 24) throw new Error("OAuth secret missing");
    return Buffer.from(crypto.hkdfSync("sha256", secret,
        "pipetrust-session-token-v1", "github-user-token", 32));
}

// Encrypt tokens server-side. The browser receives only an opaque session cookie.
export function encryptUserToken(token) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
    const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), ciphertext].map(b => b.toString("base64url")).join(".");
}

export function decryptUserToken(encoded) {
    const [iv, tag, body] = encoded.split(".").map(s => Buffer.from(s, "base64url"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}

