import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

/**
 * مفتاح التشفير (مستندات الهوية في الخزنة).
 *
 * 🚨 لماذا لا يوجد مفتاح افتراضي؟
 * كان `process.env.ENCRYPTION_SECRET || 'sgn-default-super-secret-key-2026'`
 * أي أن كل ملفات الهوية المشفّرة كانت قابلة لفك التشفير بأي شخص يقرأ المستودع
 * (والمتغيّر غير مضبوط أصلاً في الإنتاج).
 *
 * الترتيب الآن:
 *   1. `ENCRYPTION_SECRET` إن وُجد (المفضّل، يتيح تدوير المفتاح).
 *   2. `NEXTAUTH_SECRET` (موجود إلزامياً في الإنتاج) — لا يحتاج متغيّراً جديداً.
 *   3. وإلا: خطأ صريح، لا تشفير بمفتاح منشور.
 *
 * ولأن البيانات القديمة شُفّرت بالمفتاح الافتراضي القديم، يبقى **فك التشفير**
 * قادراً على تجربته كخطة أخيرة — أما التشفير الجديد فلا يستخدمه أبداً.
 */
const LEGACY_KEY = crypto
  .createHash('sha256')
  .update('sgn-default-super-secret-key-2026')
  .digest();

let cachedSecret: string | null = null;
let cachedKey: Buffer | null = null;

function getSecretKey(): Buffer {
  const secret = (process.env.ENCRYPTION_SECRET || process.env.NEXTAUTH_SECRET || "").trim();
  if (secret.length < 16) {
    throw new Error(
      'ENCRYPTION_SECRET (or NEXTAUTH_SECRET) is missing or too short (min 16 chars). Refusing to encrypt ID documents with a publicly known default key.'
    );
  }
  if (cachedKey && cachedSecret === secret) return cachedKey;
  cachedSecret = secret;
  cachedKey = crypto.createHash('sha256').update(secret).digest();
  return cachedKey;
}

export function encryptBuffer(buffer: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getSecretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();

  // Format: iv_hex:tag_hex:encrypted_hex
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptWith(key: Buffer, iv: Buffer, tag: Buffer, encrypted: Buffer): Buffer {
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

/** يفك التشفير بالمفتاح الحالي ثم (للتوافق الخلفي) بـ NEXTAUTH_SECRET ثم المفتاح القديم المنشور. */
function decryptWithFallbackKeys(iv: Buffer, tag: Buffer, encrypted: Buffer): Buffer {
  try {
    return decryptWith(getSecretKey(), iv, tag, encrypted);
  } catch (error) {
    // توافق خلفي: إذا تم تدوير ENCRYPTION_SECRET بعد تشفير ملفات سابقة بـ NEXTAUTH_SECRET
    const nextAuthSecret = process.env.NEXTAUTH_SECRET?.trim();
    if (process.env.ENCRYPTION_SECRET && nextAuthSecret && nextAuthSecret.length >= 16) {
      try {
        const nextAuthKey = crypto.createHash('sha256').update(nextAuthSecret).digest();
        return decryptWith(nextAuthKey, iv, tag, encrypted);
      } catch {
        /* continue to LEGACY_KEY */
      }
    }
    // توافق خلفي مع الملفات المشفّرة قبل إزالة المفتاح الافتراضي.
    try {
      return decryptWith(LEGACY_KEY, iv, tag, encrypted);
    } catch {
      throw error;
    }
  }
}

export function decryptBuffer(encryptedString: string): Buffer {
  const parts = encryptedString.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format');
  }
  const iv = Buffer.from(parts[0], 'hex');
  const tag = Buffer.from(parts[1], 'hex');
  const encrypted = Buffer.from(parts[2], 'hex');

  return decryptWithFallbackKeys(iv, tag, encrypted);
}

/**
 * غلاف ثنائي مدمج لمستندات الخزنة المخزّنة كـ BLOB (أكثر كفاءة من hex بنحو 2.6×):
 *   [version = 1 (بايت) | iv (12 بايت) | authTag (16 بايت) | ciphertext (n بايت)]
 * نفس خوارزمية AES-256-GCM ونفس المفاتيح الاحتياطية للفك في `decryptWithFallbackKeys`.
 */
const BINARY_ENVELOPE_VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function encryptBufferToBytes(buffer: Buffer): Buffer {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, getSecretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from([BINARY_ENVELOPE_VERSION]), iv, tag, encrypted]);
}

export function decryptBufferFromBytes(payload: Uint8Array): Buffer {
  const raw = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  if (raw.length < 1 + IV_BYTES + TAG_BYTES) {
    throw new Error('Invalid encrypted payload');
  }
  if (raw[0] !== BINARY_ENVELOPE_VERSION) {
    throw new Error('Unsupported encrypted payload version');
  }
  const iv = raw.subarray(1, 1 + IV_BYTES);
  const tag = raw.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES);
  const encrypted = raw.subarray(1 + IV_BYTES + TAG_BYTES);
  return decryptWithFallbackKeys(iv, tag, encrypted);
}
