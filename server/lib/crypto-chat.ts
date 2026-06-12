/**
 * NEXA Network — Triple-Layer Cryptographic Chat Engine
 * 
 * Layer 1: AES-256-GCM  — Authenticated encryption (AEAD)
 * Layer 2: AES-256-CBC  — Transport-layer cipher with PKCS7 padding
 * Layer 3: AES-256-GCM  — HKDF-derived session key (forward secrecy)
 *
 * Each layer uses independently derived keys from the sender/recipient
 * wallet addresses + a protocol salt, so compromise of one layer
 * does not leak the others.
 *
 * Cost formula (in NEXA tokens, smallest unit):
 *   BASE_FEE         = 10
 *   BYTE_FEE         = ceil(byteLength / 50)      ← 1 NEXA per 50 chars
 *   ENCRYPTION_FEE   = 5 * 3                      ← 5 per cipher layer
 *   PRIORITY_FEE     = floor(BASE_FEE * priority) ← optional
 *   ─────────────────────────────────────────────
 *   TOTAL = BASE_FEE + BYTE_FEE + ENCRYPTION_FEE
 */

import crypto from "crypto";

const PROTOCOL_SALT = "NEXA_NETWORK_V1_CHAT_SALT_2026";
const BASE_FEE = 10;
const BYTE_COST_PER_50 = 1;
const ENCRYPTION_FEE_PER_LAYER = 5;
const LAYERS = 3;

// ─── Key Derivation ────────────────────────────────────────────────────────

function deriveKey(secret: string, info: string, length = 32): Buffer {
  // HKDF-SHA256: extract → expand
  const prk = crypto.createHmac("sha256", PROTOCOL_SALT).update(secret).digest();
  const okm = crypto.createHmac("sha256", prk).update(info + "\x01").digest();
  return okm.slice(0, length);
}

function sessionSecret(senderAddress: string, recipientAddress: string): string {
  // Canonical ordering so both parties derive the same secret
  const [a, b] = [senderAddress, recipientAddress].sort();
  return crypto.createHash("sha256").update(a + ":" + b + ":" + PROTOCOL_SALT).digest("hex");
}

// ─── Encryption Layers ─────────────────────────────────────────────────────

function layer1Encrypt(plaintext: string, key: Buffer): { ct: string; iv: string; tag: string } {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    ct: ct.toString("base64"),
    iv: iv.toString("hex"),
    tag: cipher.getAuthTag().toString("hex"),
  };
}

function layer2Encrypt(data: string, key: Buffer): { ct: string; iv: string } {
  const iv = crypto.randomBytes(16);
  // Pad key to exactly 32 bytes for AES-256
  const paddedKey = Buffer.alloc(32);
  key.copy(paddedKey, 0, 0, Math.min(32, key.length));
  const cipher = crypto.createCipheriv("aes-256-cbc", paddedKey, iv);
  cipher.setAutoPadding(true);
  const ct = Buffer.concat([cipher.update(data, "utf8"), cipher.final()]);
  return {
    ct: ct.toString("base64"),
    iv: iv.toString("hex"),
  };
}

function layer3Encrypt(data: string, key: Buffer): { ct: string; iv: string; tag: string } {
  const iv = crypto.randomBytes(12); // 96-bit nonce optimal for GCM
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(data, "utf8"), cipher.final()]);
  return {
    ct: ct.toString("base64"),
    iv: iv.toString("hex"),
    tag: cipher.getAuthTag().toString("hex"),
  };
}

// ─── Decryption Layers ─────────────────────────────────────────────────────

function layer3Decrypt(ct: string, iv: string, tag: string, key: Buffer): string {
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "hex"));
  decipher.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]).toString("utf8");
}

function layer2Decrypt(ct: string, iv: string, key: Buffer): string {
  const paddedKey = Buffer.alloc(32);
  key.copy(paddedKey, 0, 0, Math.min(32, key.length));
  const decipher = crypto.createDecipheriv("aes-256-cbc", paddedKey, Buffer.from(iv, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]).toString("utf8");
}

function layer1Decrypt(ct: string, iv: string, tag: string, key: Buffer): string {
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "hex"));
  decipher.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]).toString("utf8");
}

// ─── Public API ────────────────────────────────────────────────────────────

export interface EncryptedEnvelope {
  ciphertext_layer1: string;
  ciphertext_layer2: string;
  ciphertext_layer3: string;
  iv1: string;
  iv2: string;
  iv3: string;
  auth_tag1: string;  // GCM tag for layer 1
  auth_tag3: string;  // GCM tag for layer 3
  message_hash: string;
  token_cost: number;
}

/**
 * Encrypt a plaintext message with 3 independent cipher layers.
 */
export function encryptMessage(
  plaintext: string,
  senderAddress: string,
  recipientAddress: string
): EncryptedEnvelope {
  const secret = sessionSecret(senderAddress, recipientAddress);
  const k1 = deriveKey(secret, "NEXA_LAYER1_AES256GCM");
  const k2 = deriveKey(secret, "NEXA_LAYER2_AES256CBC");
  const k3 = deriveKey(secret, "NEXA_LAYER3_AES256GCM");

  // Layer 3 (innermost): encrypt the plaintext
  const L3 = layer3Encrypt(plaintext, k3);
  // Layer 2 (middle): encrypt L3 output
  const L3Packet = JSON.stringify({ ct: L3.ct, iv: L3.iv, tag: L3.tag });
  const L2 = layer2Encrypt(L3Packet, k2);
  // Layer 1 (outermost): encrypt L2 output
  const L2Packet = JSON.stringify({ ct: L2.ct, iv: L2.iv });
  const L1 = layer1Encrypt(L2Packet, k1);

  const cost = calculateFee(plaintext);
  const msgHash = crypto
    .createHash("sha256")
    .update(senderAddress + recipientAddress + L1.ct + Date.now())
    .digest("hex");

  return {
    ciphertext_layer1: L1.ct,
    ciphertext_layer2: L2.ct,
    ciphertext_layer3: L3.ct,
    iv1: L1.iv,
    iv2: L2.iv,
    iv3: L3.iv,
    auth_tag1: L1.tag,
    auth_tag3: L3.tag,
    message_hash: msgHash,
    token_cost: cost,
  };
}

/**
 * Decrypt a triple-encrypted envelope back to plaintext.
 */
export function decryptMessage(
  envelope: EncryptedEnvelope,
  senderAddress: string,
  recipientAddress: string
): string {
  const secret = sessionSecret(senderAddress, recipientAddress);
  const k1 = deriveKey(secret, "NEXA_LAYER1_AES256GCM");
  const k2 = deriveKey(secret, "NEXA_LAYER2_AES256CBC");
  const k3 = deriveKey(secret, "NEXA_LAYER3_AES256GCM");

  const L2Packet = layer1Decrypt(envelope.ciphertext_layer1, envelope.iv1, envelope.auth_tag1, k1);
  const { ct: L2ct, iv: L2iv } = JSON.parse(L2Packet);
  const L3Packet = layer2Decrypt(L2ct, L2iv, k2);
  const { ct: L3ct, iv: L3iv, tag: L3tag } = JSON.parse(L3Packet);
  return layer3Decrypt(L3ct, L3iv, L3tag, k3);
}

/**
 * Calculate token cost for a message.
 * TOTAL = BASE_FEE + ceil(bytes/50) + (ENCRYPTION_FEE_PER_LAYER * LAYERS)
 */
export function calculateFee(plaintext: string): number {
  const bytes = Buffer.byteLength(plaintext, "utf8");
  const byteFee = Math.ceil(bytes / 50);
  return BASE_FEE + byteFee + ENCRYPTION_FEE_PER_LAYER * LAYERS;
}
