import { isAdmin } from "@/lib/admin";
import { listarAlertas, setAlertaActiva, supabaseConfigured } from "@/lib/supabase";

export async function GET(request: Request) {
  if (!isAdmin(request)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  if (!supabaseConfigured()) {
    return Response.json({ error: "Supabase no configurado." }, { status: 503 });
  }
  const alertas = await listarAlertas(200);
  return Response.json({ alertas }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  if (!isAdmin(request)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  let body: { id?: string; activa?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }
  if (!body.id || typeof body.activa !== "boolean") {
    return Response.json({ error: "Faltan id o activa." }, { status: 400 });
  }
  await setAlertaActiva(body.id, body.activa);
  return Response.json({ ok: true });
}
