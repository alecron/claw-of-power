export class FileCache<T> {
  private store = new Map<string, { size: number; mtimeMs: number; data: T }>()

  get(filePath: string, size: number, mtimeMs: number): T | undefined {
    const entry = this.store.get(filePath)
    if (!entry) return undefined
    if (entry.size !== size || entry.mtimeMs !== mtimeMs) {
      this.store.delete(filePath)
      return undefined
    }
    return entry.data
  }

  set(filePath: string, size: number, mtimeMs: number, data: T): void {
    this.store.set(filePath, { size, mtimeMs, data })
  }

  clear(): void {
    this.store.clear()
  }

  get size(): number {
    return this.store.size
  }
}
