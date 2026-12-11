/** What Orbit's own documents say differently by how this build is hosted. */
export interface Hosting {
  /** The site lives in a folder of a host it shares with other sites (the path form of addresses). */
  readonly sharedAddress: boolean;
}

/** The paragraph under "Preview": what is true of this build, and no more. */
export const PREVIEW_WORDS = ({ sharedAddress }: Hosting): string =>
  sharedAddress
    ? 'This is a preview instance, run by one person. It shares its web address with other sites of the same host. It has not yet carried a real review from start to finish, and Orbit cannot restore lost data. An organisation that enters real appraisals does so knowing this, and the data processing agreement applies to whatever it enters.'
    : 'This is a preview instance, run by one person. It has not yet carried a real review from start to finish, and Orbit cannot restore lost data. An organisation that enters real appraisals does so knowing this, and the data processing agreement applies to whatever it enters.';
