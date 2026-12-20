/**
 * Trajectory Drift & Alignment Calculator for Future You.
 * Pure client-side mathematical scoring engine computing habit vectors and composite scores.
 */

import {
  CheckInLog,
  HabitDriftVector,
  DriftStatus,
  ExerciseFrequency,
  HabitsData,
  TimeData,
  MoneyData,
  HabitLever,
} from '@/types';

export interface BaselineHabitInputs {
  habits?: Partial<HabitsData>;
  time?: Partial<TimeData>;
  money?: Partial<MoneyData>;
}

/**
 * Numeric weekly days conversion for categorical exercise frequencies.
 */
export function frequencyToDays(freq: ExerciseFrequency): number {
  switch (freq) {
    case 'daily':
      return 6;
    case 'weekly':
      return 3;
    case 'rarely':
      return 1;
    case 'never':
    default:
      return 0;
  }
}

/**
 * Computes directional progress ratio from baseline to target.
 */
export function computeProgress(
  actual: number,
  baseline: number,
  target: number,
  isLowerBetter = false
): number {
  if (!Number.isFinite(actual) || !Number.isFinite(baseline) || !Number.isFinite(target)) {
    return 0;
  }

  if (isLowerBetter) {
    if (baseline <= target) {
      return actual <= target ? 1.0 : 0.0;
    }
    return (baseline - actual) / (baseline - target);
  }

  if (baseline >= target) {
    return actual >= target ? 1.0 : 0.0;
  }

  return (actual - baseline) / (target - baseline);
}

/**
 * Categorizes a drift percentage into discrete alignment statuses.
 */
export function determineStatus(percentage: number): DriftStatus {
  if (percentage > 110) {
    return 'surpassing';
  }
  if (percentage >= 75) {
    return 'aligned';
  }
  return 'drifting_current';
}

/**
 * Resolves a realistic target from a habit lever while ignoring extreme default UI slider bounds
 * (e.g., 12h sleep max, 0h screen min, 100% savings max).
 */
function resolveLeverTarget(
  lever: HabitLever | undefined,
  bound: 'min' | 'max',
  fallback: number,
  isRealistic: (val: number) => boolean
): number {
  if (!lever) return fallback;
  const candidate = lever[bound];
  if (typeof candidate === 'number' && Number.isFinite(candidate) && isRealistic(candidate)) {
    return candidate;
  }
  return fallback;
}

/**
 * Calculates per-habit drift vectors comparing a check-in log against baseline and target values.
 */
export function calculateHabitDriftVectors(
  log: CheckInLog,
  baselineInputs?: BaselineHabitInputs,
  habitLevers?: HabitLever[]
): HabitDriftVector[] {
  const findLever = (id: string) =>
    habitLevers?.find((l) => typeof l?.id === 'string' && l.id.includes(id));

  // 1. Sleep Hours (Higher is better, ignore slider ceiling > 10h)
  const sleepBaseline = baselineInputs?.habits?.sleepHours ?? 6.5;
  const sleepTarget = resolveLeverTarget(findLever('sleep'), 'max', 8.0, (v) => v >= 6 && v <= 10);
  const sleepDriftPct = Math.round(computeProgress(log.sleepHours, sleepBaseline, sleepTarget) * 1000) / 10;

  // 2. Physical Exercise (Higher is better)
  const exerciseBaselineFreq = baselineInputs?.habits?.exerciseFrequency ?? 'rarely';
  const exerciseBaseline = frequencyToDays(exerciseBaselineFreq);
  const exerciseTarget = 5.0;
  const exerciseActual = frequencyToDays(log.exerciseFrequency);
  const exerciseDriftPct =
    Math.round(computeProgress(exerciseActual, exerciseBaseline, exerciseTarget) * 1000) / 10;

  // 3. Screen Time (Lower is better, ignore 0h slider floor)
  const screenBaseline = baselineInputs?.habits?.screenTime ?? 5.0;
  const screenTarget = resolveLeverTarget(findLever('screen'), 'min', 2.0, (v) => v >= 0.5 && v <= 6);
  const screenDriftPct =
    Math.round(computeProgress(log.screenTimeHoursPerDay, screenBaseline, screenTarget, true) * 1000) / 10;

  // 4. Deep Work (Higher is better)
  const studyHrs = baselineInputs?.time?.studyHoursPerWeek ?? 5;
  const workHrs = baselineInputs?.time?.workHoursPerWeek ?? 35;
  const deepWorkBaseline = Math.min(25, Math.max(10, studyHrs + Math.round(workHrs * 0.3)));
  const deepWorkTarget = resolveLeverTarget(findLever('work'), 'max', 35.0, (v) => v >= 10 && v <= 60);
  const deepWorkDriftPct =
    Math.round(computeProgress(log.deepWorkHoursPerWeek, deepWorkBaseline, deepWorkTarget) * 1000) / 10;

  // 5. Savings Rate Percentage (Higher is better, ignore 100% slider ceiling)
  const savingsBaseline = baselineInputs?.money?.savingsRate ?? 10;
  const savingsTarget = resolveLeverTarget(findLever('savings'), 'max', 30.0, (v) => v >= 10 && v <= 70);
  const savingsDriftPct =
    Math.round(computeProgress(log.savingsRatePercentage, savingsBaseline, savingsTarget) * 1000) / 10;

  return [
    {
      habitId: 'sleep-hours',
      label: 'Nightly Sleep',
      baselineValue: sleepBaseline,
      targetValue: sleepTarget,
      actualValue: log.sleepHours,
      unit: 'hrs',
      driftPercentage: sleepDriftPct,
      status: determineStatus(sleepDriftPct),
    },
    {
      habitId: 'exercise-frequency',
      label: 'Physical Exercise',
      baselineValue: exerciseBaseline,
      targetValue: exerciseTarget,
      actualValue: exerciseActual,
      unit: 'days/wk',
      driftPercentage: exerciseDriftPct,
      status: determineStatus(exerciseDriftPct),
    },
    {
      habitId: 'screen-time',
      label: 'Digital Screen Time',
      baselineValue: screenBaseline,
      targetValue: screenTarget,
      actualValue: log.screenTimeHoursPerDay,
      unit: 'hrs/day',
      driftPercentage: screenDriftPct,
      status: determineStatus(screenDriftPct),
    },
    {
      habitId: 'deep-work',
      label: 'Deep Focus Work',
      baselineValue: deepWorkBaseline,
      targetValue: deepWorkTarget,
      actualValue: log.deepWorkHoursPerWeek,
      unit: 'hrs/wk',
      driftPercentage: deepWorkDriftPct,
      status: determineStatus(deepWorkDriftPct),
    },
    {
      habitId: 'savings-rate',
      label: 'Savings Rate',
      baselineValue: savingsBaseline,
      targetValue: savingsTarget,
      actualValue: log.savingsRatePercentage,
      unit: '%',
      driftPercentage: savingsDriftPct,
      status: determineStatus(savingsDriftPct),
    },
  ];
}

/**
 * Calculates a composite 0-100% alignment score across evaluated drift vectors.
 */
export function calculateOverallAlignmentScore(vectors: HabitDriftVector[]): number {
  if (vectors.length === 0) return 0;

  const totalClamped = vectors.reduce((acc, v) => {
    const raw = Number.isFinite(v.driftPercentage) ? v.driftPercentage : 0;
    const clamped = Math.max(0, Math.min(100, raw));
    return acc + clamped;
  }, 0);

  return Math.round(totalClamped / vectors.length);
}

/**
 * Evaluates both drift vectors and overall alignment score for a check-in log.
 */
export function evaluateCheckInDrift(
  log: CheckInLog,
  baselineInputs?: BaselineHabitInputs,
  habitLevers?: HabitLever[]
): { alignmentScore: number; driftVectors: HabitDriftVector[] } {
  const driftVectors = calculateHabitDriftVectors(log, baselineInputs, habitLevers);
  const alignmentScore = calculateOverallAlignmentScore(driftVectors);
  return { alignmentScore, driftVectors };
}
