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

let cachedKey: Buffer | null = null;

function getSecretKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret = process.env.ENCRYPTION_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error(
      'ENCRYPTION_SECRET (or NEXTAUTH_SECRET) is missing or too short (min 16 chars). Refusing to encrypt ID documents with a publicly known default key.'
    );
  }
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

export function decryptBuffer(encryptedString: string): Buffer {
  const parts = encryptedString.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format');
  }
  const iv = Buffer.from(parts[0], 'hex');
  const tag = Buffer.from(parts[1], 'hex');
  const encrypted = Buffer.from(parts[2], 'hex');

  try {
    return decryptWith(getSecretKey(), iv, tag, encrypted);
  } catch (error) {
    // توافق خلفي مع الملفات المشفّرة قبل إزالة المفتاح الافتراضي.
    try {
      return decryptWith(LEGACY_KEY, iv, tag, encrypted);
    } catch {
      throw error;
    }
  }
}
