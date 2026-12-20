'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { useOnboardingStore } from '@/stores';
import { validateStep, validateAll } from '@/lib/validation';
import { WizardProgress } from './wizard-progress';
import { StepWrapper } from './step-wrapper';
import { WizardNav } from './wizard-nav';
import {
  GoalsStep,
  HabitsStep,
  TimeStep,
  MoneyStep,
  SkillsStep,
  FearsValuesStep,
} from './steps';
import { ONBOARDING_STEPS, TOTAL_STEPS } from './constants';
import { cn } from '@/lib/utils';

export interface OnboardingWizardProps {
  className?: string;
  onComplete?: () => void;
}

/**
 * Main coordinator for the 6-step Future You onboarding flow.
 * Manages step sequence, directional transitions, progress synchronization, and step content slots.
 */
export function OnboardingWizard({
  className,
  onComplete,
}: OnboardingWizardProps): React.JSX.Element {
  const currentStep = useOnboardingStore((state) => state.currentStep);
  const nextStep = useOnboardingStore((state) => state.nextStep);
  const prevStep = useOnboardingStore((state) => state.prevStep);
  const setCurrentStep = useOnboardingStore((state) => state.setCurrentStep);
  const getOnboardingData = useOnboardingStore((state) => state.getOnboardingData);
  const setCompleted = useOnboardingStore((state) => state.setCompleted);
  const router = useRouter();

  const [mounted, setMounted] = useState<boolean>(false);
  const [direction, setDirection] = useState<number>(0);
  const [stepErrors, setStepErrors] = useState<string[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const safeStep = currentStep;
  const currentMeta = ONBOARDING_STEPS[safeStep - 1] || ONBOARDING_STEPS[0];

  if (!mounted) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading onboarding wizard"
        className={cn('w-full max-w-3xl mx-auto space-y-6 sm:space-y-8', className)}
      >
        <div className="h-12 rounded-xl bg-bg-secondary border border-border-primary animate-pulse" />
        <div className="h-80 rounded-2xl bg-bg-secondary border border-border-primary animate-pulse" />
      </div>
    );
  }

  const handleNext = () => {
    const data = getOnboardingData();
    const result = validateStep(safeStep, data);

    if (!result.isValid) {
      setStepErrors(result.errors);
      return;
    }

    setStepErrors([]);
    if (safeStep < TOTAL_STEPS) {
      setDirection(1);
      nextStep();
    } else {
      const fullValidation = validateAll(data);
      if (!fullValidation.isValid) {
        const firstInvalidStep = Number(Object.keys(fullValidation.errorsByStep)[0]);
        setDirection(-1);
        setCurrentStep(firstInvalidStep);
        setStepErrors(fullValidation.errorsByStep[firstInvalidStep] || []);
        return;
      }

      setCompleted(true);
      onComplete?.();
      router.push('/generate');
    }
  };

  const handleBack = () => {
    setStepErrors([]);
    if (safeStep > 1) {
      setDirection(-1);
      prevStep();
    }
  };

  const handleStepClick = (targetStep: number) => {
    if (targetStep !== safeStep) {
      setStepErrors([]);
      setDirection(targetStep > safeStep ? 1 : -1);
      setCurrentStep(targetStep);
    }
  };

  return (
    <div className={cn('w-full max-w-3xl mx-auto space-y-6 sm:space-y-8', className)}>
      <WizardProgress
        currentStep={safeStep}
        totalSteps={TOTAL_STEPS}
        onStepClick={handleStepClick}
      />

      <StepWrapper
        stepNumber={safeStep}
        title={currentMeta.title}
        subtitle={currentMeta.subtitle}
        description={currentMeta.description}
        direction={direction}
      >
        <div className="py-4 min-h-[220px]">
          {safeStep === 1 && <GoalsStep />}
          {safeStep === 2 && <HabitsStep />}
          {safeStep === 3 && <TimeStep />}
          {safeStep === 4 && <MoneyStep />}
          {safeStep === 5 && <SkillsStep />}
          {safeStep === 6 && <FearsValuesStep />}
        </div>

        {stepErrors.length > 0 && (
          <div
            role="alert"
            aria-live="polite"
            className="p-3.5 mb-4 rounded-xl border border-accent-danger/50 bg-accent-danger/10 text-accent-danger space-y-1.5"
          >
            <div className="flex items-center gap-2 font-semibold text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Please address the following before continuing:</span>
            </div>
            <ul className="list-disc list-inside text-xs space-y-0.5 text-text-primary/90 pl-1">
              {stepErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <WizardNav
          currentStep={safeStep}
          totalSteps={TOTAL_STEPS}
          onBack={handleBack}
          onNext={handleNext}
        />
      </StepWrapper>
    </div>
  );
}
