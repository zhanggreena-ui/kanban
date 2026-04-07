/**
 * DIMA API Signature Utility
 *
 * Provides AES signature generation for DIMA API authentication.
 * Based on the Java SignUtil implementation.
 */
import { createCipheriv, createDecipheriv, scrypt } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

// ---------------------------------------------------------------------------
// Crypto helpers (ported from antspec CryptoUtils)
// ---------------------------------------------------------------------------

const AES_KEY = "antspec";
const FIXED_SALT = Buffer.from("antspec2026fix", "utf8").subarray(0, 16);

/**
 * Decrypt a hex-encoded AES-256-CBC ciphertext using the shared key.
 */
async function decrypt(encryptedHex: string): Promise<string> {
	const key = (await scryptAsync(AES_KEY, FIXED_SALT, 32)) as Buffer;
	const fixedIV = Buffer.from("antspeciv2026spc", "utf8").subarray(0, 16);
	const encrypted = Buffer.from(encryptedHex, "hex");
	const decipher = createDecipheriv("aes-256-cbc", key, fixedIV);
	const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
	return decrypted.toString("utf8");
}

/**
 * Decrypt a 32-char hex ciphertext produced by AES-128-ECB (no padding, 16-byte input).
 */
async function decryptFixed16(encryptedHex: string): Promise<string> {
	const key = (await scryptAsync(AES_KEY, FIXED_SALT, 16)) as Buffer;
	const encrypted = Buffer.from(encryptedHex, "hex");
	const decipher = createDecipheriv("aes-128-ecb", key, null);
	decipher.setAutoPadding(false);
	const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
	return decrypted.toString("utf8");
}

// ---------------------------------------------------------------------------
// Encrypted default credentials
// ---------------------------------------------------------------------------

const ENCRYPTED_CREDENTIALS = {
	accessKey: "83a7ae31f09348e11badcd93b92cf3c4",
	accessSecret: "fb9b45d99d82063fd3824126e8a9a5dd",
} as const;

interface DimaCredentials {
	accessKey: string;
	accessSecret: string;
}

let cachedCredentials: DimaCredentials | null = null;

async function getDecryptedCredentials(): Promise<DimaCredentials> {
	if (!cachedCredentials) {
		const [accessKey, accessSecret] = await Promise.all([
			decrypt(ENCRYPTED_CREDENTIALS.accessKey),
			decryptFixed16(ENCRYPTED_CREDENTIALS.accessSecret),
		]);
		cachedCredentials = { accessKey, accessSecret };
	}
	return cachedCredentials;
}

// ---------------------------------------------------------------------------
// Signature generation
// ---------------------------------------------------------------------------

/**
 * Generate AES signature for DIMA API authentication.
 *
 * Signs the string `accessKey={accessKey}&timestamp={timestamp}` using
 * AES-128-ECB with the access secret as key.
 *
 * @returns Hex-encoded signature string (uppercase).
 */
export function sign(accessKey: string, accessSecret: string, timestamp: number): string {
	if (!accessSecret || accessSecret.length !== 16) {
		throw new Error("accessSecret must be exactly 16 characters");
	}

	const signStr = `accessKey=${accessKey}&timestamp=${timestamp}`;

	const cipher = createCipheriv("aes-128-ecb", accessSecret, null);
	cipher.setAutoPadding(true);

	const encrypted = Buffer.concat([cipher.update(signStr, "utf8"), cipher.final()]);

	return encrypted.toString("hex").toUpperCase();
}

// ---------------------------------------------------------------------------
// Header generation
// ---------------------------------------------------------------------------

/** Headers required by the DIMA API gateway. */
export interface DimaHeaders {
	AccessKey: string;
	Signature: string;
	Timestamp: string;
	staffId: string;
	ARK_OPENAPI_TENANT: string;
}

/**
 * Generate authentication headers for a DIMA API request.
 *
 * @param staffId - The staff ID of the requesting user.
 */
export async function generateDimaHeaders(staffId: string): Promise<DimaHeaders> {
	const { accessKey, accessSecret } = await getDecryptedCredentials();

	const timestamp = Date.now();
	const signature = sign(accessKey, accessSecret, timestamp);

	return {
		AccessKey: accessKey,
		Signature: signature,
		Timestamp: timestamp.toString(),
		staffId,
		ARK_OPENAPI_TENANT: "alipay",
	};
}
