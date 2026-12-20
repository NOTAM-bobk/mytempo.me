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
  /** Framed image with a cream tile behind the hare. */
  src: string;
  /** Transparent cutout, for places where the hare sits on the page itself. */
  cutoutSrc: string;
};

const MASCOT_POSE_META: Record<MascotPose, MascotPoseMeta> = {
  rest: {
    label: "Rest",
    action: "Taking a breather",
    src: "/icons/mascot/rest.jpg",
    cutoutSrc: "/icons/mascot/rest.png",
  },
  run: {
    label: "Run",
    action: "Out for a run",
    src: "/icons/mascot/run.jpg",
    cutoutSrc: "/icons/mascot/run.png",
  },
  stretch: {
    label: "Stretch",
    action: "Warming up",
    src: "/icons/mascot/stretch.jpg",
    cutoutSrc: "/icons/mascot/stretch.png",
  },
  sleep: {
    label: "Sleep",
    action: "Recharging",
    src: "/icons/mascot/sleep.jpg",
    cutoutSrc: "/icons/mascot/sleep.png",
  },
  cheer: {
    label: "Cheer",
    action: "Celebrating",
    src: "/icons/mascot/cheer.jpg",
    cutoutSrc: "/icons/mascot/cheer.png",
  },
  wave: {
    label: "Wave",
    action: "Saying hello",
    src: "/icons/mascot/wave.jpg",
    cutoutSrc: "/icons/mascot/wave.png",
  },
  think: {
    label: "Think",
    action: "Working it out",
    src: "/icons/mascot/think.jpg",
    cutoutSrc: "/icons/mascot/think.png",
  },
  plan: {
    label: "Map",
    action: "Plotting the route",
    src: "/icons/mascot/plan.jpg",
    cutoutSrc: "/icons/mascot/plan.png",
  },
  search: {
    label: "Search",
    action: "Looking for clues",
    src: "/icons/mascot/search.jpg",
    cutoutSrc: "/icons/mascot/search.png",
  },
  oops: {
    label: "Oops",
    action: "Scratching its head",
    src: "/icons/mascot/oops.jpg",
    cutoutSrc: "/icons/mascot/oops.png",
  },
};

export function mascotPoseMeta(pose: MascotPose | undefined): MascotPoseMeta {
  return MASCOT_POSE_META[pose ?? DEFAULT_MASCOT_POSE] ?? MASCOT_POSE_META.rest;
}
