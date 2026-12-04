import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto'

// BYOK keys are encrypted at rest (CLAUDE.md §9 — non-negotiable).
// Production MUST set ENCRYPTION_KEY. Dev falls back to a fixed local key
// (the SQLite file is local-only in dev, so this is acceptable there).
const DEV_FALLBACK = 'studybuddy-dev-only-insecure-key-do-not-use-in-prod'

let _key: Buffer | null = null

function getKey(): Buffer {
  if (_key) return _key

  const secret = process.env.ENCRYPTION_KEY
  if (!secret && process.env.NODE_ENV === 'production') {
    // Lazy — only blocks an actual encrypt/decrypt call, never the build
    throw new Error('ENCRYPTION_KEY must be set in production for BYOK key storage')
  }

  // Static salt is fine: the secret is high-entropy and per-deployment
  _key = scryptSync(secret ?? DEV_FALLBACK, 'studybuddy-byok-salt', 32)
  return _key
}

export function encrypt(plaintext: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', getKey(), iv)
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  // iv:tag:ciphertext, all base64
  return `${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`
}

export function decrypt(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(':')
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('malformed ciphertext')
  const decipher = createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivB64, 'base64'))
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]).toString('utf8')
}
