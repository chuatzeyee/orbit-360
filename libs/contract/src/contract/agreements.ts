/**
 * Orbit wire contract: the agreement an organisation accepts.
 *
 * The terms and the data processing agreement each have a version name. The
 * database records the names an organisation accepted (`app.agreement_versions`
 * holds the ones in force; a test of the database compares the two). The
 * texts live in the web client; each is held to the SHA-256 here by a test,
 * so a changed text needs a new version. `sg-1` was a draft that no
 * organisation accepted: it was never published, so its hash is not kept.
 */
export const AGREEMENT_VERSIONS = {
  terms: 'sg-2',
  dpa: 'sg-2',
} as const;

/** The SHA-256, in hexadecimal, of each text as JSON, by its version. */
export const AGREEMENT_HASHES = {
  terms: {
    'sg-2': 'd8e9ba6513c5c74eab0ee14fd45938bd95f01272e290d8ecc235fd07f2fb280f',
  },
  dpa: {
    'sg-2': 'e075b5c551627734c7bf534957a2ea8135a9e76ede24623e4ef55fb8ed72d329',
  },
} as const;
