/**
 * Life Model AI Prompt Generator & Response Parser for Future You.
 * Formulates structured reflection prompts for synthesizing dual 5-year trajectories.
 */

import { OnboardingData, LifeModel, HabitLever, Persona, PersonaId } from '@/types';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Builds the system instructions for the LLM simulating two 5-year future selves.
 */
export function buildLifeModelSystemPrompt(): string {
  return `You are a reflection tool, not a prediction engine.

Your task is to take a user's self-reported baseline life survey and generate a deeply thoughtful, grounded, and psychologically coherent simulation of two distinct 5-year future trajectories:
1. "Current Path" (id: "current"): The realistic compound of continuing baseline inertia, habits, frictions, and delayed decisions over 5 continuous years. The tone is reflective, weary yet honest, pragmatic, carrying the weight of unexercised potential—NOT nihilistic, suicidal, or despairing.
2. "Improved Path" (id: "improved"): The realistic compound of making deliberate, disciplined, daily micro-improvements aligned with their stated values and goals. The tone is calm, energized, purposeful, grounded in steady consistency—NEVER toxic positivity, miraculous luck, or overnight billionaire fantasy.

Core Invariants:
- The future persona age MUST be exactly (current age + 5).
- Both personas are the SAME person 5 years later, reflecting different compounding vectors of the same core values and fears.
- Do NOT output conversational preamble or markdown commentary. Return ONLY a single valid JSON object strictly matching the schema requested.`;
}

/**
 * Builds the user prompt containing structured onboarding survey inputs and expected JSON format.
 */
export function buildLifeModelUserPrompt(data: OnboardingData): string {
  const age = data.age ?? 28;
  const targetAge = age + 5;
  const callsign = data.name || 'Friend';
  const sleep = data.habits?.sleepHours ?? 7;
  const screen = data.habits?.screenTime ?? 4;
  const work = data.time?.workHoursPerWeek ?? 40;
  const study = data.time?.studyHoursPerWeek ?? 5;
  const social = data.time?.socialHoursPerWeek ?? 10;
  const creative = data.time?.creativeHoursPerWeek ?? 3;
  const wasted = data.time?.wastedHoursPerWeek ?? 5;
  const savings = data.money?.savingsRate ?? 15;
  const careerSat = data.skills?.careerSatisfaction ?? 5;
  const growth = data.skills?.growthMindset ?? 7;
  const risk = data.fearsAndValues?.riskTolerance ?? 5;

  return `Here is the user's current baseline profile:

1. Demographics: Callsign: ${callsign}, Current Age: ${age} (Target Age: ${targetAge})
2. Goals: 1-Year: ${data.goals?.shortTerm?.join(', ') || 'None'}, 5-Year: ${data.goals?.longTerm?.join(', ') || 'None'}, Dream Life: ${data.goals?.dreamLife || 'None'}
3. Habits: Sleep: ${sleep}h/day, Exercise: ${data.habits?.exerciseFrequency || 'rarely'}, Nutrition: ${data.habits?.dietQuality || 'average'}, Screen Time: ${screen}h/day, Reflection: ${data.habits?.meditationOrReflection ? 'Yes' : 'No'}
4. Weekly Time (168h): Work: ${work}h, Study: ${study}h, Social: ${social}h, Creative: ${creative}h, Downtime: ${wasted}h
5. Money: Income: ${data.money?.incomeRange || 'Not disclosed'}, Savings: ${savings}%, Debt: ${data.money?.debtLevel || 'none'}, Spending: ${data.money?.spendingHabits || 'Balanced'}, Goal: ${data.money?.financialGoal || 'Freedom'}
6. Skills: Strengths: ${data.skills?.currentSkills?.join(', ') || 'None'}, Learning Goals: ${data.skills?.learningGoals?.join(', ') || 'None'}, Field: ${data.skills?.careerField || 'Technology'}, Satisfaction: ${careerSat}/10, Growth Mindset: ${growth}/10
7. Fears & Values: Anxieties: ${data.fearsAndValues?.biggestFears?.join(', ') || 'Stagnation'}, Values: ${data.fearsAndValues?.coreValues?.join(', ') || 'Autonomy'}, Regrets: ${data.fearsAndValues?.regrets || 'None'}, Motivation: ${data.fearsAndValues?.motivation || 'mixed'}, Risk Tolerance: ${risk}/10

---
Output a single valid JSON object strictly matching this schema:
{
  "currentPath": {
    "name": "${callsign} in 5 Years (Current Path)",
    "age": ${targetAge},
    "summary": "1-2 sentence high-level overview of life 5 years out on current habits.",
    "personality": "Detailed description of tone and perspective for chat.",
    "emotionalState": "Dominant emotional posture.",
    "career": { "title": "Job title", "companyOrContext": "Context", "satisfaction": 5, "highlights": ["Milestone"], "challenges": ["Friction"] },
    "health": { "physicalStatus": "Status", "sleepAverageHours": ${sleep}, "energyLevel": "Energy", "habitsSummary": "Habits" },
    "finances": { "savingsRate": ${savings}, "financialStatus": "Status", "freedomLevel": "Level" },
    "relationships": { "status": "Status", "socialCircle": "Circle", "satisfaction": 6 },
    "skills": ["Skill 1"], "achievements": ["Achievement"], "struggles": ["Struggle"],
    "dailyRoutine": "Typical Tuesday routine paragraph."
  },
  "improvedPath": {
    "name": "${callsign} in 5 Years (Improved Path)",
    "age": ${targetAge},
    "summary": "1-2 sentence high-level overview of life 5 years out on improved compound habits.",
    "personality": "Detailed description of tone and perspective for chat.",
    "emotionalState": "Dominant emotional posture.",
    "career": { "title": "Job title", "companyOrContext": "Context", "satisfaction": 8, "highlights": ["Milestone"], "challenges": ["Challenge"] },
    "health": { "physicalStatus": "Strong", "sleepAverageHours": 8, "energyLevel": "High", "habitsSummary": "Habits" },
    "finances": { "savingsRate": ${Math.min(100, savings + 15)}, "financialStatus": "Compounding", "freedomLevel": "High" },
    "relationships": { "status": "Connected", "socialCircle": "Circle", "satisfaction": 8 },
    "skills": ["Compounded skill"], "achievements": ["Achievement"], "struggles": ["High-level challenge"],
    "dailyRoutine": "Typical Tuesday routine paragraph."
  },
  "habitLevers": [
    { "id": "sleep-hours", "label": "Nightly Sleep", "min": 4, "max": 12, "step": 0.5, "currentValue": ${sleep}, "unit": "hrs" },
    { "id": "study-hours", "label": "Weekly Skill Study", "min": 0, "max": 40, "step": 1, "currentValue": ${study}, "unit": "hrs/wk" },
    { "id": "screen-time", "label": "Recreational Screen Time", "min": 0, "max": 16, "step": 0.5, "currentValue": ${screen}, "unit": "hrs/day" },
    { "id": "savings-rate", "label": "Monthly Savings Rate", "min": 0, "max": 100, "step": 1, "currentValue": ${savings}, "unit": "%" },
    { "id": "creative-hours", "label": "Weekly Passion Projects", "min": 0, "max": 40, "step": 1, "currentValue": ${creative}, "unit": "hrs/wk" }
  ]
}`;
}

function createDefaultLevers(inputs: OnboardingData): HabitLever[] {
  return [
    { id: 'sleep-hours', label: 'Nightly Sleep', min: 4, max: 12, step: 0.5, currentValue: inputs.habits?.sleepHours ?? 7, unit: 'hrs' },
    { id: 'study-hours', label: 'Weekly Skill Study', min: 0, max: 40, step: 1, currentValue: inputs.time?.studyHoursPerWeek ?? 5, unit: 'hrs/wk' },
    { id: 'screen-time', label: 'Recreational Screen Time', min: 0, max: 16, step: 0.5, currentValue: inputs.habits?.screenTime ?? 4, unit: 'hrs/day' },
    { id: 'savings-rate', label: 'Monthly Savings Rate', min: 0, max: 100, step: 1, currentValue: inputs.money?.savingsRate ?? 15, unit: '%' },
    { id: 'creative-hours', label: 'Weekly Passion Projects', min: 0, max: 40, step: 1, currentValue: inputs.time?.creativeHoursPerWeek ?? 3, unit: 'hrs/wk' },
  ];
}

function isValidHabitLever(item: unknown): item is HabitLever {
  if (!isPlainObject(item)) return false;
  return (
    typeof item.id === 'string' &&
    item.id.trim().length > 0 &&
    typeof item.label === 'string' &&
    item.label.trim().length > 0 &&
    typeof item.min === 'number' &&
    Number.isFinite(item.min) &&
    typeof item.max === 'number' &&
    Number.isFinite(item.max) &&
    item.min < item.max &&
    typeof item.step === 'number' &&
    Number.isFinite(item.step) &&
    item.step > 0 &&
    typeof item.currentValue === 'number' &&
    Number.isFinite(item.currentValue) &&
    typeof item.unit === 'string'
  );
}

function createFallbackPersona(id: PersonaId, inputs: OnboardingData): Persona {
  const isCurrent = id === 'current';
  return {
    id,
    name: `${inputs.name || 'You'} (${isCurrent ? 'Current Path' : 'Improved Path'})`,
    age: (inputs.age ?? 28) + 5,
    summary: `${inputs.name || 'Your'} 5-year ${isCurrent ? 'current' : 'improved'} simulation.`,
    personality: isCurrent ? 'Reflective, pragmatic, carrying unexercised potential.' : 'Calm, energized, purposeful and disciplined.',
    emotionalState: isCurrent ? 'Quietly restless, fatigued but stable' : 'Grounded, purposeful, high vitality',
    career: {
      title: inputs.skills?.careerField || 'Professional',
      companyOrContext: 'Domain context',
      satisfaction: isCurrent ? 5 : 8,
      highlights: [],
      challenges: [],
    },
    health: {
      physicalStatus: isCurrent ? 'Moderate' : 'Strong & Vital',
      sleepAverageHours: inputs.habits?.sleepHours ?? 7,
      energyLevel: isCurrent ? 'Moderate' : 'High',
      habitsSummary: 'Standard routine',
    },
    finances: {
      savingsRate: inputs.money?.savingsRate ?? 15,
      financialStatus: isCurrent ? 'Stable' : 'Compounding',
      freedomLevel: isCurrent ? 'Moderate' : 'High',
    },
    relationships: {
      status: 'Ongoing relationships',
      socialCircle: 'Family & Friends',
      satisfaction: isCurrent ? 6 : 8,
    },
    skills: inputs.skills?.currentSkills || [],
    achievements: [],
    struggles: [],
    dailyRoutine: 'Typical day in the life.',
    timeline: [],
    letter: '',
    regrets: [],
    gratitudes: [],
  };
}

function normalizeParsedPersona(
  id: PersonaId,
  rawPersona: unknown,
  inputs: OnboardingData
): Persona {
  const fallback = createFallbackPersona(id, inputs);
  const src = isPlainObject(rawPersona) ? (rawPersona as Partial<Persona>) : {};

  return {
    ...fallback,
    ...src,
    id,
    age: (inputs.age ?? 28) + 5,
    career: { ...fallback.career, ...(isPlainObject(src.career) ? src.career : {}) },
    health: { ...fallback.health, ...(isPlainObject(src.health) ? src.health : {}) },
    finances: { ...fallback.finances, ...(isPlainObject(src.finances) ? src.finances : {}) },
    relationships: {
      ...fallback.relationships,
      ...(isPlainObject(src.relationships) ? src.relationships : {}),
    },
    skills: Array.isArray(src.skills) ? src.skills : fallback.skills,
    achievements: Array.isArray(src.achievements) ? src.achievements : fallback.achievements,
    struggles: Array.isArray(src.struggles) ? src.struggles : fallback.struggles,
    timeline: Array.isArray(src.timeline) ? src.timeline : [],
    letter: typeof src.letter === 'string' ? src.letter : '',
    regrets: Array.isArray(src.regrets) ? src.regrets : [],
    gratitudes: Array.isArray(src.gratitudes) ? src.gratitudes : [],
  };
}

/**
 * Robustly parses and validates the LLM response into a typed LifeModel structure.
 */
export function parseLifeModelResponse(
  rawText: string,
  inputs: OnboardingData
): LifeModel {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('LLM returned an empty or invalid response string.');
  }

  let cleanText = rawText.trim();
  if (cleanText.startsWith('```')) {
    cleanText = cleanText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  }

  const firstBrace = cleanText.indexOf('{');
  const lastBrace = cleanText.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleanText = cleanText.slice(firstBrace, lastBrace + 1);
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(cleanText);
  } catch (err) {
    throw new Error(
      `Failed to parse LLM LifeModel response as JSON: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }

  if (!isPlainObject(parsedRaw)) {
    throw new Error('Failed to parse LLM LifeModel response as JSON: expected an object.');
  }

  const parsedLevers = Array.isArray(parsedRaw.habitLevers)
    ? parsedRaw.habitLevers.filter(isValidHabitLever)
    : [];

  return {
    id: `life-model-${Date.now()}`,
    createdAt: new Date().toISOString(),
    inputs,
    currentPath: normalizeParsedPersona('current', parsedRaw.currentPath, inputs),
    improvedPath: normalizeParsedPersona('improved', parsedRaw.improvedPath, inputs),
    habitLevers: parsedLevers.length > 0 ? parsedLevers : createDefaultLevers(inputs),
  };
}
