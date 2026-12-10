/** The one normalisation of a password, before any rule. */
export function normalisePassword(password: string): string {
  return password.normalize('NFKC');
}
