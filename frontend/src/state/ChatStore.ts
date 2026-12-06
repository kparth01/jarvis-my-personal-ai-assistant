import type { Message, ChatSummary } from '../types'
import {
  sendMessage,
  listChats,
  createChat,
  deleteChat,
  getChatMessages,
  resetContext,
} from '../api/client'

export interface ChatStoreHandlers {
  onMessages: (messages: Message[]) => void
  onTyping: (typing: boolean) => void
  onChats: (chats: ChatSummary[], activeId: string | null) => void
}

/**
 * Holds the list of persisted chats and the active one.
 *
 * The backend only accepts /chat for a sessionId that already exists in the
 * database, so a session is always created through /add-new first.
 */
export class ChatStore {
  private chats: ChatSummary[] = []
  private activeId: string | null = null
  private messages: Message[] = []
  private h: ChatStoreHandlers

  constructor(handlers: ChatStoreHandlers) {
    this.h = handlers
  }

  getMessages(): Message[] {
    return this.messages
  }

  getActiveId(): string | null {
    return this.activeId
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  /** Load saved chats, select the first one (or create one if none exist). */
  async init(): Promise<void> {
    this.chats = await listChats()
    if (this.chats.length === 0) {
      const created = await createChat()
      this.chats = [created]
    }
    await this.select(this.chats[0].sessionId)
  }

  async refreshChats(): Promise<void> {
    this.chats = await listChats()
    this.emitChats()
  }

  async select(sessionId: string): Promise<void> {
    this.activeId = sessionId
    this.emitChats()

    // LLM context lives in memory on the server; start clean for this chat.
    await resetContext().catch(() => undefined)

    const data = await getChatMessages(sessionId)
    if (this.activeId !== sessionId) return // user switched again meanwhile

    this.messages = data.messages.map((m) => ({
      role: m.role,
      content: m.content,
      timestamp: Date.now(),
      sessionId,
    }))
    this.h.onMessages(this.messages)
  }

  async newChat(): Promise<void> {
    const created = await createChat()
    this.chats = [...this.chats, created]
    await this.select(created.sessionId)
  }

  async remove(sessionId: string): Promise<void> {
    await deleteChat(sessionId)
    this.chats = this.chats.filter((c) => c.sessionId !== sessionId)

    if (this.activeId !== sessionId) {
      this.emitChats()
      return
    }

    if (this.chats.length === 0) {
      const created = await createChat()
      this.chats = [created]
    }
    await this.select(this.chats[0].sessionId)
  }

  // ── Messaging ─────────────────────────────────────────────────────────────

  async send(text: string): Promise<void> {
    try {
      if (!this.activeId) await this.init()
    } catch (err) {
      this.pushLocal('assistant', `System error: ${this.errText(err)}`)
      return
    }

    const sessionId = this.activeId!
    const userMsg: Message = {
      role: 'user',
      content: text,
      timestamp: Date.now(),
      sessionId,
    }
    this.messages = [...this.messages, userMsg]
    this.h.onMessages(this.messages)
    this.h.onTyping(true)

    let reply: Message
    try {
      const res = await sendMessage(userMsg)
      reply = { role: 'assistant', content: res.reply, timestamp: Date.now(), sessionId }

      // /chat returns the (possibly auto-generated) topic for this session
      this.chats = this.chats.map((c) =>
        c.sessionId === sessionId ? { ...c, topic: res.topic ?? c.topic } : c
      )
      this.emitChats()
    } catch (err) {
      reply = {
        role: 'assistant',
        content: `System error: ${this.errText(err)}`,
        timestamp: Date.now(),
        sessionId,
      }
    } finally {
      this.h.onTyping(false)
    }

    // Only show the reply if the user is still looking at the same chat;
    // otherwise it is already persisted and loads when they switch back.
    if (this.activeId === sessionId) {
      this.messages = [...this.messages, reply]
      this.h.onMessages(this.messages)
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private pushLocal(role: 'user' | 'assistant', content: string): void {
    this.messages = [...this.messages, { role, content, timestamp: Date.now() }]
    this.h.onMessages(this.messages)
  }

  private emitChats(): void {
    this.h.onChats(this.chats, this.activeId)
  }

  private errText(err: unknown): string {
    return err instanceof Error ? err.message : 'Unknown error'
  }
}
