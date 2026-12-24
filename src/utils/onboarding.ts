import { loadVersioned, saveVersioned, removeStored } from './storage';

export const ONBOARDING_KEY = 'dualmind.onboarding';
const ONBOARDING_VERSION = 1;

export interface OnboardingStep {
  id: string;
  text: string;
  /** Question sent to the chat by "Ask in chat" */
  ask: string;
}
export interface OnboardingGroup {
  title: string;
  steps: OnboardingStep[];
}

export const ONBOARDING_GROUPS: OnboardingGroup[] = [
  {
    title: 'IT setup',
    steps: [
      { id: 'it-laptop', text: 'Receive and sign for your laptop', ask: 'How do I get my laptop as a new joiner?' },
      { id: 'it-email', text: 'Log in to your work email and set up two-factor login', ask: 'How do I set up my work email and two-factor authentication?' },
      { id: 'it-vpn', text: 'Install the VPN and check it connects', ask: 'How do I set up the VPN?' },
      { id: 'it-wifi', text: 'Connect to the office Wi-Fi', ask: 'How do I connect to the office Wi-Fi?' },
    ],
  },
  {
    title: 'HR forms',
    steps: [
      { id: 'hr-docs', text: 'Submit ID, address proof and education documents', ask: 'Which documents do I need to submit when I join?' },
      { id: 'hr-bank', text: 'Share bank details for payroll', ask: 'How do I add my bank details for salary?' },
      { id: 'hr-pf', text: 'Fill the PF / tax declaration forms', ask: 'How do I fill the PF and tax forms?' },
      { id: 'hr-emergency', text: 'Add an emergency contact', ask: 'How do I add an emergency contact?' },
    ],
  },
  {
    title: 'Policies to read',
    steps: [
      { id: 'pol-leave', text: 'Leave policy', ask: 'What is the leave policy?' },
      { id: 'pol-conduct', text: 'Code of conduct', ask: 'What is the code of conduct?' },
      { id: 'pol-security', text: 'Information security policy', ask: 'What is the information security policy?' },
      { id: 'pol-wfh', text: 'Work from home policy', ask: 'What is the work from home policy?' },
    ],
  },
];

const allIds = new Set(ONBOARDING_GROUPS.flatMap((g) => g.steps.map((s) => s.id)));

export function onboardingProgress(done: string[]): { done: number; total: number } {
  return { done: done.filter((id) => allIds.has(id)).length, total: allIds.size };
}

export function toggleStep(done: string[], id: string): string[] {
  return done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
}

/** Ticked step ids; ids that are no longer part of the checklist are dropped. */
export function loadOnboarding(): string[] {
  const { value } = loadVersioned<string[]>(ONBOARDING_KEY, ONBOARDING_VERSION, (d) =>
    Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string' && allIds.has(x)) : null);
  return value ?? [];
}

export function saveOnboarding(done: string[]): void {
  if (done.length === 0) removeStored(ONBOARDING_KEY);
  else saveVersioned(ONBOARDING_KEY, ONBOARDING_VERSION, done);
}
