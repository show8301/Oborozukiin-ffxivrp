// Diagnostic-only adapter. Does not change SQL, cache results or log bound values.
export function profileDatabase(database: D1Database) {
  const calls: { method: string; statements: number; elapsedMs: number; rowsRead: number | null; rowsWritten: number | null }[] = [];
  const originals = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  async function measure<T>(method: string, statements: number, execute: () => Promise<T>) {
    const start = Date.now();
    let result: T;
    try { result = await execute(); }
    catch (error) {
      calls.push({ method, statements, elapsedMs: Date.now() - start, rowsRead: null, rowsWritten: null });
      throw error;
    }
    const results: unknown[] = method === "batch" && Array.isArray(result) ? result : [result];
    let rowsRead: number | null = 0, rowsWritten: number | null = 0;
    for (const value of results) {
      if (value && typeof value === "object" && "meta" in value) {
        const meta = value.meta as D1Meta;
        rowsRead += meta.rows_read;
        rowsWritten += meta.rows_written;
      } else { rowsRead = null; rowsWritten = null; break; }
    }
    calls.push({ method, statements, elapsedMs: Date.now() - start, rowsRead, rowsWritten });
    return result;
  }
  function statement(original: D1PreparedStatement): D1PreparedStatement {
    const wrapped = new Proxy(original, { get(target, property) {
      if (property === "bind") return (...args: unknown[]) => statement(target.bind(...args));
      if (property === "first") return (column?: string) => measure("first", 1, () => column === undefined ? target.first() : target.first(column));
      if (property === "all") return () => measure("all", 1, () => target.all());
      if (property === "run") return () => measure("run", 1, () => target.run());
      if (property === "raw") return (options?: { columnNames?: boolean }) => measure("raw", 1, () => options?.columnNames ? target.raw({ columnNames: true }) : target.raw());
      return Reflect.get(target, property);
    } });
    originals.set(wrapped, original);
    return wrapped;
  }
  const db = new Proxy(database, { get(target, property) {
    if (property === "prepare") return (query: string) => statement(target.prepare(query));
    if (property === "batch") return (statements: D1PreparedStatement[]) => measure("batch", statements.length,
      () => target.batch(statements.map(value => originals.get(value) ?? value)));
    const value: unknown = Reflect.get(target, property);
    return typeof value === "function" ? value.bind(target) : value;
  } });
  return { db, calls };
}
