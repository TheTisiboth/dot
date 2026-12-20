import type { Ollama } from 'ollama'
import { type BotConfig } from '#config/env'
import { withTimeout } from '#shared/async'
import { log } from '#shared/logger'

// Generous: a cold model on the Pi's CPU takes over a minute; past this the template goes out instead
export const LLM_TIMEOUT_MS = 5 * 60_000

export type LlmClient = Pick<Ollama, 'chat' | 'list'>

/** One line per paragraph, exactly one empty line between them. */
const normalizeWhitespace = (message: string): string =>
  message
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .join('\n\n')

/** Writes while `enabled()` says so and there is a client (none in tests); otherwise `write` answers null. */
export const llmWriter = ({ model }: Pick<BotConfig['ollama'], 'model'>, client: LlmClient | null, enabled: () => boolean) => ({
  enabled: () => client !== null && enabled(),

  /** Health probe: lists the models. */
  async ping(): Promise<void> {
    if (!client) throw new Error('Ollama not configured')
    await client.list()
  },

  /** The generated plain text, or null on any failure (the caller falls back to its template). */
  async write(label: string, prompt: string): Promise<string | null> {
    if (!client || !enabled()) return null

    try {
      const response = await withTimeout(client.chat({
        model,
        messages: [{ role: 'user', content: prompt }],
        options: {
          temperature: 0.6, // Randomness (0=deterministic, 1=creative)
          num_predict: 150, // Max tokens to generate
          num_ctx: 2048, // Context window: prompts ~90 tokens; a smaller KV cache keeps the Pi's RAM free
          num_thread: 4, // CPU threads for generation
          frequency_penalty: 0.8, // Reduce repetition based on token frequency
          presence_penalty: 0.2 // Encourage topic diversity
        }
      }), LLM_TIMEOUT_MS, `Ollama did not answer within ${LLM_TIMEOUT_MS / 60_000} min`)

      const message = normalizeWhitespace(response.message.content ?? '')
      if (!message) throw new Error('Empty response from Ollama')

      log.messageGen(`${label} generated (${message.length} chars) using ${model}`)
      return message
    } catch (error) {
      log.error(`Generating ${label}`, error)
      log.messageGen(`Falling back to ${label} template`)
      return null
    }
  }
})
