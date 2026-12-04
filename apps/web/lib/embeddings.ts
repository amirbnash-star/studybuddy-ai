import OpenAI from 'openai'

const MODEL = 'text-embedding-3-small'

export function embeddingsAvailable(): boolean {
  return !!process.env.OPENAI_API_KEY
}

/**
 * Embeds a batch of texts. Returns null when no OPENAI_API_KEY is set —
 * callers fall back to keyword retrieval (keeps the zero-setup promise).
 */
export async function embed(texts: string[]): Promise<number[][] | null> {
  if (!process.env.OPENAI_API_KEY || texts.length === 0) return null
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  const res = await client.embeddings.create({ model: MODEL, input: texts })
  return res.data.map((d) => d.embedding)
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  if (na === 0 || nb === 0) return 0
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}
