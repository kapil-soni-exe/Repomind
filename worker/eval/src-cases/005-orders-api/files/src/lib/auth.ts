export type Session = { userId: string; role: "user" | "admin" };

// Returns null when the request is not logged in.
export function getSession(token: string | undefined): Session | null {
  return null;
}