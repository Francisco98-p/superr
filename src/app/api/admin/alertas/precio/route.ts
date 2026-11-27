import { isAdmin } from "@/lib/admin";
import { searchAll } from "@/lib/search";
import { marcarNotificada, listarAlertas, supabaseConfigured } from "@/lib/supabase";
import { STORES } from "@/lib/stores";

export const maxDuration = 30;

/** Consulta el precio actual de una alerta y arma el texto del mail. */
export async function POST(request: Request) {
  if (!isAdmin(request)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  if (!supabaseConfigured()) {
    return Response.json({ error: "Supabase no configurado." }, { status: 503 });
  }

  let body: { id?: string; marcar?: boolean };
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
    return Response.json({
      ok: false,
      error: "No se encontró el producto ahora. Probá más tarde.",
      alerta,
    });
  }

  const cheapest = group.offers[0];
  const bajo = cheapest.price < alerta.precio_referencia * 0.98;
  const ahorro = alerta.precio_referencia - cheapest.price;
  const store = STORES[cheapest.store]?.name ?? cheapest.store;
  const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });

  const subject = bajo
    ? `Bajó de precio: ${alerta.product_name}`
    : `Precio actual: ${alerta.product_name}`;
  const bodyText = [
    "Hola,",
    "",
    bajo
      ? `${alerta.product_name} bajó de precio.`
      : `${alerta.product_name} — precio consultado hoy:`,
    "",
    `Antes: ${money.format(alerta.precio_referencia)}`,
    `Ahora: ${money.format(cheapest.price)} en ${store}`,
    bajo ? `Ahorrás: ${money.format(ahorro)}` : "",
    "",
    `Ver en Precios Super San Juan: https://precios-super-sanjuan.vercel.app/?q=${encodeURIComponent(alerta.product_name)}`,
    "",
    "Recibiste este mail porque pediste una alerta de precio.",
  ]
    .filter((l) => l !== undefined)
    .join("\n");

  const gmailUrl =
    "https://mail.google.com/mail/?view=cm&fs=1&to=" +
    encodeURIComponent(alerta.email) +
    "&su=" +
    encodeURIComponent(subject) +
    "&body=" +
    encodeURIComponent(bodyText);

  if (body.marcar && bajo) {
    await marcarNotificada(alerta.id, cheapest.price);
  }

  return Response.json({
    ok: true,
    bajo,
    precio_actual: cheapest.price,
    store,
    ahorro: bajo ? ahorro : 0,
    subject,
    bodyText,
    gmailUrl,
    alerta,
  });
}
