import { cancelContractAction, sendContractAction, sendToSignatureAction } from "@/app/app/contratos/[id]/actions";

import { SubmitButton } from "./submit-button";

export function SendToSignatureForm({
  contractId,
  blockedReason,
  alreadySent,
}: {
  contractId: string;
  /** Why signing cannot start now (plan, mail provider); disables the button. */
  blockedReason?: string;
  alreadySent: boolean;
}) {
  return (
    <form action={sendToSignatureAction} className="stack-sm">
      <input type="hidden" name="contractId" value={contractId} />
      <p className="tiny muted">
        Cada parte recibe en su propio email un enlace y un código de un solo uso. Al firmar se genera una
        firma criptográfica ECDSA sobre la huella del documento y el contrato queda bloqueado.
      </p>
      <SubmitButton
        className="btn btn-accent btn-block"
        pendingLabel="Enviando a firma…"
        disabled={Boolean(blockedReason)}
      >
        {alreadySent ? "Reenviar a firma" : "Enviar a firma"}
      </SubmitButton>
      {blockedReason ? (
        <p className="tiny" style={{ color: "var(--warn)" }}>{blockedReason}</p>
      ) : null}
    </form>
  );
}

export function SendContractForm({
  contractId,
  defaultEmail,
}: {
  contractId: string;
  defaultEmail: string;
}) {
  return (
    <form action={sendContractAction} className="stack-sm">
      <input type="hidden" name="contractId" value={contractId} />
      <div className="field">
        <label className="label" htmlFor="to">Email de destino</label>
        <input id="to" name="to" type="email" className="input" defaultValue={defaultEmail} placeholder="parte@correo.es" required />
      </div>
      <div className="field">
        <label className="label" htmlFor="message">Mensaje (opcional)</label>
        <textarea id="message" name="message" className="textarea" style={{ minHeight: 70 }} placeholder="Hola, te envío el contrato para revisarlo y firmarlo." />
      </div>
      <SubmitButton className="btn btn-teal btn-block" pendingLabel="Enviando…">
        Enviar copia por email
      </SubmitButton>
    </form>
  );
}

export function CancelContractForm({ contractId }: { contractId: string }) {
  return (
    <form action={cancelContractAction}>
      <input type="hidden" name="contractId" value={contractId} />
      <SubmitButton className="btn btn-danger btn-block" pendingLabel="Cancelando…">
        Cancelar contrato
      </SubmitButton>
    </form>
  );
}
