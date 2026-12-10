import type { PeopleForRules } from '../assignment-rules';

/**
 * TEST SUPPORT ONLY. The invented people of the design, as the rules of an assignment read them: Farah manages
 * Aisha; Aisha manages Ben, Chen, Devi and Ethan; Ben manages Gita and Hao;
 * Imran, Jia Hui and Kumar work in other teams.
 */
export const MANAGER_OF = {
  farah: null,
  aisha: 'farah',
  ben: 'aisha',
  chen: 'aisha',
  devi: 'aisha',
  ethan: 'aisha',
  gita: 'ben',
  hao: 'ben',
  imran: null,
  jiaHui: null,
  kumar: null,
} as const;

export type PersonName = keyof typeof MANAGER_OF;

/** The directory, with any change a test makes laid over it. */
export function people(
  changes: Partial<
    Record<PersonName, { isActive?: boolean; managerId?: PersonName | null }>
  > = {},
): PeopleForRules {
  return new Map(
    (Object.keys(MANAGER_OF) as PersonName[]).map((name) => [
      name,
      { isActive: true, managerId: MANAGER_OF[name], ...changes[name] },
    ]),
  );
}
