import {
  AGREEMENT_VERSIONS,
  RETENTION_DEFAULT,
  type RegistrationDeclaration,
} from '@orbit360/contract';

/** A declaration that passes, for the tests that register an organisation against the local harness. */
export const TEST_DECLARATION: RegistrationDeclaration = {
  inSingapore: true,
  terms: AGREEMENT_VERSIONS.terms,
  dpa: AGREEMENT_VERSIONS.dpa,
  officer: { name: 'Data protection officer', email: 'dpo@orbit.test' },
  retentionMonths: RETENTION_DEFAULT,
};
