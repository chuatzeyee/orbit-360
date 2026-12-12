// What a registration says since Orbit is offered in Singapore only: that the
// organisation is there, which versions of the terms and of the data
// processing agreement it accepts, and whom its members ask about their data.
// The officer is invented, as every person of the tests is.

/** The versions the migrations name as current. A test compares them with the catalogue. */
export const AGREEMENTS = { terms: 'sg-3', dpa: 'sg-3' } as const;

export const OFFICER = { name: 'Data Protection Officer', email: 'dpo@orbit.test' } as const;

/** A declaration that passes, as an object: change or remove a part to test its refusal. */
export function declared(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { inSingapore: true, ...AGREEMENTS, officer: { ...OFFICER }, retentionMonths: 24, ...extra };
}

/** The same as the text create_workspace takes. */
export function declaration(extra: Record<string, unknown> = {}): string {
  return JSON.stringify(declared(extra));
}

/** The header the hosted gateway writes. Locally nothing writes it, so a test sends it. */
export const from = (country: string): { headers: Record<string, string> } => ({
  headers: { 'cf-ipcountry': country },
});
