"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

type SettingsModalValue = { close: () => void };

const SettingsModalContext = createContext<SettingsModalValue | null>(null);

/** Set when the settings panel is shown in the popup. */
export function useSettingsModal() {
  return useContext(SettingsModalContext);
}

/**
 * Popup that holds Settings over the current page. Escape, the close button,
 * or a backdrop click go back to that page. When Settings opened after a full
 * page load (a direct visit, refresh, or OAuth return), closing goes to the
 * home page instead.
 */
export function SettingsModal({
  children,
  direct = false,
}: {
  children: ReactNode;
  /** True when there is no in-app page behind the popup to go back to. */
  direct?: boolean;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      if (dialog?.open) dialog.close();
    };
  }, []);

  const close = useCallback(() => {
    if (direct) {
      router.replace("/");
      return;
    }
    if (window.history.length > 1) router.back();
    else router.push("/");
  }, [direct, router]);

  const value = useMemo(() => ({ close }), [close]);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby="settings-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-stretch justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto h-full w-full overflow-y-auto bg-surface text-on-surface sm:h-[min(52rem,calc(100dvh-3rem))] sm:max-w-5xl sm:overflow-hidden sm:rounded-[1.75rem] sm:shadow-panel">
          <SettingsModalContext.Provider value={value}>
            {children}
          </SettingsModalContext.Provider>
        </div>
      </div>
    </dialog>
  );
}
