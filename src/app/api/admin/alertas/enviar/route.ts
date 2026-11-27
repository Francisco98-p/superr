import { isAdmin } from "@/lib/admin";
import { sendPriceAlert } from "@/lib/email";
import { searchAll } from "@/lib/search";
import { listarAlertas, marcarNotificada, supabaseConfigured } from "@/lib/supabase";
import { STORES } from "@/lib/stores";

export const maxDuration = 30;

/** Envía el aviso directo (Gmail o Resend), sin abrir el cliente de correo. */
export async function POST(request: Request) {
  if (!isAdmin(request)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  if (!supabaseConfigured()) {
    return Response.json({ error: "Supabase no configurado." }, { status: 503 });
  }

  let body: { id?: string; forzar?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }
  if (!body.id) return Response.json({ error: "Falta id." }, { status: 400 });

  const alerta = (await listarAlertas(200)).find((a) => a.id === body.id);
  if (!alerta) return Response.json({ error: "Alerta no encontrada." }, { status: 404 });

  const data = await searchAll(alerta.product_name.slice(0, 60));
  const group = data.comparisons.find((c) => c.ean === alerta.ean);
  if (!group?.offers.length) {
    return Response.json({ error: "No se encontró el producto ahora." }, { status: 404 });
  }

  const cheapest = group.offers[0];
  const store = STORES[cheapest.store]?.name ?? cheapest.store;
  const sent = await sendPriceAlert({
    to: alerta.email,
    product: alerta.product_name,
    before: Number(alerta.precio_referencia),
    after: cheapest.price,
    store,
    url: `https://precios-super-sanjuan.vercel.app/?q=${encodeURIComponent(alerta.product_name)}`,
    // Desde admin podés forzar el envío aunque no haya bajado (para probar)
    requireDrop: body.forzar ? false : true,
  });

  if (!sent.ok) {
    return Response.json({ error: sent.error ?? "No se pudo enviar." }, { status: 400 });
  }

  await marcarNotificada(alerta.id, cheapest.price);
  return Response.json({
    ok: true,
    via: sent.via,
    precio_actual: cheapest.price,
    store,
    email: alerta.email,
  });
}
