export type GarminDay = {
  date: string;
  steps: number | null;
  stepGoal: number | null;
  floors: number | null;
  calories: number | null;
  restingHeartRate: number | null;
  minHeartRate: number | null;
  maxHeartRate: number | null;
  stress: number | null;
  bodyBattery: number | null;
  spo2: number | null;
  sleepSeconds: number | null;
  deepSleepSeconds: number | null;
  lightSleepSeconds: number | null;
  remSleepSeconds: number | null;
  awakeSeconds: number | null;
  sleepScore: number | null;
  hrv: number | null;
  hrvWeeklyAvg: number | null;
  hrvStatus: string | null;
  hrvBaselineLow: number | null;
  hrvBaselineHigh: number | null;
};

export type GarminActivityItem = {
  id: string;
  name: string;
  sport: string;
  startedAt: string;
  distanceMeters: number | null;
  durationSeconds: number | null;
  movingSeconds: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  calories: number | null;
  elevationGainMeters: number | null;
  trainingLoad: number | null;
  averagePower: number | null;
};

export type GarminProfile = {
  displayName: string | null;
};

export type GarminInsights = {
  profile: GarminProfile | null;
  range: { start: string; end: string };
  days: GarminDay[];
  activities: GarminActivityItem[];
  partial: boolean;
  fetchedAt: string;
};

export type GarminConnectResult = {
  profile: GarminProfile;
};

export type RecoveryTone = "good" | "watch" | "neutral";

export type RecoverySignal = {
  id: string;
  title: string;
  detail: string;
  tone: RecoveryTone;
};

export type RecoveryTip = {
  id: string;
  title: string;
  detail: string;
  tone: RecoveryTone;
};

export type RecoveryAverages = {
  sleepSeconds: number | null;
  sleepScore: number | null;
  hrv: number | null;
  restingHeartRate: number | null;
  stress: number | null;
  bodyBattery: number | null;
  spo2: number | null;
  steps: number | null;
  floors: number | null;
  calories: number | null;
};

export type GarminRangeId = "7d" | "14d" | "30d";
