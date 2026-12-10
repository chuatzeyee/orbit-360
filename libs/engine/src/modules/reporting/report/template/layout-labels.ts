import type {
  AnonymityAccountLineView,
  GroupLabels,
  OtherGroupType,
  RaterGroupType,
  ReportGroup,
} from '@orbit360/contract';

/**
 * The words a report names self, the groups and others by (): the product's, or the template's labels where it sets
 * them. Only what is read changes; the wire, files and audit entries keep
 * `SELF`, `MANAGER`, `PEER` and `DIRECT_REPORT`. A group the template does
 * not label keeps the product's words. Without labels every sentence is
 * today's word for word.
 */
export interface ReportWords {
  /** As a heading or at the start of a list: "Manager", "Peers". */
  readonly name: Readonly<Record<RaterGroupType, string>>;
  /** Inside a sentence: "the manager", "peers"; under labels "the Line lead", "Peer raters". */
  readonly inSentence: Readonly<Record<OtherGroupType, string>>;
  /** At the start of a sentence, owning: "The manager's", "Peers'". */
  readonly possessive: Readonly<Record<OtherGroupType, string>>;
  /** The sentence of the account that the manager's group is identified. */
  readonly managerNamed: string;
  /** The others' combined figure inside a sentence: "others", "Colleagues". */
  readonly others: string;
  /** Self inside a sentence: "self". */
  readonly self: string;
  /** The self-rating inside a sentence: "self-rating". */
  readonly selfRating: string;
}

export const PRODUCT_WORDS: ReportWords = {
  name: {
    SELF: 'Self',
    MANAGER: 'Manager',
    PEER: 'Peers',
    DIRECT_REPORT: 'Direct reports',
  },
  inSentence: {
    MANAGER: 'the manager',
    PEER: 'peers',
    DIRECT_REPORT: 'direct reports',
  },
  possessive: {
    MANAGER: "The manager's",
    PEER: "Peers'",
    DIRECT_REPORT: "Direct reports'",
  },
  managerNamed: "A manager's feedback is always shown with the manager's name.",
  others: 'others',
  self: 'self',
  selfRating: 'self-rating',
};

/** The first letter as a capital, for a word that starts a sentence. */
export const capitalised = (words: string): string =>
  `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/** "Colleagues'" and "others'", or "Team's". */
export const possessiveOf = (words: string): string =>
  words.endsWith('s') ? `${words}'` : `${words}'s`;

const isSelfWord = (label: string): boolean =>
  label.trim().toLowerCase() === 'self';

/** An anonymous group's words in a sentence and as a possessive, under its label or the product's. */
function anonymousWords(
  type: 'PEER' | 'DIRECT_REPORT',
  label: string | undefined,
): { readonly inSentence: string; readonly possessive: string } {
  return label === undefined
    ? {
        inSentence: PRODUCT_WORDS.inSentence[type],
        possessive: PRODUCT_WORDS.possessive[type],
      }
    : { inSentence: `${label} raters`, possessive: `${label} raters'` };
}

/** The manager's words in a sentence, as a possessive and in the sentence on naming, under its label or the product's. */
function managerWords(manager: string | undefined): Pick<
  ReportWords,
  'managerNamed'
> & {
  readonly inSentence: string;
  readonly possessive: string;
} {
  return manager === undefined
    ? {
        inSentence: PRODUCT_WORDS.inSentence.MANAGER,
        possessive: PRODUCT_WORDS.possessive.MANAGER,
        managerNamed: PRODUCT_WORDS.managerNamed,
      }
    : {
        inSentence: `the ${manager}`,
        possessive: `The ${manager}'s`,
        managerNamed: `${manager} feedback is always shown with the ${manager}'s name.`,
      };
}

/** The report's words under a template's labels, or the product's for `null`. */
export function reportWordsOf(labels: GroupLabels | null): ReportWords {
  if (labels === null) {
    return PRODUCT_WORDS;
  }
  const labelOf = (type: RaterGroupType): string | undefined =>
    labels.groups.find((entry) => entry.raterGroupType === type)?.label;
  const self = labelOf('SELF');
  const manager = labelOf('MANAGER');
  const managerSaid = managerWords(manager);
  const peer = anonymousWords('PEER', labelOf('PEER'));
  const directReport = anonymousWords(
    'DIRECT_REPORT',
    labelOf('DIRECT_REPORT'),
  );
  const selfAsProduct = self === undefined || isSelfWord(self);
  return {
    name: {
      SELF: self ?? PRODUCT_WORDS.name.SELF,
      MANAGER: manager ?? PRODUCT_WORDS.name.MANAGER,
      PEER: labelOf('PEER') ?? PRODUCT_WORDS.name.PEER,
      DIRECT_REPORT:
        labelOf('DIRECT_REPORT') ?? PRODUCT_WORDS.name.DIRECT_REPORT,
    },
    inSentence: {
      MANAGER: managerSaid.inSentence,
      PEER: peer.inSentence,
      DIRECT_REPORT: directReport.inSentence,
    },
    possessive: {
      MANAGER: managerSaid.possessive,
      PEER: peer.possessive,
      DIRECT_REPORT: directReport.possessive,
    },
    managerNamed: managerSaid.managerNamed,
    others: labels.others,
    self: selfAsProduct ? PRODUCT_WORDS.self : self,
    selfRating: selfAsProduct ? PRODUCT_WORDS.selfRating : `${self} rating`,
  };
}

// ─── The account of how anonymity works ────────────────────────

const NUMBER_WORDS = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

const numberWord = (count: number): string =>
  NUMBER_WORDS[count - 1] ?? String(count);

/**
 * Which groups the cycle uses are anonymous, with each one's minimum, and
 * which identified, in the report's words: today's sentences of the client
 * (`anonymityAccount`) under the standard. Anonymous groups with one minimum
 * share a sentence, in the order the report lists the groups. No count.
 */
export function anonymityAccountLines(
  groups: readonly ReportGroup[],
  words: ReportWords,
): readonly AnonymityAccountLineView[] {
  const minimums = groups.reduce<
    readonly (readonly [number, readonly OtherGroupType[]])[]
  >((found, group) => {
    if (!('minimum' in group)) return found;
    const type = group.raterGroupType;
    const at = found.findIndex(([minimum]) => minimum === group.minimum);
    return at === -1
      ? [...found, [group.minimum, [type]] as const]
      : found.map((entry, i) =>
          i === at ? ([entry[0], [...entry[1], type]] as const) : entry,
        );
  }, []);
  const anonymous = minimums.map(([minimum, types]) => ({
    sentence: `Feedback ${types
      .map((type) => `from ${words.inSentence[type]}`)
      .join(
        ' and ',
      )} is shown only as a group, and only when at least ${numberWord(minimum)} people in the group respond.`,
    identified: false,
  }));
  const usesManager = groups.some(
    (group) => group.raterGroupType === 'MANAGER',
  );
  return [
    ...anonymous,
    ...(usesManager
      ? [{ sentence: words.managerNamed, identified: true }]
      : []),
  ];
}
