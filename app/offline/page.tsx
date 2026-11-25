import { Logo } from "@/components/logo";

export const metadata = { title: "Sin conexión" };

export default function OfflinePage() {
  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="card" style={{ maxWidth: 420, textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
          <Logo />
        </div>
        <h1 style={{ fontSize: "1.4rem", marginBottom: 8 }}>Sin conexión</h1>
        <p className="small muted" style={{ marginBottom: 18 }}>
          BrickSign necesita conexión para consultar la normativa del BOE y firmar contratos. Los documentos
          que ya tenías abiertos pueden seguir consultándose al volver a conectarte.
        </p>
        {/* Enlace normal, no transición de cliente: si se llegó aquí es porque
            la red falló, así que hay que pedir el documento otra vez. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/app" className="btn btn-accent">
          Reintentar
        </a>
      </div>
    </div>
  );
}
