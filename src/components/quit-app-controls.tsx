import { useEffect, useRef, useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { MapPinOff, Pause, Power, Users } from "lucide-react";
import { GlacierLogo } from "@/components/glacier-logo";
import { getIsolaNative } from "@/lib/native-bridge";

export function QuitAppButton({ onConfirm }: { onConfirm: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirmed = useRef(false);
  const openedAt = useRef(0);

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (next) {
          confirmed.current = false;
          openedAt.current = Date.now();
        }
        setOpen(next);
      }}
    >
      <AlertDialog.Trigger asChild>
        <button
          type="button"
          aria-label="Quitter l’application"
          className="flex h-12 w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[13px] bg-[#0b1f3a] text-white transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0ea5e9]"
        >
          <Power className="size-[22px]" strokeWidth={2.1} aria-hidden="true" />
          <span className="text-[12px] leading-[14px] font-bold">Quitter</span>
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[45] bg-[#0b1f3a]/45" />
        <AlertDialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-[45] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-slate-200 bg-white px-[18px] pt-[22px] pb-[18px] text-slate-900 shadow-2xl outline-none"
        >
          <div className="mx-auto mb-3.5 flex size-16 items-center justify-center rounded-full bg-red-100 text-red-600">
            <Power className="size-7" strokeWidth={2.1} aria-hidden="true" />
          </div>
          <AlertDialog.Title className="text-center font-display text-[23px] leading-tight font-bold text-[#0b1f3a]">
            Quitter Isola Piste ?
          </AlertDialog.Title>
          <div className="mx-1 mt-5 flex flex-col gap-2.5">
            <div className="flex min-h-10 items-center gap-3 text-[15px] font-semibold text-slate-800">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#0369a1]">
                <Pause className="size-[21px]" strokeWidth={2.1} aria-hidden="true" />
              </span>
              Ta sortie sera mise en pause
            </div>
            <div className="flex min-h-10 items-center gap-3 text-[15px] font-semibold text-slate-800">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#0369a1]">
                <MapPinOff className="size-[21px]" strokeWidth={2.1} aria-hidden="true" />
              </span>
              Ta position ne sera plus partagée
            </div>
            <div className="flex min-h-10 items-center gap-3 text-[15px] font-semibold text-slate-800">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#0369a1]">
                <Users className="size-[21px]" strokeWidth={2.1} aria-hidden="true" />
              </span>
              Tu restes dans ton groupe
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-2.5">
            <AlertDialog.Cancel asChild>
              <button
                type="button"
                disabled={busy}
                className="flex h-[58px] items-center justify-center rounded-[14px] bg-[#0b1f3a] px-3 text-lg font-bold text-white transition active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                Annuler
              </button>
            </AlertDialog.Cancel>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirmed.current || Date.now() - openedAt.current < 350) return;
                confirmed.current = true;
                setBusy(true);
                void onConfirm().finally(() => {
                  setBusy(false);
                  setOpen(false);
                });
              }}
              className="flex h-[58px] items-center justify-center rounded-[14px] bg-red-600 px-3 text-lg font-bold text-white transition active:scale-[0.98] active:bg-red-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Quitter
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function AppOffScreen({ onReopen }: { onReopen: () => void }) {
  useEffect(() => {
    try {
      getIsolaNative()?.setTrackingEnabled?.(false);
    } catch {
      // ignore bridge errors
    }
  }, []);

  return (
    <div
      className="relative flex h-[100dvh] w-full flex-col items-center justify-center px-8 text-center text-[#0b1f3a]"
      style={{ background: "linear-gradient(180deg, #f4f9fd 0%, #e3f1fb 100%)" }}
    >
      <GlacierLogo className="size-28" />
      <h1 className="mt-7 font-display text-[28px] leading-tight font-bold text-[#0b1f3a]">
        Isola Piste est éteinte
      </h1>
      <p className="mt-3 text-lg font-medium text-slate-600">À bientôt sur les pistes !</p>
      <button
        type="button"
        onClick={onReopen}
        className="absolute inset-x-6 bottom-16 mx-auto flex h-[60px] w-[calc(100%-3rem)] max-w-sm items-center justify-center rounded-2xl border-2 border-slate-300 bg-white text-lg font-bold text-[#0b1f3a] shadow-xs transition active:scale-[0.98]"
      >
        Rouvrir Isola Piste
      </button>
    </div>
  );
}
