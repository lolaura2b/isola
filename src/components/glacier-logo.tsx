export function GlacierLogo({ className = "size-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Isola Piste"
    >
      <rect width="64" height="64" rx="14" fill="#0B1F3A" />
      <path d="M7 46 L22 24 L27 30 L19 39 Z" fill="#FFFFFF" />
      <path d="M17 42 L33 13 L34 29 L24 39 Z" fill="#FFFFFF" />
      <path d="M33 13 L43 31 L36 30 L33 25 Z" fill="#DCE9F7" />
      <path d="M39 31 L44 25 L57 44 L49 39 L43 33 Z" fill="#FFFFFF" />
      <path d="M8 47 C15 40, 22 35, 29 31 L27 36 C21 40, 15 44, 11 49 Z" fill="#0EA5E9" />
      <path
        d="M13 51 C19 45, 26 40, 34 36 C36 34, 37 32, 34 30 L38 30 C41 33, 40 37, 35 40 C29 44, 23 47, 19 51 Z"
        fill="#38BDF8"
      />
      <path
        d="M22 51 C28 47, 34 43, 38 39 C40 38, 41 35, 38 33 L36 32 C37 34, 37 36, 34 38 C30 41, 26 45, 22 51 Z"
        fill="#FFFFFF"
      />
      <path d="M40 31 L44 28 L57 47 L51 46 L40 35 Z" fill="#FF5A1F" />
    </svg>
  );
}
