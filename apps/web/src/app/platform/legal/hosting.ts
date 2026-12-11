/** What Orbit's own documents say differently by how this build is hosted. */
export interface Hosting {
  /** The site lives in a folder of a host it shares with other sites (the path form of addresses). */
  readonly sharedAddress: boolean;
}

/** The paragraph under "Preview": what is true of this build, and no more. */
export const PREVIEW_WORDS = ({ sharedAddress }: Hosting): string =>
  sharedAddress
    ? 'This is a preview instance. It shares its web address with other sites and has no backups. Do not enter real appraisals.'
    : 'This is a preview instance. It has no backups. Do not enter real appraisals.';
