/** localStorage that survives private windows and blocked storage by quietly doing nothing. */
export function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
    return true;
  } catch {
    return false;
  }
}
