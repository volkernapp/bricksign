"use client";

import { useActionState } from "react";

import { createPlatformKeyAction, type PlatformKeyFormState } from "@/app/sadmin/actions";

import { SubmitButton } from "./submit-button";
import { Notice } from "./ui";

const initialState: PlatformKeyFormState = { status: "idle" };

/**
 * El secreto se muestra una sola vez y solo en esta respuesta: no viaja en la
 * URL, así que no queda en el historial ni en los registros del servidor.
 */
export function PlatformKeyForm() {
  const [state, action] = useActionState(createPlatformKeyAction, initialState);

  return (
    <>
      <form action={action} className="row" style={{ gap: 8, marginBottom: 14 }}>
        <input
          name="name"
          className="input"
          placeholder="Nombre de la integración (Volkern…)"
          style={{ flex: 1 }}
          autoComplete="off"
          required
        />
        <SubmitButton className="btn btn-accent btn-sm" pendingLabel="Creando…">
          Crear clave
        </SubmitButton>
      </form>

      {state.status === "created" ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="ok" title="Clave creada · cópiala ahora">
            Por seguridad no volveremos a mostrarla.
            <br />
            <code
              className="integration-key"
              style={{ display: "inline-block", marginTop: 6, wordBreak: "break-all" }}
            >
              {state.key}
            </code>
          </Notice>
        </div>
      ) : null}

      {state.status === "error" ? (
        <div style={{ marginBottom: 14 }}>
          <Notice tone="danger">{state.message}</Notice>
        </div>
      ) : null}
    </>
  );
}
