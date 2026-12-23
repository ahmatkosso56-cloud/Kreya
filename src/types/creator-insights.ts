export type CreatorCustomer = {
  id: string;
  name: string;
  /** Contenus acquis chez ce créateur, gratuits compris. */
  itemCount: number;
  items: string[];
  /** Montants payés, par devise : un client peut payer en XOF puis en XAF. */
  spent: { currency: string; amount: number }[];
  firstAt: string;
  lastAt: string;
};

export type CreatorTrophy = {
  id: string;
  icon: string;
  title: string;
  description: string;
  current: number;
  target: number;
  achieved: boolean;
};

export type OnboardingStepId = 'profile' | 'content' | 'community' | 'live' | 'sale';
export type OnboardingStep = { id: OnboardingStepId; done: boolean };
export type CreatorOnboarding = { steps: OnboardingStep[]; shopSlug: string | null };
