"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * The AppShell header exposes one slot element so a screen (the calendar) can
 * render its own actions in the top bar with a portal.
 */
const TopBarSlotContext = createContext<HTMLElement | null>(null);

export function TopBarSlotProvider({
  value,
  children,
}: {
  value: HTMLElement | null;
  children: ReactNode;
}) {
  return (
    <TopBarSlotContext.Provider value={value}>
      {children}
    </TopBarSlotContext.Provider>
  );
}

export function useTopBarSlot(): HTMLElement | null {
  return useContext(TopBarSlotContext);
}
