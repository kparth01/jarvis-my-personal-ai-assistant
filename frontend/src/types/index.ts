export type Role = 'user' | 'assistant' | 'system'

export interface Message {
  role: Role
  content: string
  timestamp: number
  sessionId?: string
}

/** POST /chat response */
export interface ChatResponse {
  role: Role
  reply: string
  topic: string
}

/** One entry of GET /chat-history, and the POST /add-new response */
export interface ChatSummary {
  topic: string
  sessionId: string
}

/** POST /chat-history-messages response */
export interface ChatMessagesResponse {
  topic: string
  sessionId: string
  messages: { role: Role; content: string }[]
}

export type AppScreen = 'boot' | 'hud'

export interface VitalMetric {
  id: string
  label: string
  value: number
  min: number
  max: number
}

export interface Tool {
  id: string
  name: string
  active: boolean
  ping?: string
}
