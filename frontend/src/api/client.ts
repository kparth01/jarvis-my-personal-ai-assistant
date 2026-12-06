import type {
  Message,
  ChatResponse,
  ChatSummary,
  ChatMessagesResponse,
} from '../types'

const BASE_URL = '/api'  // proxied to localhost:8000 via vite.config.ts

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, init)
  if (!res.ok) {
    throw new Error(`Backend error: ${res.status} ${res.statusText}`)
  }
  return (await res.json()) as T
}

function jsonPost(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

// GET /health
export async function checkHealth(): Promise<boolean> {
  try {
    const data = await request<{ status: string }>('/health')
    return data.status === 'ok'
  } catch {
    return false
  }
}

// GET /chat-history
export async function listChats(): Promise<ChatSummary[]> {
  const data = await request<{ history: ChatSummary[] }>('/chat-history')
  return data.history ?? []
}

// POST /add-new
export async function createChat(): Promise<ChatSummary> {
  return request<ChatSummary>('/add-new', { method: 'POST' })
}

// POST /delete-chat
export async function deleteChat(sessionId: string): Promise<void> {
  await request<{ deleted: boolean }>('/delete-chat', jsonPost({ chat_id: sessionId }))
}

// POST /chat-history-messages
export async function getChatMessages(sessionId: string): Promise<ChatMessagesResponse> {
  return request<ChatMessagesResponse>(
    '/chat-history-messages',
    jsonPost({ role: 'user', content: '', sessionId })
  )
}

// POST /chat  (sessionId must belong to a chat created via /add-new)
export async function sendMessage(message: Message): Promise<ChatResponse> {
  return request<ChatResponse>('/chat', jsonPost(message))
}

// DELETE /context
export async function resetContext(): Promise<void> {
  await request<{ status: string }>('/context', { method: 'DELETE' })
}

// POST /audio  (multipart: `audio` file part + `session_id` form field)
export async function sendVoiceAudio(sessionId: string, audioBlob: Blob): Promise<Blob> {
  const formData = new FormData()
  formData.append('session_id', sessionId)
  formData.append('audio', audioBlob, 'recording.wav')

  const res = await fetch(`${BASE_URL}/audio`, {
    method: 'POST',
    body: formData,
  })

  if (!res.ok) {
    throw new Error(`Backend error: ${res.status} ${res.statusText}`)
  }

  return await res.blob()
}
