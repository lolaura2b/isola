import type { Difficulty, Kind } from "@/lib/network";
import { diffBarClass } from "@/lib/ski";

export type LiftFamily = "gondola" | "chair" | "drag" | "carpet";

function liftFamilyOf(aerialway: string | null | undefined): LiftFamily {
  switch (aerialway) {
    case "gondola":
      return "gondola";
    case "chair_lift":
      return "chair";
    case "magic_carpet":
      return "carpet";
    case "platter":
    case "drag_lift":
    case "t-bar":
    case "rope_tow":
    default:
      return "drag";
  }
}

type IconProps = { className?: string };

const svgBase = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** Télécabine : cabine suspendue au câble. */
export function GondolaIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <path d="M2 4.5h20" />
      <path d="M12 4.5v3" />
      <path d="M9.5 7.5h5" />
      <rect x="5.5" y="9" width="13" height="10" rx="3.2" fill="currentColor" stroke="none" />
      <path d="M8.5 12.2h7" stroke="#ffffff" strokeWidth={1.8} />
    </svg>
  );
}

/** Télésiège : siège vu de profil (dossier, assise, repose-pieds) suspendu au câble. */
export function ChairliftIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <path d="M2 4h20" />
      <path d="M12.5 4v3.2" />
      <path d="M12.5 7.2 10 11" />
      <path d="M8.5 9.5v6h8.5" strokeWidth={2.4} />
      <path d="M15.5 15.5v2.3h-3" strokeWidth={1.8} />
    </svg>
  );
}

/** Téléski / tire-fesses : perche inclinée depuis le câble avec sellette, skieur tiré. */
export function DragLiftIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <path d="M2 3.8h20" />
      <path d="M15 3.8 10.2 13.2" strokeWidth={2.2} />
      <path d="M7.6 13.6c1.7-1.3 3.6-1.3 5.3 0" strokeWidth={2.6} />
      <circle cx="6.6" cy="8.4" r="1.9" fill="currentColor" stroke="none" />
      <path d="M7 10.6 8.9 13.4" />
      <path d="M3.2 20.4 19.5 18.6" strokeWidth={2.2} />
    </svg>
  );
}

/** Tapis : bande inclinée qui monte. */
export function CarpetIcon({ className }: IconProps) {
  return (
    <svg {...svgBase} className={className}>
      <path d="M3 19.5 18.5 8" strokeWidth={3.2} />
      <path d="M6.5 17.2 8 19" stroke="#ffffff" strokeWidth={1.2} />
      <path d="M10 14.6 11.5 16.4" stroke="#ffffff" strokeWidth={1.2} />
      <path d="M13.5 12 15 13.8" stroke="#ffffff" strokeWidth={1.2} />
      <path d="M14.5 5.5H20V11" strokeWidth={2.2} />
      <path d="M20 5.5 15.5 10" strokeWidth={2.2} />
    </svg>
  );
}

export function LiftIcon({ aerialway, className }: IconProps & { aerialway: string | null | undefined }) {
  const family = liftFamilyOf(aerialway);
  if (family === "gondola") return <GondolaIcon className={className} />;
  if (family === "chair") return <ChairliftIcon className={className} />;
  if (family === "carpet") return <CarpetIcon className={className} />;
  return <DragLiftIcon className={className} />;
}

/** Piste : pastille de couleur + flèche de descente. */
export function PisteIcon({ difficulty, className }: IconProps & { difficulty: Difficulty | null }) {
  return (
    <span className={`relative inline-flex items-center justify-center ${className ?? ""}`} aria-hidden>
      <span className={`absolute inset-[8%] rounded-full ${diffBarClass(difficulty)}`} />
      <svg viewBox="0 0 24 24" className="relative size-[62%]" fill="none" stroke="#ffffff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 5.5v12" />
        <path d="m7 13 5 5 5-5" />
      </svg>
    </span>
  );
}

export function RouteStepIcon({
  kind,
  aerialway,
  difficulty,
  className,
}: IconProps & { kind: Kind; aerialway: string | null; difficulty: Difficulty | null }) {
  if (kind === "lift") return <LiftIcon aerialway={aerialway} className={className} />;
  return <PisteIcon difficulty={difficulty} className={className} />;
}
