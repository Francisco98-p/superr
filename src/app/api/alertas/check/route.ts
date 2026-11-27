import type { NextRequest } from "next/server";
import { searchAll } from "@/lib/search";
import { listarAlertasActivas, marcarNotificada, supabaseConfigured } from "@/lib/supabase";
import { STORES } from "@/lib/stores";

export const maxDuration = 60;

/**
 * Cron: revisa alertas activas y manda email si el precio bajó.
 * Protegido con CRON_SECRET (Vercel Cron lo manda en Authorization).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }

  if (!supabaseConfigured()) {
    return Response.json({ error: "Supabase no configurado." }, { status: 503 });
  }

  const alertas = await listarAlertasActivas(40);
  const avisados: { email: string; ean: string; antes: number; ahora: number }[] = [];
  const errores: string[] = [];

  for (const a of alertas) {
    try {
      // Buscamos por el nombre guardado y matcheamos el mismo EAN
      const data = await searchAll(a.product_name.slice(0, 60));
      const group = data.comparisons.find((c) => c.ean === a.ean);
      if (!group || !group.offers.length) continue;

      const cheapest = group.offers[0];
      // Solo avisamos si bajó al menos 2% (evita ruido por redondeos)
      if (cheapest.price >= a.precio_referencia * 0.98) continue;

      const enviado = await sendEmail({
        to: a.email,
        product: a.product_name,
        before: a.precio_referencia,
        after: cheapest.price,
        store: STORES[cheapest.store]?.name ?? cheapest.store,
        url: "https://precios-super-sanjuan.vercel.app/",
      });

      if (enviado) {
        await marcarNotificada(a.id, cheapest.price);
        avisados.push({ email: a.email, ean: a.ean, antes: a.precio_referencia, ahora: cheapest.price });
      } else {
        errores.push(`email no enviado: ${a.ean}`);
      }
    } catch (e) {
      errores.push(`${a.ean}: ${e instanceof Error ? e.message : "error"}`);
    }
  }

  return Response.json({ checked: alertas.length, avisados: avisados.length, detalle: avisados, errores });
}

async function sendEmail(opts: {
  to: string;
  product: string;
  before: number;
  after: number;
  store: string;
  url: string;
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? "Precios Super San Juan <onboarding@resend.dev>";
  if (!key) {
    console.warn("[alertas] RESEND_API_KEY no configurada; no se envió email a", opts.to);
    return false;
  }

  const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });
  const ahorro = opts.before - opts.after;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [opts.to],
      subject: `Bajó de precio: ${opts.product}`,
      html: `
        <p>Hola,</p>
        <p><strong>${opts.product}</strong> bajó de precio.</p>
        <ul>
          <li>Antes: ${money.format(opts.before)}</li>
          <li>Ahora: <strong>${money.format(opts.after)}</strong> en ${opts.store}</li>
          <li>Ahorrás: ${money.format(ahorro)}</li>
        </ul>
        <p><a href="${opts.url}">Ver en Precios Super San Juan</a></p>
        <p style="color:#666;font-size:12px">Recibiste este mail porque pediste una alerta de precio.</p>
      `,
    }),
  });

  if (!res.ok) {
    console.error("[alertas] Resend error", await res.text());
    return false;
  }
  return true;
}
