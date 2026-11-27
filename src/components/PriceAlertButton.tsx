"use client";

import { useState } from "react";
import type { ComparisonGroup } from "@/lib/types";

const money = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2,
});

/** Pedí un aviso por email cuando el precio más barato de este producto baje. */
export default function PriceAlertButton({ group }: { group: ComparisonGroup }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [message, setMessage] = useState("");

  const cheapest = group.offers[0];
  if (!group.ean || !cheapest) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    try {
      const res = await fetch("/api/alertas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          ean: group.ean,
          product_name: group.name,
          image: group.image,
          precio_referencia: cheapest.price,
          store_referencia: cheapest.store,
        }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
      if (!res.ok) {
        setStatus("error");
        setMessage(body?.error ?? "No se pudo guardar la alerta.");
        return;
      }
      setStatus("ok");
      setMessage(body?.message ?? "Listo. Te avisamos cuando baje.");
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("No se pudo conectar. Probá de nuevo.");
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 w-full rounded-lg border border-amber-500 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
      >
        🔔 Avisame cuando baje
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
      <p className="text-xs text-amber-950">
        Te avisamos por email si <strong>{group.name}</strong> baja de {money.format(cheapest.price)}.
      </p>
      <label className="mt-2 block text-xs font-medium text-amber-950" htmlFor={`alerta-${group.ean}`}>
        Tu email
      </label>
      <input
        id={`alerta-${group.ean}`}
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="tunombre@email.com"
        className="mt-1 w-full rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-amber-400"
        disabled={status === "loading" || status === "ok"}
      />
      {message && (
        <p className={`mt-1.5 text-xs ${status === "ok" ? "text-emerald-700" : "text-red-700"}`}>{message}</p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="submit"
          disabled={status === "loading" || status === "ok"}
          className="flex-1 rounded-md bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {status === "loading" ? "Guardando…" : status === "ok" ? "Alerta creada" : "Activar alerta"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setStatus("idle");
            setMessage("");
          }}
          className="rounded-md border border-amber-400 bg-white px-3 py-1.5 text-sm text-amber-900"
        >
          Cerrar
        </button>
      </div>
    </form>
  );
}
