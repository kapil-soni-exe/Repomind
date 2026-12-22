export type Connection = {
  query(sql: string, params?: unknown[]): Promise<{ rowCount: number }>;
  release(): void;
};

// Every connection must be released, otherwise the pool runs out.
export async function getConnection(): Promise<Connection> {
  throw new Error("not implemented");
}