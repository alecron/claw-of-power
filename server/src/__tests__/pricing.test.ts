import { describe, it, expect } from 'vitest'
import { calculateCost, normalizeModelName, LOCAL_PRICING } from '../lib/pricing.js'

describe('normalizeModelName', () => {
  it('strips date suffix from model name', () => {
    expect(normalizeModelName('claude-opus-4-5-20251101')).toBe('claude-opus-4-5')
  })

  it('leaves model without date suffix unchanged', () => {
    expect(normalizeModelName('claude-opus-4-6')).toBe('claude-opus-4-6')
  })

  it('handles sonnet with date', () => {
    expect(normalizeModelName('claude-sonnet-4-5-20250929')).toBe('claude-sonnet-4-5')
  })
})

describe('calculateCost', () => {
  it('calculates cost for opus-4-6', () => {
    const cost = calculateCost({
      model: 'claude-opus-4-6',
      inputTokens: 1_000_000,
      outputTokens: 100_000,
      cacheReadTokens: 500_000,
      cacheWriteTokens: 0,
    })
    // 1M × $15/M + 100K × $75/M + 500K × $1.50/M = 15 + 7.5 + 0.75 = 23.25
    expect(cost).toBeCloseTo(23.25, 2)
  })

  it('returns 0 for unknown model', () => {
    const cost = calculateCost({
      model: 'unknown-model',
      inputTokens: 1000,
      outputTokens: 1000,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    })
    expect(cost).toBe(0)
  })

  it('normalizes dated model names for pricing lookup', () => {
    const cost = calculateCost({
      model: 'claude-opus-4-5-20251101',
      inputTokens: 1_000_000,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    })
    // opus-4-5 IS in local table at $15/MTok input
    expect(cost).toBeCloseTo(15, 2)
  })
})
