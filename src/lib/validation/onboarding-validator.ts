/**
 * Client-side validation logic for each step of the Future You onboarding flow.
 */

import { OnboardingData } from '@/types';

export interface StepValidationResult {
  isValid: boolean;
  errors: string[];
}

export interface FullValidationResult {
  isValid: boolean;
  errorsByStep: Record<number, string[]>;
}

function hasNonEmptyEntry(items?: string[]): boolean {
  return Array.isArray(items) && items.some((item) => typeof item === 'string' && item.trim().length > 0);
}

/**
 * Validates a specific onboarding step against domain requirements.
 */
export function validateStep(
  step: number,
  data: OnboardingData
): StepValidationResult {
  const errors: string[] = [];

  switch (step) {
    case 1: {
      if (!data.name || data.name.trim().length < 2) {
        errors.push('Please enter your name or callsign (at least 2 characters).');
      }
      if (!Number.isFinite(data.age) || data.age < 16 || data.age > 100) {
        errors.push('Age must be between 16 and 100.');
      }
      if (!hasNonEmptyEntry(data.goals?.shortTerm) && !hasNonEmptyEntry(data.goals?.longTerm)) {
        errors.push('Please add at least one short-term or 5-year goal.');
      }
      break;
    }

    case 2: {
      if (!Number.isFinite(data.habits?.sleepHours) || data.habits.sleepHours < 4 || data.habits.sleepHours > 14) {
        errors.push('Please specify a nightly sleep duration between 4 and 14 hours.');
      }
      if (!Number.isFinite(data.habits?.screenTime) || data.habits.screenTime < 0 || data.habits.screenTime > 24) {
        errors.push('Recreational screen time must be between 0 and 24 hours.');
      }
      break;
    }

    case 3: {
      const work = data.time?.workHoursPerWeek ?? 0;
      const study = data.time?.studyHoursPerWeek ?? 0;
      const social = data.time?.socialHoursPerWeek ?? 0;
      const creative = data.time?.creativeHoursPerWeek ?? 0;
      const wasted = data.time?.wastedHoursPerWeek ?? 0;

      if ([work, study, social, creative, wasted].some((h) => !Number.isFinite(h) || h < 0)) {
        errors.push('Weekly time allocations must be valid non-negative numbers.');
        break;
      }

      const sleepWeekly = Math.round((data.habits?.sleepHours ?? 7) * 7);
      const totalAllocated = sleepWeekly + work + study + social + creative + wasted;
      if (totalAllocated > 168) {
        errors.push(
          `Your total allocated time (${totalAllocated}h) exceeds the 168 hours available in a week by ${totalAllocated - 168}h.`
        );
      }
      break;
    }

    case 4: {
      if (!data.money?.incomeRange || data.money.incomeRange.trim().length === 0) {
        errors.push('Please select your current annual income bracket.');
      }
      if (
        !Number.isFinite(data.money?.savingsRate) ||
        data.money.savingsRate < 0 ||
        data.money.savingsRate > 100
      ) {
        errors.push('Savings rate must be between 0% and 100%.');
      }
      if (!data.money?.financialGoal || data.money.financialGoal.trim().length < 3) {
        errors.push('Please specify your primary 5-year financial milestone target.');
      }
      break;
    }

    case 5: {
      if (!hasNonEmptyEntry(data.skills?.currentSkills)) {
        errors.push('Please add at least one current strength or capability.');
      }
      if (!data.skills?.careerField || data.skills.careerField.trim().length < 2) {
        errors.push('Please enter or select your primary career domain or discipline.');
      }
      if (
        data.skills?.careerSatisfaction !== undefined &&
        (!Number.isFinite(data.skills.careerSatisfaction) ||
          data.skills.careerSatisfaction < 1 ||
          data.skills.careerSatisfaction > 10)
      ) {
        errors.push('Career satisfaction must be between 1 and 10.');
      }
      if (
        data.skills?.growthMindset !== undefined &&
        (!Number.isFinite(data.skills.growthMindset) ||
          data.skills.growthMindset < 1 ||
          data.skills.growthMindset > 10)
      ) {
        errors.push('Growth mindset rating must be between 1 and 10.');
      }
      break;
    }

    case 6: {
      if (!hasNonEmptyEntry(data.fearsAndValues?.coreValues)) {
        errors.push('Please add at least one core value to anchor your future path.');
      }
      if (!hasNonEmptyEntry(data.fearsAndValues?.biggestFears)) {
        errors.push('Please add at least one primary fear or potential regret you wish to avoid.');
      }
      if (
        data.fearsAndValues?.riskTolerance !== undefined &&
        (!Number.isFinite(data.fearsAndValues.riskTolerance) ||
          data.fearsAndValues.riskTolerance < 1 ||
          data.fearsAndValues.riskTolerance > 10)
      ) {
        errors.push('Risk tolerance must be between 1 and 10.');
      }
      break;
    }

    default:
      break;
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates all 6 steps of the onboarding survey for complete submission.
 */
export function validateAll(data: OnboardingData): FullValidationResult {
  const errorsByStep: Record<number, string[]> = {};
  let overallValid = true;

  for (let step = 1; step <= 6; step++) {
    const res = validateStep(step, data);
    if (!res.isValid) {
      overallValid = false;
      errorsByStep[step] = res.errors;
    }
  }

  return {
    isValid: overallValid,
    errorsByStep,
  };
}
