"use client";

import { useCallback, useEffect, useState } from "react";
import type { Alerta } from "@/lib/supabase";

const KEY_STORAGE = "pssj-admin-key";

const money = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2,
});

type PrecioInfo = {
  bajo: boolean;
  precio_actual: number;
  store: string;
  ahorro: number;
  gmailUrl: string;
};

export default function AdminAlertas() {
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [precios, setPrecios] = useState<Record<string, PrecioInfo | { error: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const k = sessionStorage.getItem(KEY_STORAGE);
      if (k) {
        setKey(k);
        setAuthed(true);
      }
    } catch {}
  }, []);

  const cargar = useCallback(async (secret: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/alertas", {
        headers: { Authorization: `Bearer ${secret}` },
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? "No se pudo cargar.");
        setAuthed(false);
        return;
      }
      setAlertas(body.alertas as Alerta[]);
      setAuthed(true);
      try {
        sessionStorage.setItem(KEY_STORAGE, secret);
      } catch {}
    } catch {
      setError("No se pudo conectar.");
      setAuthed(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed && key) void cargar(key);
  }, [authed, key, cargar]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    await cargar(key.trim());
  }

  async function revisar(id: string) {
    setBusyId(id);
    setError("");
    try {
      const res = await fetch("/api/admin/alertas/precio", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        setPrecios((p) => ({ ...p, [id]: { error: body?.error ?? "Error al consultar." } }));
        return;
      }
      setPrecios((p) => ({
        ...p,
        [id]: {
          bajo: body.bajo,
          precio_actual: body.precio_actual,
          store: body.store,
          ahorro: body.ahorro,
          gmailUrl: body.gmailUrl,
        },
      }));
    } catch {
      setPrecios((p) => ({ ...p, [id]: { error: "No se pudo consultar." } }));
    } finally {
      setBusyId(null);
    }
  }

  async function enviarConGmail(id: string) {
    const info = precios[id];
    if (!info || "error" in info) {
      await revisar(id);
      return;
    }
    window.open(info.gmailUrl, "_blank", "noopener,noreferrer");
    // Marcamos notificada si bajó, para no repetir
    if (info.bajo) {
      await fetch("/api/admin/alertas/precio", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, marcar: true }),
      });
      await cargar(key);
    }
  }

  async function toggleActiva(a: Alerta) {
    setBusyId(a.id);
    await fetch("/api/admin/alertas", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ id: a.id, activa: !a.activa }),
    });
    await cargar(key);
    setBusyId(null);
  }

  if (!authed) {
    return (
      <main className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-xl font-bold">Admin · Alertas de precio</h1>
        <p className="text-sm text-neutral-600">
          Ingresá el mismo valor que <code className="rounded bg-neutral-100 px-1">CRON_SECRET</code> de Vercel.
        </p>
        <form onSubmit={login} className="flex flex-col gap-3">
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Clave de admin"
            className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            required
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-full max-w-4xl p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold">Admin · Alertas de precio</h1>
          <p className="text-sm text-neutral-600">
            Revisá precios y abrí Gmail con el aviso listo. Lo mandás vos desde tu cuenta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => cargar(key)}
          className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-neutral-50"
        >
          Actualizar lista
        </button>
      </div>

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {loading && <p className="text-sm text-neutral-500">Cargando…</p>}

      {!loading && alertas.length === 0 && (
        <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500">
          Todavía no hay alertas.
        </p>
      )}

      <ul className="space-y-3">
        {alertas.map((a) => {
          const info = precios[a.id];
          return (
            <li
              key={a.id}
              className={`rounded-xl border bg-white p-4 shadow-sm ${a.activa ? "border-black/10" : "border-neutral-200 opacity-70"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{a.product_name}</p>
                  <p className="mt-1 text-sm text-neutral-700">
                    <a className="text-emerald-800 underline" href={`mailto:${a.email}`}>
                      {a.email}
                    </a>
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    Referencia: {money.format(Number(a.precio_referencia))}
                    {a.store_referencia ? ` · ${a.store_referencia}` : ""} · EAN {a.ean}
                    {!a.activa && " · inactiva"}
                    {a.last_notified_at && ` · último aviso ${new Date(a.last_notified_at).toLocaleString("es-AR")}`}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    a.activa ? "bg-emerald-100 text-emerald-800" : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {a.activa ? "Activa" : "Off"}
                </span>
              </div>

              {info && "error" in info && <p className="mt-2 text-sm text-red-600">{info.error}</p>}
              {info && !("error" in info) && (
                <p className={`mt-2 text-sm font-medium ${info.bajo ? "text-emerald-700" : "text-neutral-600"}`}>
                  Ahora: {money.format(info.precio_actual)} en {info.store}
                  {info.bajo ? ` · bajó, ahorrás ${money.format(info.ahorro)}` : " · no bajó lo suficiente"}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={() => revisar(a.id)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-neutral-50 disabled:opacity-60"
                >
                  {busyId === a.id ? "Consultando…" : "1. Revisar precio"}
                </button>
                <button
                  type="button"
                  disabled={!info || "error" in info}
                  onClick={() => enviarConGmail(a.id)}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  2. Abrir Gmail y enviar
                </button>
                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={() => toggleActiva(a)}
                  className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50"
                >
                  {a.activa ? "Desactivar" : "Reactivar"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
