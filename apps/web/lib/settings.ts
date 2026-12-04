import { getDb } from './db'
import { encrypt, decrypt } from './crypto'

export type Provider = 'hosted' | 'anthropic' | 'openai'
export type Persona = 'supervisor' | 'coach' | 'peer'

export interface UserSettings {
  provider: Provider
  model: string
  /** Decrypted API key — empty string when none stored or provider is 'hosted'. */
  apiKey: string
  persona: Persona
}

const DEFAULT: UserSettings = {
  provider: 'hosted',
  model: '',
  apiKey: '',
  persona: 'coach',
}

interface Row {
  provider: string
  encrypted_key: string
  model: string
  persona: string
}

export function getSettings(userId: string): UserSettings {
  const row = getDb()
    .prepare(
      'SELECT provider, encrypted_key, model, persona FROM user_settings WHERE user_id = ?',
    )
    .get(userId) as Row | undefined

  if (!row) return { ...DEFAULT }

  let apiKey = ''
  if (row.encrypted_key) {
    try {
      apiKey = decrypt(row.encrypted_key)
    } catch {
      // Corrupt / key rotated — treat as no key
      apiKey = ''
    }
  }

  return {
    provider: (row.provider as Provider) ?? 'hosted',
    model: row.model ?? '',
    apiKey,
    persona: (row.persona as Persona) ?? 'coach',
  }
}

export function setSettings(
  userId: string,
  input: { provider: Provider; model: string; apiKey: string; persona: Persona },
): void {
  // Empty apiKey means "keep existing" unless switching to hosted
  let encrypted = ''
  if (input.provider !== 'hosted') {
    if (input.apiKey) {
      encrypted = encrypt(input.apiKey)
    } else {
      const existing = getDb()
        .prepare('SELECT encrypted_key FROM user_settings WHERE user_id = ?')
        .get(userId) as { encrypted_key: string } | undefined
      encrypted = existing?.encrypted_key ?? ''
    }
  }

  getDb()
    .prepare(`
      INSERT INTO user_settings (user_id, provider, encrypted_key, model, persona, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET
        provider = excluded.provider,
        encrypted_key = excluded.encrypted_key,
        model = excluded.model,
        persona = excluded.persona,
        updated_at = excluded.updated_at
    `)
    .run(
      userId,
      input.provider,
      encrypted,
      input.model,
      input.persona,
      new Date().toISOString(),
    )
}
