/**
 * Lectura de la evidencia guardada con cada firma.
 *
 * Vive en su propio módulo porque la necesitan el motor de firma, el documento
 * firmado y el expediente; el motor ya importa `contract-doc`, así que leer el
 * sello desde el documento a través del motor crearía un ciclo.
 */

interface StoredTimestamp {
  tsa?: string;
  time?: string;
  serial?: string;
  policy?: string;
  chain_valid?: boolean;
}

export interface StoredEvidence {
  payload?: string;
  signature?: string;
  public_jwk?: JsonWebKey;
  kid?: string;
  timestamped?: boolean;
  timestamp?: StoredTimestamp | null;
  timestamp_error?: string | null;
}

/** Sello de tiempo de una firma tal como se guardó en su evidencia. */
export interface EvidenceTimestamp {
  /** El sello se obtuvo y se verificó al firmar. */
  valid: boolean;
  tsa: string | null;
  time: string | null;
  policy: string | null;
  /** La cadena del certificado de la TSA llega a la raíz de la FNMT. */
  chainValid: boolean;
  /** Motivo por el que la firma quedó sin sello. */
  error: string | null;
}

export function parseEvidence(raw: string | null): StoredEvidence {
  try {
    return JSON.parse(raw ?? "{}") as StoredEvidence;
  } catch {
    return {};
  }
}

export function evidenceTimestamp(raw: string | null): EvidenceTimestamp {
  const evidence = parseEvidence(raw);
  const stamp = evidence.timestamp ?? null;
  return {
    valid: Boolean(evidence.timestamped && stamp),
    tsa: stamp?.tsa ?? null,
    time: stamp?.time ?? null,
    policy: stamp?.policy ?? null,
    chainValid: stamp?.chain_valid === true,
    error: evidence.timestamp_error ?? null,
  };
}
