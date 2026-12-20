/**
 * The golden hare mascot poses. Each pose shows the hare doing a different
 * action, so each page and state can use a pose that fits.
 */
export const MASCOT_POSES = [
  "rest",
  "run",
  "stretch",
  "sleep",
  "cheer",
  "wave",
  "think",
  "plan",
  "search",
  "oops",
] as const;

export type MascotPose = (typeof MASCOT_POSES)[number];

const DEFAULT_MASCOT_POSE: MascotPose = "rest";

/** Pose used by the AI chat until the athlete picks another one. */
export const DEFAULT_CHAT_MASCOT_POSE: MascotPose = "think";

type MascotPoseMeta = {
  /** Short name for pickers and labels. */
  label: string;
  /** What the hare is doing in this pose. */
  action: string;
  /** Local image path under public/. */
  src: string;
};

const MASCOT_POSE_META: Record<MascotPose, MascotPoseMeta> = {
  rest: {
    label: "Rest",
    action: "Taking a breather",
    src: "/icons/mascot/rest.jpg",
  },
  run: {
    label: "Run",
    action: "Out for a run",
    src: "/icons/mascot/run.jpg",
  },
  stretch: {
    label: "Stretch",
    action: "Warming up",
    src: "/icons/mascot/stretch.jpg",
  },
  sleep: {
    label: "Sleep",
    action: "Recharging",
    src: "/icons/mascot/sleep.jpg",
  },
  cheer: {
    label: "Cheer",
    action: "Celebrating",
    src: "/icons/mascot/cheer.jpg",
  },
  wave: {
    label: "Wave",
    action: "Saying hello",
    src: "/icons/mascot/wave.jpg",
  },
  think: {
    label: "Think",
    action: "Working it out",
    src: "/icons/mascot/think.jpg",
  },
  plan: {
    label: "Map",
    action: "Plotting the route",
    src: "/icons/mascot/plan.jpg",
  },
  search: {
    label: "Search",
    action: "Looking for clues",
    src: "/icons/mascot/search.jpg",
  },
  oops: {
    label: "Oops",
    action: "Scratching its head",
    src: "/icons/mascot/oops.jpg",
  },
};

export function mascotPoseMeta(pose: MascotPose | undefined): MascotPoseMeta {
  return MASCOT_POSE_META[pose ?? DEFAULT_MASCOT_POSE] ?? MASCOT_POSE_META.rest;
}
