import { getAvatarMeta, sanitizeAvatarId, type AvatarId } from "@/lib/avatars";

/**
 * Pure SVG <g> vector head illustration drawn in a 64x64 coordinate space
 * (centered at 32,32, circular background r=32).
 * Safe to embed directly inside <PisteMap>'s <svg> or wrapped in <AvatarFace>.
 */
export function AvatarFaceSvg({ id }: { id: AvatarId }) {
  const meta = getAvatarMeta(id);
  const bg = meta?.bg ?? "#e0f2fe";

  switch (id) {
    case "helmet-cyan":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          {/* Neck & jacket collar */}
          <path d="M16 62 C18 51 24 48 32 48 C40 48 46 51 48 62 Z" fill="#0369a1" />
          <rect x="27" y="43" width="10" height="8" rx="4" fill="#f6c6a2" />
          {/* Ears */}
          <circle cx="17" cy="34" r="4" fill="#f6c6a2" />
          <circle cx="47" cy="34" r="4" fill="#f6c6a2" />
          {/* Face */}
          <ellipse cx="32" cy="35" rx="15" ry="15" fill="#fbd3b4" />
          {/* Rosy cheeks */}
          <circle cx="22.5" cy="38" r="2.6" fill="#fda4af" opacity="0.65" />
          <circle cx="41.5" cy="38" r="2.6" fill="#fda4af" opacity="0.65" />
          {/* Eyes & smile */}
          <circle cx="26.5" cy="34" r="2" fill="#0f172a" />
          <circle cx="37.5" cy="34" r="2" fill="#0f172a" />
          <path d="M27 40.5 Q32 44.5 37 40.5" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
          {/* Navy/cyan ski helmet */}
          <path d="M14 31 C14 15 21 10 32 10 C43 10 50 15 50 31 L47 32 C45 24 41 21 32 21 C23 21 19 24 17 32 Z" fill="#0ea5e9" />
          <path d="M25 11.5 C29 10.5 35 10.5 39 11.5 L37 21 L27 21 Z" fill="#0b1f3a" />
          {/* Orange mirror goggles resting on forehead */}
          <rect x="18" y="18.5" width="28" height="9.5" rx="4.75" fill="#0b1f3a" />
          <rect x="20" y="20.2" width="11" height="6.2" rx="3" fill="#ff6b2b" />
          <rect x="33" y="20.2" width="11" height="6.2" rx="3" fill="#ff6b2b" />
          <path d="M22 22 L25 22" stroke="#fff7ed" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M35 22 L38 22" stroke="#fff7ed" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );

    case "beanie-orange":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M16 62 C18 51 24 48 32 48 C40 48 46 51 48 62 Z" fill="#ea580c" />
          <rect x="27" y="43" width="10" height="8" rx="4" fill="#f6c6a2" />
          <circle cx="17.5" cy="36" r="3.8" fill="#f6c6a2" />
          <circle cx="46.5" cy="36" r="3.8" fill="#f6c6a2" />
          {/* Hair tufts */}
          <path d="M17 30 C16 24 22 22 32 22 C42 22 48 24 47 30 Z" fill="#7c2d12" />
          {/* Face */}
          <ellipse cx="32" cy="36" rx="14.5" ry="14" fill="#fde0c8" />
          <circle cx="22.5" cy="39" r="3" fill="#fb7185" opacity="0.55" />
          <circle cx="41.5" cy="39" r="3" fill="#fb7185" opacity="0.55" />
          <circle cx="26.5" cy="35" r="2" fill="#0f172a" />
          <circle cx="37.5" cy="35" r="2" fill="#0f172a" />
          <path d="M26.5 41 Q32 45.5 37.5 41" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
          {/* Pom-pom */}
          <circle cx="32" cy="9" r="5" fill="#fff7ed" stroke="#ea580c" strokeWidth="1.5" />
          {/* Warm orange knit beanie */}
          <path d="M16 29 C16 16 22 11 32 11 C42 11 48 16 48 29 Z" fill="#f97316" />
          <rect x="14.5" y="24" width="35" height="6.5" rx="3.2" fill="#ea580c" />
          <line x1="22" y1="24.5" x2="22" y2="30" stroke="#fdba74" strokeWidth="1.3" />
          <line x1="32" y1="24.5" x2="32" y2="30" stroke="#fdba74" strokeWidth="1.3" />
          <line x1="42" y1="24.5" x2="42" y2="30" stroke="#fdba74" strokeWidth="1.3" />
        </g>
      );

    case "ponytail-pink":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          {/* Ponytail behind head */}
          <path d="M46 21 C54 20 58 29 54 39 C50 38 47 34 46 29 Z" fill="#78350f" />
          <circle cx="47" cy="23" r="3" fill="#f43f5e" />
          <path d="M16 62 C18 52 24 49 32 49 C40 49 46 52 48 62 Z" fill="#e11d48" />
          <rect x="27.5" y="44" width="9" height="7" rx="3.5" fill="#f6c6a2" />
          {/* Hair back */}
          <ellipse cx="32" cy="30" rx="17" ry="17" fill="#78350f" />
          {/* Face */}
          <ellipse cx="32" cy="36" rx="14" ry="14" fill="#fde0c8" />
          {/* Bangs */}
          <path d="M18 31 C21 23 28 21 34 22 C39 23 44 25 46 31 C42 27 36 26 30 27 C24 27 20 29 18 31 Z" fill="#78350f" />
          {/* Pink/coral headband */}
          <path d="M15.5 27 C19 19 25 16 32 16 C39 16 45 19 48.5 27 L46 29.5 C42 23 37 21 32 21 C27 21 22 23 18 29.5 Z" fill="#fb7185" />
          {/* Mini goggles on headband */}
          <rect x="21" y="16.5" width="22" height="7" rx="3.5" fill="#0f172a" />
          <rect x="23" y="18" width="8" height="4" rx="2" fill="#38bdf8" />
          <rect x="33" y="18" width="8" height="4" rx="2" fill="#38bdf8" />
          {/* Cheeks, eyes, bright smile */}
          <circle cx="22.5" cy="39" r="2.6" fill="#fda4af" opacity="0.7" />
          <circle cx="41.5" cy="39" r="2.6" fill="#fda4af" opacity="0.7" />
          <circle cx="26.5" cy="35.5" r="2" fill="#0f172a" />
          <circle cx="37.5" cy="35.5" r="2" fill="#0f172a" />
          <path d="M27 41.2 Q32 45.2 37 41.2" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );

    case "beard-navy":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M15 62 C17 51 24 48 32 48 C40 48 47 51 49 62 Z" fill="#1e3a8a" />
          <rect x="27" y="44" width="10" height="7" rx="3.5" fill="#eab692" />
          <circle cx="17" cy="35" r="3.8" fill="#eab692" />
          <circle cx="47" cy="35" r="3.8" fill="#eab692" />
          {/* Face */}
          <ellipse cx="32" cy="35" rx="14.5" ry="14.5" fill="#f3c5a2" />
          {/* Neat beard */}
          <path d="M18 35 C18 45 24 51 32 51 C40 51 46 45 46 35 L43 36 C42 41 38 43 32 43 C26 43 22 41 21 36 Z" fill="#451a03" />
          {/* Friendly grin */}
          <path d="M27.5 41.5 Q32 44.5 36.5 41.5" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          {/* Eyes & brows */}
          <circle cx="26.5" cy="33.5" r="2" fill="#0f172a" />
          <circle cx="37.5" cy="33.5" r="2" fill="#0f172a" />
          <line x1="23.5" y1="29.5" x2="29" y2="29.5" stroke="#451a03" strokeWidth="2" strokeLinecap="round" />
          <line x1="35" y1="29.5" x2="40.5" y2="29.5" stroke="#451a03" strokeWidth="2" strokeLinecap="round" />
          {/* Alpine navy beanie */}
          <path d="M16 27 C16 14 23 10 32 10 C41 10 48 14 48 27 Z" fill="#0b1f3a" />
          <rect x="14.5" y="22.5" width="35" height="6" rx="3" fill="#1d4ed8" />
          <rect x="28" y="23.8" width="8" height="3.4" rx="1.2" fill="#38bdf8" />
        </g>
      );

    case "shades-gold":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M16 62 C18 51 24 48 32 48 C40 48 46 51 48 62 Z" fill="#d97706" />
          <rect x="27" y="43" width="10" height="8" rx="4" fill="#f3c5a2" />
          <circle cx="17" cy="35" r="3.8" fill="#f3c5a2" />
          <circle cx="47" cy="35" r="3.8" fill="#f3c5a2" />
          {/* Tousled hair */}
          <path d="M16 32 C14 19 22 11 33 12 C43 12 50 19 48 32 C45 25 41 22 36 22 C31 20 23 22 16 32 Z" fill="#92400e" />
          <path d="M22 14 C26 10 34 10 39 13" fill="none" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
          {/* Face */}
          <ellipse cx="32" cy="36" rx="14.5" ry="14" fill="#fbd3b4" />
          {/* Hair fringe */}
          <path d="M18 30 C21 22 29 20 38 22 C42 23 45 26 46 30 C41 25 32 24 23 27 Z" fill="#92400e" />
          {/* Cool dark ski sunglasses */}
          <rect x="17.5" y="30" width="13" height="8.5" rx="3.5" fill="#0f172a" />
          <rect x="33.5" y="30" width="13" height="8.5" rx="3.5" fill="#0f172a" />
          <line x1="30.5" y1="33.5" x2="33.5" y2="33.5" stroke="#0f172a" strokeWidth="2.4" />
          <path d="M20 32.5 L24 32.5" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M36 32.5 L40 32.5" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
          {/* Confident smile */}
          <path d="M27.5 42.5 Q32.5 46 38 41.5" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case "freestyle-dark":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M15 62 C18 51 24 48 32 48 C40 48 46 51 49 62 Z" fill="#0f172a" />
          {/* Neck warmer / buff */}
          <path d="M21 44 L43 44 L45 53 C39 55 25 55 19 53 Z" fill="#06b6d4" />
          {/* Face */}
          <ellipse cx="32" cy="35" rx="14.5" ry="14" fill="#f8cba8" />
          {/* Matte dark freestyle helmet */}
          <path d="M14 33 C14 14 21 9 32 9 C43 9 50 14 50 33 L47 35 C46 25 41 21 32 21 C23 21 18 25 17 35 Z" fill="#1e293b" />
          {/* Neon cyan mirror goggles OVER eyes */}
          <rect x="16" y="27" width="32" height="12.5" rx="6" fill="#0f172a" />
          <rect x="18.5" y="29" width="27" height="8.5" rx="4.2" fill="#22d3ee" />
          <path d="M22 31.5 L28 31.5" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
          {/* Smile */}
          <path d="M27.5 42.5 Q32 45.5 36.5 42.5" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );

    case "braids-teal":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M16 62 C18 51 24 48 32 48 C40 48 46 51 48 62 Z" fill="#0d9488" />
          {/* Two braids */}
          <g fill="#5c2d16">
            <circle cx="17" cy="40" r="3.5" />
            <circle cx="16.5" cy="46" r="3.3" />
            <circle cx="17" cy="52" r="2.8" />
            <circle cx="47" cy="40" r="3.5" />
            <circle cx="47.5" cy="46" r="3.3" />
            <circle cx="47" cy="52" r="2.8" />
          </g>
          <circle cx="17" cy="54.5" r="2" fill="#14b8a6" />
          <circle cx="47" cy="54.5" r="2" fill="#14b8a6" />
          <rect x="27.5" y="44" width="9" height="7" rx="3.5" fill="#f6c6a2" />
          {/* Face */}
          <ellipse cx="32" cy="36" rx="14" ry="14" fill="#fde0c8" />
          <circle cx="22.5" cy="39" r="2.6" fill="#fda4af" opacity="0.65" />
          <circle cx="41.5" cy="39" r="2.6" fill="#fda4af" opacity="0.65" />
          <circle cx="26.5" cy="35" r="2" fill="#0f172a" />
          <circle cx="37.5" cy="35" r="2" fill="#0f172a" />
          <path d="M26.5 41 Q32 45 37.5 41" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
          {/* Turquoise knit beanie + pom-pom */}
          <circle cx="32" cy="9.5" r="4.5" fill="#5eead4" />
          <path d="M16 29 C16 16 22 11 32 11 C42 11 48 16 48 29 Z" fill="#14b8a6" />
          <rect x="14.5" y="24" width="35" height="6" rx="3" fill="#0f766e" />
        </g>
      );

    case "beanie-green":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M16 62 C18 52 24 49 32 49 C40 49 46 52 48 62 Z" fill="#15803d" />
          {/* Red scarf collar */}
          <rect x="19" y="45" width="26" height="8" rx="4" fill="#dc2626" />
          <rect x="35" y="49" width="7" height="12" rx="3" fill="#b91c1c" />
          <circle cx="17.5" cy="35" r="3.6" fill="#f3c5a2" />
          <circle cx="46.5" cy="35" r="3.6" fill="#f3c5a2" />
          {/* Face */}
          <ellipse cx="32" cy="35" rx="14" ry="13.5" fill="#fbd3b4" />
          <circle cx="22.5" cy="38" r="2.5" fill="#fda4af" opacity="0.6" />
          <circle cx="41.5" cy="38" r="2.5" fill="#fda4af" opacity="0.6" />
          <circle cx="26.5" cy="34" r="2" fill="#0f172a" />
          <circle cx="37.5" cy="34" r="2" fill="#0f172a" />
          <path d="M27 40 Q32 44 37 40" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
          {/* Forest/mint beanie */}
          <path d="M16 28 C16 15 22 10 32 10 C42 10 48 15 48 28 Z" fill="#16a34a" />
          <rect x="15" y="23" width="34" height="6" rx="3" fill="#14532d" />
          <line x1="20" y1="18" x2="44" y2="18" stroke="#86efac" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case "junior-yellow":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M17 62 C19 52 25 49 32 49 C39 49 45 52 47 62 Z" fill="#0284c7" />
          <rect x="27.5" y="44" width="9" height="7" rx="3.5" fill="#fde0c8" />
          {/* Face (slightly rounder, cheerful junior look) */}
          <ellipse cx="32" cy="36.5" rx="14" ry="13.5" fill="#fde0c8" />
          <circle cx="22" cy="39.5" r="2.8" fill="#fb7185" opacity="0.6" />
          <circle cx="42" cy="39.5" r="2.8" fill="#fb7185" opacity="0.6" />
          {/* Big curious eyes & big smile */}
          <circle cx="26.5" cy="35" r="2.3" fill="#0f172a" />
          <circle cx="27.2" cy="34.2" r="0.8" fill="#ffffff" />
          <circle cx="37.5" cy="35" r="2.3" fill="#0f172a" />
          <circle cx="38.2" cy="34.2" r="0.8" fill="#ffffff" />
          <path d="M26 41 Q32 46.5 38 41" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
          {/* Bright yellow helmet */}
          <path d="M14.5 32 C14.5 16 21 10 32 10 C43 10 49.5 16 49.5 32 L46.5 33 C45 25 40 22 32 22 C24 22 19 25 17.5 33 Z" fill="#facc15" />
          {/* Big fun goggles on helmet */}
          <rect x="18" y="18" width="28" height="10" rx="5" fill="#0284c7" />
          <circle cx="26" cy="23" r="3.6" fill="#e0f2fe" />
          <circle cx="38" cy="23" r="3.6" fill="#e0f2fe" />
        </g>
      );

    case "retro-red":
      return (
        <g>
          <circle cx="32" cy="32" r="32" fill={bg} />
          <path d="M15 62 C18 51 24 48 32 48 C40 48 46 51 49 62 Z" fill="#dc2626" />
          <path d="M24 52 L40 52" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="27" y="43" width="10" height="8" rx="4" fill="#f6c6a2" />
          <circle cx="17" cy="35" r="3.8" fill="#f6c6a2" />
          <circle cx="47" cy="35" r="3.8" fill="#f6c6a2" />
          {/* Retro fluffy hair */}
          <path d="M15 30 C14 17 22 10 32 10 C42 10 50 17 49 30 Z" fill="#292524" />
          {/* Face */}
          <ellipse cx="32" cy="36" rx="14.5" ry="14" fill="#fbd3b4" />
          {/* Vintage red/white striped headband */}
          <rect x="15.5" y="21" width="33" height="6.5" rx="3.2" fill="#dc2626" />
          <rect x="16.5" y="23.2" width="31" height="2.1" rx="1" fill="#ffffff" />
          {/* Classic round mountain shades */}
          <circle cx="25.5" cy="34.5" r="5.5" fill="#0f172a" stroke="#f59e0b" strokeWidth="1.6" />
          <circle cx="38.5" cy="34.5" r="5.5" fill="#0f172a" stroke="#f59e0b" strokeWidth="1.6" />
          <line x1="31" y1="34.5" x2="33" y2="34.5" stroke="#f59e0b" strokeWidth="1.8" />
          <path d="M23.5 32.5 L26 32.5" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
          <path d="M36.5 32.5 L39 32.5" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
          {/* Smile */}
          <path d="M27.5 43 Q32 46 36.5 43" fill="none" stroke="#0f172a" strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );
  }
}

/**
 * Standalone HTML SVG wrapper for an illustrated skier head avatar.
 */
export function AvatarFace({
  id,
  size = 40,
  className = "",
}: {
  id: string | null | undefined;
  size?: number;
  className?: string;
}) {
  const resolved = sanitizeAvatarId(id);
  if (!resolved) return null;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className={`shrink-0 rounded-full ${className}`}
    >
      <AvatarFaceSvg id={resolved} />
    </svg>
  );
}
