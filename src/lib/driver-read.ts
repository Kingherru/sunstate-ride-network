/** Data API pages are read explicitly so long earnings histories are never silently truncated. */
export async function readDriverPages<T>(page: (from: number, to: number) => Promise<T[]>): Promise<T[]> {
  const rows: T[] = [], size = 500;
  for (let from = 0; ; from += size) {
    const next = await page(from, from + size - 1);
    rows.push(...next);
    if (next.length < size) return rows;
  }
}