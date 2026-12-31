import { useRef, useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { LogOut } from "lucide-react";

export function LeaveSessionButton({
  fullWidth,
  onLeave,
}: {
  fullWidth: boolean;
  onLeave: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const left = useRef(false);
  const openedAt = useRef(0);

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          left.current = false;
          openedAt.current = Date.now();
        }
        setOpen(next);
      }}
    >
      <AlertDialog.Trigger asChild>
        <button
          type="button"
          className={`flex min-h-13 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-400 bg-white px-2 py-2 text-center text-sm leading-tight font-semibold text-slate-700 transition active:scale-[0.98] active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 max-[359px]:text-xs ${fullWidth ? "col-span-2" : ""}`}
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          Quitter la session
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[45] bg-[#0b1f3a]/40" />
        <AlertDialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-[45] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl outline-none"
        >
          <AlertDialog.Title className="text-center font-display text-lg font-bold text-slate-950">
            Quitter la session ?
          </AlertDialog.Title>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <AlertDialog.Cancel asChild>
              <button
                type="button"
                className="flex min-h-13 items-center justify-center rounded-xl bg-[#0b1f3a] px-3 text-base font-bold text-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                Rester
              </button>
            </AlertDialog.Cancel>
            <button
              type="button"
              onClick={() => {
                if (left.current || Date.now() - openedAt.current < 400) return;
                left.current = true;
                setOpen(false);
                void onLeave();
              }}
              className="flex min-h-13 items-center justify-center rounded-xl bg-red-600 px-3 text-base font-bold text-white active:scale-[0.98] active:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Quitter
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
