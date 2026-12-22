export type Order = { id: string; userId: string; total: number };

// Returns null when the order does not exist.
export async function findOrder(id: string): Promise<Order | null> {
  return null;
}

export async function query(sql: string, params: unknown[] = []): Promise<unknown[]> {
  return [];
}