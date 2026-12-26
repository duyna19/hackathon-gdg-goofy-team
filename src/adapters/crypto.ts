import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const KEY_LENGTH_BYTES = 32;
const FORMAT_VERSION = "v1";

function parseEncryptionKey(explicitKey?: string): Buffer {
  const raw = (explicitKey ?? process.env.TOKEN_ENCRYPTION_KEY ?? "").trim();
  if (!raw) {
    throw new Error(
      "Thiếu biến môi trường TOKEN_ENCRYPTION_KEY (32 byte hex hoặc base64) để mã hóa token."
    );
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const fromBase64 = Buffer.from(raw, "base64");
  if (fromBase64.length === KEY_LENGTH_BYTES) {
    return fromBase64;
  }

  throw new Error(
    "TOKEN_ENCRYPTION_KEY không hợp lệ: cần đúng 32 byte (64 ký tự hex hoặc base64 tương ứng)."
  );
}

export function isTokenEncryptionConfigured(): boolean {
  try {
    parseEncryptionKey();
    return true;
  } catch {
    return false;
  }
}

export function encryptToken(plaintext: string, explicitKey?: string): string {
  const key = parseEncryptionKey(explicitKey);
  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    FORMAT_VERSION,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptToken(payload: string, explicitKey?: string): string {
  const key = parseEncryptionKey(explicitKey);
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) {
    throw new Error("Định dạng token đã mã hóa không hợp lệ.");
  }

  const iv = Buffer.from(parts[1], "base64url");
  const authTag = Buffer.from(parts[2], "base64url");
  const ciphertext = Buffer.from(parts[3], "base64url");

  if (
    iv.length !== IV_LENGTH_BYTES ||
    authTag.length !== AUTH_TAG_LENGTH_BYTES
  ) {
    throw new Error("Thông số IV hoặc auth tag của token không hợp lệ.");
  }

  const decipher = createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
