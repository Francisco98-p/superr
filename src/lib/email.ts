import nodemailer from "nodemailer";

const money = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2,
});

export type PriceMail = {
  to: string;
  product: string;
  before: number;
  after: number;
  store: string;
  url: string;
  /** Si false, igual manda el mail (aviso manual desde admin). */
  requireDrop?: boolean;
};

function htmlBody(opts: PriceMail, bajo: boolean): string {
  const ahorro = opts.before - opts.after;
  return `
    <p>Hola,</p>
    <p><strong>${opts.product}</strong> ${bajo ? "bajó de precio." : "— precio consultado:"}</p>
    <ul>
      <li>Antes: ${money.format(opts.before)}</li>
      <li>Ahora: <strong>${money.format(opts.after)}</strong> en ${opts.store}</li>
      ${bajo ? `<li>Ahorrás: ${money.format(ahorro)}</li>` : ""}
    </ul>
    <p><a href="${opts.url}">Ver en Precios Super San Juan</a></p>
    <p style="color:#666;font-size:12px">Recibiste este mail porque pediste una alerta de precio.</p>
  `;
}

/** Preferí Gmail (tu mail personal) si está configurado; si no, Resend. */
export async function sendPriceAlert(opts: PriceMail): Promise<{ ok: boolean; via?: string; error?: string }> {
  const bajo = opts.after < opts.before * 0.98;
  if (opts.requireDrop !== false && !bajo) {
    return { ok: false, error: "El precio no bajó lo suficiente." };
  }

  const subject = bajo ? `Bajó de precio: ${opts.product}` : `Precio actual: ${opts.product}`;
  const html = htmlBody(opts, bajo);

  const gmailUser = process.env.GMAIL_USER?.trim();
  // Google muestra la clave con espacios; SMTP la pide sin espacios.
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (gmailUser && gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: gmailUser, pass: gmailPass },
      });
      await transporter.sendMail({
        from: `Precios Super San Juan <${gmailUser}>`,
        to: opts.to,
        subject,
        html,
      });
      return { ok: true, via: "gmail" };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Error Gmail" };
    }
  }

  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? "Precios Super San Juan <onboarding@resend.dev>";
  if (!key) {
    return {
      ok: false,
      error: "Configurá GMAIL_USER + GMAIL_APP_PASSWORD (recomendado) o RESEND_API_KEY.",
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [opts.to], subject, html }),
  });
  if (!res.ok) {
    return { ok: false, error: await res.text() };
  }
  return { ok: true, via: "resend" };
}
