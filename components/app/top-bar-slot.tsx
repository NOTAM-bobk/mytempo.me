"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

type TopBarSlots = {
  /** Leading area beside the brand. The calendar puts its view switcher here. */
  leading: HTMLElement | null;
  /** Right side of the top bar. The calendar puts its action buttons here. */
  actions: HTMLElement | null;
};

const EMPTY_SLOTS: TopBarSlots = { leading: null, actions: null };
const TopBarSlotContext = createContext<TopBarSlots>(EMPTY_SLOTS);

export function TopBarSlotProvider({
  leading = null,
  actions = null,
  children,
}: {
  leading?: HTMLElement | null;
  actions?: HTMLElement | null;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ leading, actions }), [leading, actions]);
  return (
    <TopBarSlotContext.Provider value={value}>
      {children}
    </TopBarSlotContext.Provider>
  );
}

export function useTopBarSlot(): HTMLElement | null {
  return useContext(TopBarSlotContext).actions;
}

export function useTopBarLeadingSlot(): HTMLElement | null {
  return useContext(TopBarSlotContext).leading;
}
