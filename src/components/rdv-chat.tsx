import { useMemo, useState } from "react";
import {
  Check,
  Clock,
  Hand,
  MapPin,
  Mountain,
  Navigation,
  Search,
  Send,
  Utensils,
  X,
} from "lucide-react";
import { LiftIcon } from "@/components/route-icons";
import type { Difficulty } from "@/lib/network";
import {
  rdvTimeChoices,
  resolveRdvTime,
  searchRdvSpots,
  type Rdv,
  type RdvFilter,
  type RdvSpot,
} from "@/lib/rdv";

function pisteDot(d: Difficulty | null): string {
  switch (d) {
    case "novice":
      return "bg-piste-green";
    case "easy":
      return "bg-piste-blue";
    case "intermediate":
      return "bg-piste-red";
    case "freeride":
      return "bg-piste-freeride";
    case "park":
      return "bg-piste-park";
    default:
      return "bg-piste-black";
  }
}

export function RdvIcon({ spot, large = false }: { spot: RdvSpot; large?: boolean }) {
  const box = large ? "size-11 rounded-2xl" : "size-9 rounded-xl";
  const glyph = large ? "size-6" : "size-5";
  if (spot.kind === "lift") {
    return (
      <span
        className={`flex shrink-0 items-center justify-center bg-[#0b1f3a] text-[#7dd3fc] ${box}`}
      >
        <LiftIcon aerialway={spot.aerialway} className={glyph} />
      </span>
    );
  }
  if (spot.kind === "piste") {
    return (
      <span className={`flex shrink-0 items-center justify-center bg-[#f1f5f9] ${box}`}>
        <span
          className={`rounded-full ring-2 ring-white ${large ? "size-5" : "size-4"} ${pisteDot(spot.difficulty)}`}
        />
      </span>
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center bg-[#fff1eb] text-[#ff5a1f] ${box}`}
    >
      {spot.kind === "food" ? <Utensils className={glyph} /> : <Mountain className={glyph} />}
    </span>
  );
}

const FILTERS: { id: RdvFilter; label: string }[] = [
  { id: "all", label: "Tout" },
  { id: "food", label: "Restos" },
  { id: "lift", label: "Remontées" },
  { id: "piste", label: "Pistes" },
];

export function RdvPicker({
  onPropose,
  onClose,
  compact = false,
}: {
  compact?: boolean;
  onPropose: (spot: RdvSpot, time: string | null) => Promise<boolean>;
  onClose?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RdvFilter>("all");
  const [picked, setPicked] = useState<RdvSpot | null>(null);
  const [timeId, setTimeId] = useState<string | null>(null);
  const [choices, setChoices] = useState(() => rdvTimeChoices());
  const [sending, setSending] = useState(false);

  const results = useMemo(() => searchRdvSpots(query, filter, 40), [query, filter]);

  const pick = (spot: RdvSpot) => {
    setPicked(spot);
    setTimeId(null);
    setChoices(rdvTimeChoices());
  };

  const send = async () => {
    if (!picked || sending) return;
    setSending(true);
    try {
      const choice = choices.find((c) => c.id === timeId) ?? null;
      const ok = await onPropose(picked, resolveRdvTime(choice));
      if (ok) {
        setPicked(null);
        setQuery("");
        setTimeId(null);
        onClose?.();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#bae6fd] bg-white p-2.5 text-[#0b1f3a] shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-bold">
          <MapPin className="size-4 text-[#ff5a1f]" />
          {picked ? "On se retrouve ici ?" : "Choisir un point de rencontre"}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le choix du point de rencontre"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f4f8fc] text-[#475b74] active:scale-95"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {picked ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2.5 rounded-xl bg-[#f4f8fc] p-2">
            <RdvIcon spot={picked} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{picked.name}</p>
              <p className="truncate text-xs font-medium text-[#64748b]">{picked.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setPicked(null)}
              className="min-h-10 shrink-0 rounded-xl px-2.5 text-xs font-bold text-[#0369a1] active:scale-95"
            >
              Changer
            </button>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#64748b]">Quand ? (facultatif)</p>
            <div className="grid grid-cols-2 gap-1.5">
              {choices.map((c) => {
                const on = timeId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTimeId(on ? null : c.id)}
                    className={`min-h-11 rounded-xl border px-2 text-sm font-bold transition active:scale-[0.98] ${
                      on
                        ? "border-[#0b1f3a] bg-[#0b1f3a] text-white"
                        : "border-[#d9e5f2] bg-white text-[#0b1f3a]"
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={() => void send()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ff5a1f] px-3 text-sm font-bold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
          >
            <Send className="size-4" />
            {sending ? "Envoi…" : "Proposer ce rendez-vous"}
          </button>
        </div>
      ) : (
        <>
          <div className="flex min-h-12 items-center gap-2 rounded-xl border border-[#d9e5f2] bg-[#f4f8fc] px-3 focus-within:border-[#0ea5e9] focus-within:bg-white">
            <Search className="size-4 shrink-0 text-[#64748b]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Resto, remontée ou piste…"
              aria-label="Chercher un point de rencontre"
              className="min-w-0 flex-1 bg-transparent text-base font-medium text-[#0b1f3a] placeholder:text-[#94a3b8] outline-none"
            />
          </div>
          <div className="mt-2 flex gap-1.5 overflow-x-auto">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`min-h-9 shrink-0 rounded-full px-3 text-xs font-bold transition active:scale-95 ${
                  filter === f.id ? "bg-[#0b1f3a] text-white" : "bg-[#f4f8fc] text-[#475b74]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className={`mt-2 space-y-1 overflow-y-auto ${compact ? "max-h-40" : "max-h-56"}`}>
            {results.length === 0 ? (
              <p className="py-4 text-center text-sm text-[#94a3b8]">Aucun lieu trouvé</p>
            ) : (
              results.map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => pick(spot)}
                  className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left hover:bg-[#f4f8fc] active:bg-[#e0f2fe]"
                >
                  <RdvIcon spot={spot} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{spot.name}</span>
                    <span className="block truncate text-xs font-medium text-[#64748b]">
                      {spot.subtitle}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function RdvCard({
  rdv,
  proposer,
  isMe,
  replied,
  onGo,
  onComing,
}: {
  rdv: Rdv;
  proposer: string;
  isMe: boolean;
  replied: boolean;
  onGo?: (spot: RdvSpot) => void;
  onComing: () => Promise<unknown>;
}) {
  const [sending, setSending] = useState(false);
  const { spot, time } = rdv;
  return (
    <div className="w-full max-w-[320px] rounded-2xl border-2 border-[#ffd2bf] bg-white p-2.5 text-[#0b1f3a] shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tracking-wide text-[#ea4e14] uppercase">
          <MapPin className="size-3.5" />
          Rendez-vous
        </span>
        {time && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0b1f3a] px-2.5 py-1 text-xs font-bold text-white">
            <Clock className="size-3.5 text-[#7dd3fc]" />
            {time}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2.5">
        <RdvIcon spot={spot} large />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base leading-tight font-extrabold">{spot.name}</p>
          <p className="truncate text-xs font-medium text-[#64748b]">{spot.subtitle}</p>
          <p className="mt-0.5 truncate text-xs font-semibold text-[#475b74]">
            {isMe ? "Proposé par toi" : `Proposé par ${proposer}`}
          </p>
        </div>
      </div>
      <div className={`mt-2.5 grid gap-2 ${isMe || !onGo ? "grid-cols-1" : "grid-cols-2"}`}>
        {onGo && (
          <button
            type="button"
            onClick={() => onGo(spot)}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0b1f3a] px-2 text-sm font-bold text-white active:scale-[0.98]"
          >
            <Navigation className="size-4 text-[#38bdf8]" />Y aller
          </button>
        )}
        {!isMe && (
          <button
            type="button"
            disabled={replied || sending}
            onClick={async () => {
              setSending(true);
              try {
                await onComing();
              } finally {
                setSending(false);
              }
            }}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-bold active:scale-[0.98] ${
              replied
                ? "bg-emerald-100 text-emerald-800"
                : "bg-[#ff5a1f] text-white disabled:opacity-60"
            }`}
          >
            {replied ? <Check className="size-4" /> : <Hand className="size-4" />}
            {replied ? "C'est dit !" : "J'arrive"}
          </button>
        )}
      </div>
    </div>
  );
}
