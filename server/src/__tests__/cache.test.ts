import { describe, it, expect, beforeEach } from 'vitest'
import { FileCache } from '../lib/cache.js'

describe('FileCache', () => {
  let cache: FileCache<string>

  beforeEach(() => {
    cache = new FileCache<string>()
  })

  it('returns undefined for unknown keys', () => {
    expect(cache.get('/foo', 100, 1000)).toBeUndefined()
  })

  it('returns cached value when mtime matches', () => {
    cache.set('/foo', 100, 1000, 'hello')
    expect(cache.get('/foo', 100, 1000)).toBe('hello')
  })

  it('returns undefined when mtime changes', () => {
    cache.set('/foo', 100, 1000, 'hello')
    expect(cache.get('/foo', 100, 2000)).toBeUndefined()
  })

  it('returns undefined when size changes', () => {
    cache.set('/foo', 100, 1000, 'hello')
    expect(cache.get('/foo', 200, 1000)).toBeUndefined()
  })

  it('clears all entries', () => {
    cache.set('/foo', 100, 1000, 'hello')
    cache.clear()
    expect(cache.get('/foo', 100, 1000)).toBeUndefined()
  })
})
