// Cryptographic helpers using Web Crypto API (SHA-256 + random salt)
// Passwords and page-lock secrets are never stored in plaintext.

export function generateSalt(length = 16): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSecureToken(length = 24): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const salt = existingSalt ?? generateSalt(16);
  const hash = await sha256Hex(`${salt}:${password}`);
  return { hash, salt };
}

export async function verifyPassword(password: string, expectedHash: string, salt: string): Promise<boolean> {
  if (!expectedHash || !salt) return false;
  const { hash } = await hashPassword(password, salt);
  return hash === expectedHash;
}

export async function computePayloadChecksum(payload: unknown): Promise<string> {
  return sha256Hex(JSON.stringify(payload));
}
