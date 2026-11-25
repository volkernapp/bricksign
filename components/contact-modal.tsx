"use client";

import { useEffect, useRef, useState } from "react";

import { LEGAL_ENTITY } from "@/lib/legal-entity";

type Status = "idle" | "sending" | "sent" | "error";

/** Contexto que ya viene escrito: el formulario dice solo lo que se pide. */
const DEFAULT_CONTEXT =
  "Quiero saber precios del plan Business / API (desde 99 €/mes + IVA) para mi equipo.";

export function ContactBusinessButton({
  className = "btn btn-ghost",
  label = "Contactar",
}: {
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const firstField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstField.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function close() {
    setOpen(false);
    setStatus("idle");
    setMessage("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setStatus("sending");
    setMessage("");
    try {
      const response = await fetch("/api/contacto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setStatus("error");
        setMessage(payload.error ?? `No pudimos enviar el formulario. Escríbenos a ${LEGAL_ENTITY.email}.`);
        return;
      }
      form.reset();
      setStatus("sent");
    } catch {
      setStatus("error");
      setMessage(`No pudimos enviar el formulario. Escríbenos a ${LEGAL_ENTITY.email}.`);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        {label}
      </button>

      {open ? (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-business-title"
          >
            <div className="row-between" style={{ alignItems: "flex-start", gap: 12 }}>
              <div>
                <p className="eyebrow">Plan Business / API</p>
                <h2 id="contact-business-title" style={{ fontSize: "1.4rem", marginTop: 4 }}>
                  Cuéntanos qué necesitas
                </h2>
                <p className="small muted" style={{ marginTop: 6 }}>
                  Desde 99 €/mes + IVA, con API, MCP, integraciones y volumen a medida. Te respondemos en
                  menos de 24 horas laborables.
                </p>
              </div>
              <button type="button" className="btn btn-quiet btn-sm" onClick={close} aria-label="Cerrar">
                ✕
              </button>
            </div>

            {status === "sent" ? (
              <div className="notice notice-ok" role="status" style={{ marginTop: 16 }}>
                <div>
                  <strong style={{ display: "block", marginBottom: 2 }}>Solicitud enviada</strong>
                  Gracias. Hemos registrado tus datos y te escribimos al email o al WhatsApp que nos has
                  dejado.
                </div>
              </div>
            ) : (
              <form className="stack-sm" style={{ marginTop: 16 }} onSubmit={submit}>
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="field">
                    <label className="label" htmlFor="contact-nombre">Nombre y apellidos</label>
                    <input
                      ref={firstField}
                      id="contact-nombre"
                      name="nombre"
                      className="input"
                      autoComplete="name"
                      required
                      maxLength={120}
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="contact-empresa">Empresa</label>
                    <input
                      id="contact-empresa"
                      name="empresa"
                      className="input"
                      autoComplete="organization"
                      required
                      maxLength={160}
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="contact-email">Email</label>
                    <input
                      id="contact-email"
                      name="email"
                      className="input"
                      type="email"
                      autoComplete="email"
                      required
                      maxLength={180}
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="contact-whatsapp">WhatsApp</label>
                    <input
                      id="contact-whatsapp"
                      name="whatsapp"
                      className="input"
                      type="tel"
                      autoComplete="tel"
                      placeholder="+34 600 000 000"
                      required
                      maxLength={40}
                    />
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="contact-contexto">¿Qué necesitas?</label>
                  <textarea
                    id="contact-contexto"
                    name="contexto"
                    className="textarea"
                    rows={4}
                    defaultValue={DEFAULT_CONTEXT}
                    required
                    maxLength={2000}
                  />
                  <p className="hint">
                    Ya viene relleno con el plan Business: añade usuarios, volumen o integraciones si lo
                    necesitas.
                  </p>
                </div>
                {/* Campo trampa para bots: oculto para las personas. */}
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
                />

                {status === "error" ? (
                  <div className="notice notice-danger" role="alert">
                    <div>{message}</div>
                  </div>
                ) : null}

                <div className="row-between" style={{ gap: 12, marginTop: 4 }}>
                  <p className="tiny muted" style={{ maxWidth: 320 }}>
                    Usamos tus datos solo para responderte sobre este plan.{" "}
                    <a href="/legal/privacidad" className="link" target="_blank" rel="noopener noreferrer">
                      Privacidad
                    </a>
                  </p>
                  <button
                    type="submit"
                    className="btn btn-accent"
                    disabled={status === "sending"}
                    aria-busy={status === "sending"}
                  >
                    {status === "sending" ? "Enviando…" : "Enviar solicitud"}
                  </button>
                </div>
              </form>
            )}

            {status === "sent" ? (
              <div className="row" style={{ marginTop: 16, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={close}>
                  Cerrar
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
