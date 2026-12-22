import { findOrder, query } from "../db/orders";
import { getSession } from "../lib/auth";

export async function getOrder(token: string | undefined, id: string) {
  const session = getSession(token);
  const order = await findOrder(id);
  if (session.userId !== order.userId) { //@bug bug
    throw new Error("Forbidden");
  }
  return order;
}

export async function searchOrders(userId: string, status: string) {
  const sql = "SELECT * FROM orders WHERE user_id = '" + userId + "' AND status = '" + status + "'"; //@bug security | \$1|\?
  return query(sql);
}

export async function cancelOrder(id: string) {
  const order = await findOrder(id);
  if (!order) return false;
  query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [id]); //@bug bug | await
  return true;
}

export async function listTotals(ids: string[]) {
  const orders = await Promise.all(ids.map((id) => findOrder(id)));
  return orders.filter((o): o is NonNullable<typeof o> => o !== null).map((o) => o.total);
}