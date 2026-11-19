import Link from "next/link";

export function Logo({
  href = "/",
  sub = true,
  tagline,
  className = "",
}: {
  href?: string;
  sub?: boolean;
  tagline?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={`logo-lockup ${className}`} aria-label="BrickSign, inicio">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon.svg" alt="" className="logo-mark" width={38} height={38} />
      <span>
        <span className="logo-word">
          Brick<em>Sign</em>
        </span>
        {sub ? (
          <span className="logo-sub">{tagline ?? "Portal de contratos inmobiliarios"}</span>
        ) : null}
      </span>
    </Link>
  );
}

export function LogoMark({ size = 40 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/icons/icon.svg" alt="BrickSign" width={size} height={size} className="logo-mark" />;
}
