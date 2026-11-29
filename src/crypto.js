const encoder = new TextEncoder();
export const KDF_ITERATIONS = 600_000;
export function fromBase64(value) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
export function toBase64(value) {
  return btoa(Array.from(new Uint8Array(value), c => String.fromCharCode(c)).join(''));
}
export async function deriveKey(password, salt, iterations = KDF_ITERATIONS) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: fromBase64(salt), iterations, hash: 'SHA-256' }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptBytes(key, bytes, purpose) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(purpose) }, key, bytes);
  const result = new Uint8Array(iv.length + ciphertext.byteLength);
  result.set(iv); result.set(new Uint8Array(ciphertext), iv.length);
  return result;
}
export async function decryptBytes(key, bytes, purpose) {
  const data = new Uint8Array(bytes);
  if (data.length < 28) throw new Error('资料包不完整，请刷新后重试。');
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12), additionalData: encoder.encode(purpose) }, key, data.slice(12)));
}
