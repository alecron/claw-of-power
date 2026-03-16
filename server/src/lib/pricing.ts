import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import type { ModelPricing } from './types.js'

export const LOCAL_PRICING: Record<string, ModelPricing> = {
  'claude-opus-4-6':   { input: 15,   output: 75,   cache_read: 1.50,  cache_write: 18.75 },
  'claude-opus-4-5':   { input: 15,   output: 75,   cache_read: 1.50,  cache_write: 18.75 },
  'claude-sonnet-4-5': { input: 3,    output: 15,   cache_read: 0.30,  cache_write: 3.75 },
  'claude-sonnet-4-6': { input: 3,    output: 15,   cache_read: 0.30,  cache_write: 3.75 },
  'claude-haiku-4-5':  { input: 0.80, output: 4,    cache_read: 0.08,  cache_write: 1.0 },
  'claude-opus-4-1':   { input: 15,   output: 75,   cache_read: 1.50,  cache_write: 18.75 },
}

const LITELLM_URL = 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json'
const CACHE_DIR = path.join(os.homedir(), '.cache', 'claw-of-power')
const CACHE_FILE = path.join(CACHE_DIR, 'litellm-prices.json')
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000

let litellmPricing: Record<string, ModelPricing> | null = null

export function normalizeModelName(model: string): string {
  return model.replace(/-\d{8}$/, '')
}

export function calculateCost(params: {
  model: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}): number {
  const normalized = normalizeModelName(params.model)
  const pricing = LOCAL_PRICING[normalized] ?? litellmPricing?.[normalized]
  if (!pricing) return 0

  return (
    (params.inputTokens * pricing.input +
      params.outputTokens * pricing.output +
      params.cacheReadTokens * pricing.cache_read +
      params.cacheWriteTokens * pricing.cache_write) / 1_000_000
  )
}

export async function loadLiteLLMPricing(): Promise<void> {
  try {
    const stat = await fs.stat(CACHE_FILE).catch(() => null)
    if (stat && Date.now() - stat.mtimeMs < CACHE_MAX_AGE_MS) {
      const data = JSON.parse(await fs.readFile(CACHE_FILE, 'utf-8'))
      litellmPricing = parseLiteLLMData(data)
      return
    }

    const response = await fetch(LITELLM_URL)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    await fs.mkdir(CACHE_DIR, { recursive: true })
    await fs.writeFile(CACHE_FILE, JSON.stringify(data))

    litellmPricing = parseLiteLLMData(data)
  } catch (err) {
    console.warn('[pricing] Failed to load LiteLLM pricing, using local table only:', (err as Error).message)
  }
}

function parseLiteLLMData(data: Record<string, any>): Record<string, ModelPricing> {
  const result: Record<string, ModelPricing> = {}
  for (const [key, value] of Object.entries(data)) {
    if (key.startsWith('claude') || key.includes('claude')) {
      const normalized = normalizeModelName(key.replace('anthropic/', '').replace('claude/', ''))
      if (value.input_cost_per_token && value.output_cost_per_token) {
        result[normalized] = {
          input: value.input_cost_per_token * 1_000_000,
          output: value.output_cost_per_token * 1_000_000,
          cache_read: (value.cache_read_input_token_cost ?? value.input_cost_per_token * 0.1) * 1_000_000,
          cache_write: (value.cache_creation_input_token_cost ?? value.input_cost_per_token * 1.25) * 1_000_000,
        }
      }
    }
  }
  return result
}
