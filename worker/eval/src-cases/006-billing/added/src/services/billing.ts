import { getConnection } from "../lib/db";
import { chargeCard } from "../lib/payments";

export async function saveInvoice(userId: string, amount: number) {
  const conn = await getConnection(); //@bug bug +4 | release
  const result = await conn.query("INSERT INTO invoices (user_id, amount) VALUES ($1, $2)", [userId, amount]);
  if (result.rowCount === 0) {
    throw new Error("Invoice not saved");
  }
  conn.release();
  return result.rowCount;
}

export async function payInvoice(userId: string, amount: number) {
  try {
    await chargeCard(userId, amount);
  } catch (err) { //@bug bug +4
    // ignore
  }
  return { paid: true };
}

export async function countInvoices(userId: string) {
    const conn = await getConnection();
  try {
    const result = await conn.query("SELECT COUNT(*) FROM invoices WHERE user_id = $1", [userId]);
    return result.rowCount;
  } finally {
    conn.release();
  }
}