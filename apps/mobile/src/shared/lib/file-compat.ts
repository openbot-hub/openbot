// SDK 55 (expo-file-system) helpers for APIs the app was written against in newer SDKs.
import { digest, CryptoDigestAlgorithm } from "expo-crypto";
import type { File } from "expo-file-system";

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const hash = new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes.slice()));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function fileSha256Hex(file: File): Promise<string> {
  return sha256Hex(await file.bytes());
}

// Matches the error codes that expo-modules-core CodedError carries, without importing it.
export function hasErrorCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
