import { AlertTriangle, Check, CircleHelp, Clock, X } from "lucide-react";
import {
  STATUS_LABEL,
  type LiveStatusOrUnknown,
} from "@/lib/resort-status-client";

const DOT_CLASS: Record<LiveStatusOrUnknown, string> = {
  open: "bg-[#16a34a]",
  closed: "bg-[#dc2626]",
  scheduled: "bg-[#f59e0b]",
  delayed: "bg-[#f59e0b]",
  unknown: "bg-[#94a3b8]",
};

const BADGE_CLASS: Record<LiveStatusOrUnknown, string> = {
  open: "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]",
  closed: "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]",
  scheduled: "border-[#fde68a] bg-[#fef3c7] text-[#b45309]",
  delayed: "border-[#fde68a] bg-[#fef3c7] text-[#b45309]",
  unknown: "border-[#e2e8f0] bg-[#f1f5f9] text-[#64748b]",
};

/** Small status dot for lists (search results, domain list, pickers). */
export function StatusDot({
  status,
  className = "",
}: {
  status: LiveStatusOrUnknown;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={STATUS_LABEL[status]}
      title={STATUS_LABEL[status]}
      className={`inline-block size-2.5 shrink-0 rounded-full ring-2 ring-white ${DOT_CLASS[status]} ${className}`}
    />
  );
}

function StatusIcon({ status }: { status: LiveStatusOrUnknown }) {
  const cls = "size-3";
  switch (status) {
    case "open":
      return <Check className={cls} strokeWidth={3} />;
    case "closed":
      return <X className={cls} strokeWidth={3} />;
    case "scheduled":
      return <Clock className={cls} strokeWidth={2.6} />;
    case "delayed":
      return <AlertTriangle className={cls} strokeWidth={2.6} />;
    default:
      return <CircleHelp className={cls} strokeWidth={2.6} />;
  }
}

/** Glacier-pro status pill with icon, used in the detail sheet header and route steps. */
export function StatusBadge({
  status,
  size = "md",
  label,
}: {
  status: LiveStatusOrUnknown;
  size?: "sm" | "md";
  label?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-bold ${BADGE_CLASS[status]} ${
        size === "sm" ? "px-1.5 py-0 text-[10px]" : "px-2 py-0.5 text-[11px]"
      }`}
    >
      <StatusIcon status={status} />
      {label ?? STATUS_LABEL[status]}
    </span>
  );
}
