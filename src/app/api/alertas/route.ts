import type { NextRequest } from "next/server";
import { fromOwnSite, tooManyRequests } from "@/lib/guard";
import { crearAlerta, supabaseConfigured } from "@/lib/supabase";

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EAN_OK = /^\d{8,14}$/;

export async function POST(request: NextRequest) {
  if (!supabaseConfigured()) {
    return Response.json(
      { error: "Las alertas todavía no están habilitadas. Probá más tarde." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!fromOwnSite(request)) {
    return Response.json({ error: "Origen no permitido." }, { status: 403 });
  }

  if (tooManyRequests(request, "alertas", 10, 60_000)) {
    return Response.json(
      { error: "Hiciste muchas alertas seguidas. Esperá un minuto." },
      { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const b = body as Record<string, unknown>;
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const ean = typeof b.ean === "string" ? b.ean.replace(/\D/g, "") : "";
  const product_name = typeof b.product_name === "string" ? b.product_name.trim().slice(0, 200) : "";
  const image = typeof b.image === "string" ? b.image.slice(0, 500) : null;
  const precio_referencia = typeof b.precio_referencia === "number" ? b.precio_referencia : Number(b.precio_referencia);
  const store_referencia = typeof b.store_referencia === "string" ? b.store_referencia.slice(0, 40) : null;

  if (!EMAIL_OK.test(email) || email.length > 120) {
    return Response.json({ error: "Ingresá un email válido." }, { status: 400 });
  }
  if (!EAN_OK.test(ean)) {
    return Response.json({ error: "Este producto no tiene código de barras para alertar." }, { status: 400 });
  }
  if (!product_name || !Number.isFinite(precio_referencia) || precio_referencia <= 0) {
    return Response.json({ error: "Faltan datos del producto." }, { status: 400 });
  }

  const result = await crearAlerta({
    email,
    ean,
    product_name,
    image,
    precio_referencia,
    store_referencia,
  });

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status, headers: { "Cache-Control": "no-store" } });
  }

  return Response.json(
    { ok: true, message: "Listo. Te avisamos por email cuando baje el precio." },
    { headers: { "Cache-Control": "no-store" } },
  );
}
