const ATTEMPTS = 4

/** A single dropped request would otherwise cost the whole chunk, or the whole publishing. */
export async function persistently<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt < ATTEMPTS; attempt++) {
    try {
      return await run()
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 2000 * 2 ** attempt))
    }
  }
  return run()
}
