/** Clave del panel admin: ADMIN_SECRET o, si no hay, CRON_SECRET. */
export function adminSecret(): string | null {
  return process.env.ADMIN_SECRET || process.env.CRON_SECRET || null;
}

export function isAdmin(request: Request): boolean {
  const expected = adminSecret();
  if (!expected) return false;
  const auth = request.headers.get("authorization");
  if (auth === `Bearer ${expected}`) return true;
  const key = new URL(request.url).searchParams.get("key");
  return key === expected;
}
