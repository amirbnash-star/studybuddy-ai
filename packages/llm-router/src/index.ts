// LLM Router — stub for Phase 0.
// Phase 1 will implement full provider adapters (Anthropic, OpenAI, Google, OpenRouter, Ollama)
// and the BYOK routing logic described in CLAUDE.md §4.

export type Provider = 'anthropic' | 'openai' | 'google' | 'openrouter' | 'ollama'

export interface RouterConfig {
  provider: Provider
  model: string
  apiKey: string
}

// Placeholder — real implementation in Phase 1
export function createRouter(_config: RouterConfig) {
  throw new Error('LLMRouter not yet implemented — use Next.js API routes directly in Phase 0')
}
