"use client";

import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useEventMutations } from "@/hooks/use-planning";
import { ApiClientError } from "@/lib/api-client";
import {
  flattenPlanSessions,
  planSessionToEventInput,
  type PlanWeek,
} from "@/lib/plan-templates";

export type AddPlanState =
  | { status: "idle" }
  | { status: "adding"; added: number; total: number; note: string | null }
  | { status: "success"; added: number; total: number; message: string }
  | { status: "error"; added: number; total: number; message: string };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Add every non-rest session in a plan to the intervals.icu calendar, one
 * event at a time. The proxy allows 30 writes a minute, so long plans pause
 * and continue when the server asks them to wait.
 */
export function usePlanCalendar() {
  const { createEvent } = useEventMutations();
  const queryClient = useQueryClient();
  const [state, setState] = useState<AddPlanState>({ status: "idle" });
  const busyRef = useRef(false);

  const reset = useCallback(() => {
    if (busyRef.current) return;
    setState({ status: "idle" });
  }, []);

  const addPlan = useCallback(
    async (weeks: readonly PlanWeek[], planTitle?: string) => {
      if (busyRef.current) return;
      const sessions = flattenPlanSessions(weeks);
      if (sessions.length === 0) {
        setState({
          status: "error",
          added: 0,
          total: 0,
          message: "This plan has no sessions to add.",
        });
        return;
      }

      busyRef.current = true;
      let added = 0;
      setState({ status: "adding", added: 0, total: sessions.length, note: null });

      try {
        for (const session of sessions) {
          const converted = planSessionToEventInput(session);
          if (!converted.ok) throw new Error(converted.message);

          let succeeded = false;
          for (let attempt = 0; attempt < 3 && !succeeded; attempt += 1) {
            try {
              await createEvent({ input: converted.input });
              succeeded = true;
            } catch (error) {
              if (
                error instanceof ApiClientError &&
                error.status === 429 &&
                attempt < 2
              ) {
                const waitSeconds = Math.max(
                  1,
                  Math.min(90, error.retryAfterSeconds ?? 30),
                );
                setState({
                  status: "adding",
                  added,
                  total: sessions.length,
                  note: `The calendar allows 30 new events a minute. Waiting ${waitSeconds} s before adding the rest...`,
                });
                await sleep(waitSeconds * 1_000);
                setState({
                  status: "adding",
                  added,
                  total: sessions.length,
                  note: null,
                });
                continue;
              }
              throw error;
            }
          }
          if (!succeeded) throw new Error("Could not add this session.");
          added += 1;
          setState({
            status: "adding",
            added,
            total: sessions.length,
            note: null,
          });
        }

        setState({
          status: "success",
          added,
          total: sessions.length,
          message: `Added ${added} session${added === 1 ? "" : "s"}${
            planTitle ? ` from "${planTitle}"` : ""
          } to your calendar.`,
        });
        void queryClient.invalidateQueries({ queryKey: ["calendar"] });
      } catch (caught) {
        const reason =
          caught instanceof ApiClientError
            ? ` ${caught.message}`
            : caught instanceof Error && caught.message
              ? ` ${caught.message}`
              : "";
        setState({
          status: "error",
          added,
          total: sessions.length,
          message:
            added > 0
              ? `Added ${added} of ${sessions.length} sessions. The rest could not be added.${reason}`
              : `Could not add the plan to your calendar.${reason}`,
        });
        if (added > 0) {
          void queryClient.invalidateQueries({ queryKey: ["calendar"] });
        }
      } finally {
        busyRef.current = false;
      }
    },
    [createEvent, queryClient],
  );

  return { state, addPlan, reset };
}
