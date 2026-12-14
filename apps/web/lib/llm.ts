import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import type { Provider } from './settings'

export interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface ChatArgs {
  provider: Provider
  /** User's BYOK key. Ignored for 'hosted'. */
  apiKey: string
  model: string
  system: string
  messages: Message[]
  /** Optional screen-share frame as a data URL — attached to the last user turn. */
  image?: string
  /** Called when the hosted provider fails before producing any text. */
  onHostedFailure?: () => void
}

/** Splits "data:image/jpeg;base64,XXXX" into media type + raw base64. */
function parseDataUrl(dataUrl: string): { mediaType: string; data: string } | null {
  const m = /^data:(image\/[a-zA-Z]+);base64,(.+)$/.exec(dataUrl)
  if (!m) return null
  return { mediaType: m[1], data: m[2] }
}

function lastUserIndex(messages: Message[]): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') return i
  }
  return -1
}

// Hosted defaults (billed to us). BYOK overrides model via settings.
const HOSTED_MODEL = process.env.STUDYBUDDY_MODEL ?? 'claude-sonnet-4-6'
const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-4-6'
const DEFAULT_OPENAI_MODEL = 'gpt-4o'

/** Returns a ReadableStream of plain-text chunks for the conversational path. */
export function streamChat(args: ChatArgs): ReadableStream<Uint8Array> {
  const enc = new TextEncoder()

  const parsedImage = args.image ? parseDataUrl(args.image) : null
  const imgIdx = parsedImage ? lastUserIndex(args.messages) : -1

  if (args.provider === 'openai') {
    const client = new OpenAI({ apiKey: args.apiKey })

    const oaMessages: OpenAI.Chat.ChatCompletionMessageParam[] = args.messages.map(
      (m, i) => {
        if (i === imgIdx && parsedImage && args.image) {
          return {
            role: 'user',
            content: [
              { type: 'text', text: m.content },
              { type: 'image_url', image_url: { url: args.image } },
            ],
          }
        }
        return { role: m.role, content: m.content }
      },
    )

    return new ReadableStream({
      async start(controller) {
        try {
          const stream = await client.chat.completions.create({
            model: args.model || DEFAULT_OPENAI_MODEL,
            max_tokens: 1024,
            stream: true,
            messages: [{ role: 'system', content: args.system }, ...oaMessages],
          })
          for await (const chunk of stream) {
            const text = chunk.choices[0]?.delta?.content
            if (text) controller.enqueue(enc.encode(text))
          }
          controller.close()
        } catch (err) {
          controller.error(err instanceof Error ? err : new Error(String(err)))
        }
      },
    })
  }

  // 'anthropic' (BYOK) or 'hosted' (our key)
  const apiKey = args.provider === 'anthropic' ? args.apiKey : process.env.ANTHROPIC_API_KEY
  const model =
    args.provider === 'anthropic'
      ? args.model || DEFAULT_ANTHROPIC_MODEL
      : HOSTED_MODEL
  const client = new Anthropic({ apiKey })

  const antMessages: Anthropic.MessageParam[] = args.messages.map((m, i) => {
    if (i === imgIdx && parsedImage) {
      return {
        role: m.role,
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: parsedImage.mediaType as
                | 'image/jpeg'
                | 'image/png'
                | 'image/gif'
                | 'image/webp',
              data: parsedImage.data,
            },
          },
          { type: 'text', text: m.content },
        ],
      }
    }
    return { role: m.role, content: m.content }
  })

  return new ReadableStream({
    async start(controller) {
      let gotText = false
      try {
        const stream = client.messages.stream({
          model,
          max_tokens: 1024,
          system: args.system,
          messages: antMessages,
        })
        for await (const event of stream) {
          if (
            event.type === 'content_block_delta' &&
            event.delta.type === 'text_delta'
          ) {
            // Set first: enqueue throws if the student disconnected, and that
            // reply was still billed, so it must not be refunded
            gotText = true
            controller.enqueue(enc.encode(event.delta.text))
          }
        }
        controller.close()
      } catch (err) {
        if (!gotText && args.provider === 'hosted') args.onHostedFailure?.()
        controller.error(err instanceof Error ? err : new Error(String(err)))
      }
    },
  })
}
