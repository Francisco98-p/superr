/** Cliente mínimo de Supabase (REST) sin SDK. */

const URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export type Alerta = {
  id: string;
  email: string;
  ean: string;
  product_name: string;
  image: string | null;
  precio_referencia: number;
  store_referencia: string | null;
  activa: boolean;
  last_notified_at: string | null;
  last_price: number | null;
  created_at: string;
};

export function supabaseConfigured(): boolean {
  return Boolean(URL && SERVICE_KEY);
}

async function rest<T>(
  path: string,
  init: RequestInit & { prefer?: string } = {},
): Promise<{ ok: boolean; status: number; data: T | null; error: string | null }> {
  if (!URL || !SERVICE_KEY) {
    return { ok: false, status: 500, data: null, error: "Supabase no está configurado." };
  }
  const headers = new Headers(init.headers);
  headers.set("apikey", SERVICE_KEY);
  headers.set("Authorization", `Bearer ${SERVICE_KEY}`);
  headers.set("Content-Type", "application/json");
  if (init.prefer) headers.set("Prefer", init.prefer);

  try {
    const res = await fetch(`${URL}/rest/v1/${path}`, { ...init, headers, cache: "no-store" });
    const text = await res.text();
    let data: T | null = null;
    if (text) {
      try {
        data = JSON.parse(text) as T;
      } catch {
        data = null;
      }
    }
    if (!res.ok) {
      const err =
        data && typeof data === "object" && data !== null && "message" in data
          ? String((data as { message: unknown }).message)
          : text || res.statusText;
      return { ok: false, status: res.status, data: null, error: err };
    }
    return { ok: true, status: res.status, data, error: null };
  } catch {
    return { ok: false, status: 0, data: null, error: "No se pudo conectar con Supabase." };
  }
}

export async function crearAlerta(input: {
  email: string;
  ean: string;
  product_name: string;
  image: string | null;
  precio_referencia: number;
  store_referencia: string | null;
}): Promise<{ ok: true; alerta: Alerta } | { ok: false; error: string; status: number }> {
  const r = await rest<Alerta[]>("alertas", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      ean: input.ean,
      product_name: input.product_name,
      image: input.image,
      precio_referencia: input.precio_referencia,
      store_referencia: input.store_referencia,
      activa: true,
    }),
  });
  if (!r.ok) {
    // Unique violation = ya tiene esa alerta activa
    if (
      r.status === 409 ||
      (r.error ?? "").includes("23505") ||
      (r.error ?? "").toLowerCase().includes("duplicate")
    ) {
      return { ok: false, error: "Ya tenés una alerta activa para este producto con ese email.", status: 409 };
    }
    return { ok: false, error: r.error ?? "No se pudo guardar la alerta.", status: r.status || 500 };
  }
  const alerta = Array.isArray(r.data) ? r.data[0] : null;
  if (!alerta) return { ok: false, error: "No se pudo guardar la alerta.", status: 500 };
  return { ok: true, alerta };
}

export async function listarAlertasActivas(limit = 100): Promise<Alerta[]> {
  const r = await rest<Alerta[]>(
    `alertas?activa=eq.true&order=created_at.asc&limit=${limit}`,
    { method: "GET" },
  );
  return r.ok && Array.isArray(r.data) ? r.data : [];
}

/** Todas las alertas (activas primero), para el panel de admin. */
export async function listarAlertas(limit = 200): Promise<Alerta[]> {
  const r = await rest<Alerta[]>(
    `alertas?order=activa.desc,created_at.desc&limit=${limit}`,
    { method: "GET" },
  );
  return r.ok && Array.isArray(r.data) ? r.data : [];
}

export async function marcarNotificada(id: string, precio: number): Promise<void> {
  await rest(`alertas?id=eq.${id}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: JSON.stringify({
      last_notified_at: new Date().toISOString(),
      last_price: precio,
      // Si bajó, actualizamos la referencia para no spamear con el mismo precio
      precio_referencia: precio,
    }),
  });
}

export async function setAlertaActiva(id: string, activa: boolean): Promise<void> {
  await rest(`alertas?id=eq.${id}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: JSON.stringify({ activa }),
  });
}
