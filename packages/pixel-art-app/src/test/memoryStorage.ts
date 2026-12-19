/** An in-memory `Storage` for tests that can simulate a full storage area. */
export class MemoryStorage implements Storage {
  /** The stored items, by key. */
  readonly items = new Map<string, string>();
  /** Whether `setItem` throws a `QuotaExceededError`, as when storage is full. */
  failWrites = false;

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new DOMException('full', 'QuotaExceededError');
    this.items.set(key, value);
  }
}
