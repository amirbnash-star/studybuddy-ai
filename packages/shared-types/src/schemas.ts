import { z } from 'zod'

export const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
})

export const ChatRequestSchema = z.object({
  messages: z.array(MessageSchema),
  sessionId: z.string().optional(),
})

export const TranscribeResponseSchema = z.object({
  text: z.string(),
})

export const TTSRequestSchema = z.object({
  text: z.string().max(4096),
})

export const CallStateSchema = z.enum(['idle', 'listening', 'thinking', 'speaking'])

export type Message = z.infer<typeof MessageSchema>
export type ChatRequest = z.infer<typeof ChatRequestSchema>
export type TranscribeResponse = z.infer<typeof TranscribeResponseSchema>
export type TTSRequest = z.infer<typeof TTSRequestSchema>
export type CallState = z.infer<typeof CallStateSchema>
