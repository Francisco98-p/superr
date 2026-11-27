"use client";

import { useCallback, useEffect, useState } from "react";
import type { Alerta } from "@/lib/supabase";

const KEY_STORAGE = "pssj-admin-key";

const money = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2,
});

export default function AdminAlertas() {
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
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

  async function enviar(id: string, forzar: boolean) {
    setBusyId(id);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/alertas/enviar", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, forzar }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? "No se pudo enviar.");
        return;
      }
      setMsg(
        `Enviado a ${body.email} (${body.via}). Ahora ${money.format(body.precio_actual)} en ${body.store}.`,
      );
      await cargar(key);
    } catch {
      setError("No se pudo conectar.");
    } finally {
      setBusyId(null);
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
            Tocá <strong>Enviar aviso</strong> y el mail sale solo (Gmail o Resend). No se abre tu bandeja.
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
      {msg && <p className="mb-3 text-sm text-emerald-700">{msg}</p>}
      {loading && <p className="text-sm text-neutral-500">Cargando…</p>}

      {!loading && alertas.length === 0 && (
        <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500">
          Todavía no hay alertas.
        </p>
      )}

      <ul className="space-y-3">
        {alertas.map((a) => (
          <li
            key={a.id}
            className={`rounded-xl border bg-white p-4 shadow-sm ${a.activa ? "border-black/10" : "border-neutral-200 opacity-70"}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{a.product_name}</p>
                <p className="mt-1 text-sm text-neutral-700">{a.email}</p>
                <p className="mt-1 text-xs text-neutral-500">
                  Referencia: {money.format(Number(a.precio_referencia))}
                  {a.store_referencia ? ` · ${a.store_referencia}` : ""} · EAN {a.ean}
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

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyId === a.id}
                onClick={() => enviar(a.id, false)}
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {busyId === a.id ? "Enviando…" : "Enviar aviso (si bajó)"}
              </button>
              <button
                type="button"
                disabled={busyId === a.id}
                onClick={() => enviar(a.id, true)}
                className="rounded-lg border border-amber-500 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-950 hover:bg-amber-100 disabled:opacity-60"
              >
                Forzar envío (prueba)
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
        ))}
      </ul>
    </main>
  );
}
