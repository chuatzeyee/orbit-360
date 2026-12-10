// What the database must agree with the engine on for report designs, written
// by RUNNING the engine: the two seeded definitions as the engine writes them
// (for the seed migration), and a list of designs with what the engine lifts
// out of each (for the database tests).
//
// Nothing of libs/ is changed. The engine's sources are imported as they are
// and bundled by tools/db/emit-cases.mjs and tools/db/emit-seed.mjs.
import type {
  CommentsDesignBlock,
  DesignBlock,
  ReportDesign,
} from '../../../libs/contract/src/index';
import { sha256Hex } from '../../../libs/engine/src/crypto/sha256';
import { at } from '../../../libs/engine/src/modules/report-design/defaults/make';
import {
  REEL_REPORT_DESIGN,
  REEL_REPORT_DESIGN_CANONICAL,
  REEL_REPORT_DESIGN_CHECKSUM,
} from '../../../libs/engine/src/modules/report-design/defaults/reel-design';
import { showsEveryComment } from '../../../libs/engine/src/modules/report-design/resolve/comments-shown';
import { designDrawn } from '../../../libs/engine/src/modules/report-design/testing/designs';
import { canonicalJsonOf } from '../../../libs/engine/src/modules/report-template/definition/canonical';
import {
  STANDARD_REPORT_TEMPLATE_CANONICAL,
  STANDARD_REPORT_TEMPLATE_CHECKSUM,
  STANDARD_REPORT_TEMPLATE_DEFINITION,
} from '../../../libs/engine/src/modules/report-template/standard-template';

export interface SeedValue {
  readonly text: string;
  readonly checksum: string;
  readonly minimum: number | null;
  readonly showsEveryComment: boolean;
}

/** The two seeded definitions, in the engine's canonical form, with its own checksums. */
export function seedValues(): { standard: SeedValue; reel: SeedValue } {
  return {
    standard: {
      text: STANDARD_REPORT_TEMPLATE_CANONICAL,
      checksum: STANDARD_REPORT_TEMPLATE_CHECKSUM,
      minimum: STANDARD_REPORT_TEMPLATE_DEFINITION.minimums.figures,
      // The rule of a version 1 definition (design 4.5), which the seed of 0024 holds too.
      showsEveryComment:
        STANDARD_REPORT_TEMPLATE_DEFINITION.minimums.comments === null &&
        STANDARD_REPORT_TEMPLATE_DEFINITION.blocks.some(
          (block) =>
            block.kind === 'COMMENTS' &&
            block.questionIds === null &&
            block.groups === null,
        ),
    },
    reel: {
      text: REEL_REPORT_DESIGN_CANONICAL,
      checksum: REEL_REPORT_DESIGN_CHECKSUM,
      minimum: REEL_REPORT_DESIGN.data.minimums.figures,
      showsEveryComment: showsEveryComment(REEL_REPORT_DESIGN),
    },
  };
}

export interface DesignCase {
  readonly name: string;
  readonly showsEveryComment: boolean;
  readonly minimum: number | null;
  readonly checksum: string;
  readonly text: string;
}

const MINIMUMS = [null, 3, 4, 5, 20] as const;
const SEEDS = 30;

const everyComment: CommentsDesignBlock = {
  ...at('every-comment', 1, 12),
  kind: 'COMMENTS',
  questions: 'ALL',
  groups: null,
  perPage: null,
};

const caseOf = (name: string, design: ReportDesign): DesignCase => {
  const text = canonicalJsonOf(design);
  return {
    name,
    showsEveryComment: showsEveryComment(design),
    minimum: design.data.minimums.figures,
    checksum: sha256Hex(text),
    text,
  };
};

/**
 * Designs drawn from seeds by the engine's own generator, each with a
 * minimum of its own; every third also with a block that shows every
 * comment, and the same design with that block narrowed to one group, so
 * that both answers of the comment rule are among the cases.
 */
export function designCases(): { designs: DesignCase[] } {
  const designs: DesignCase[] = [];
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const drawn = designDrawn(seed);
    const design: ReportDesign = {
      ...drawn,
      data: {
        ...drawn.data,
        minimums: { ...drawn.data.minimums, figures: MINIMUMS[seed % MINIMUMS.length] },
      },
    };
    designs.push(caseOf(`drawn-${seed}`, design));
    if (seed % 3 === 0) {
      const [first, ...rest] = design.pages;
      const withBlock = (block: DesignBlock): ReportDesign => ({
        ...design,
        pages: [{ ...first, blocks: [...first.blocks, block] }, ...rest],
      });
      designs.push(caseOf(`drawn-${seed}-every-comment`, withBlock(everyComment)));
      designs.push(
        caseOf(
          `drawn-${seed}-one-group`,
          withBlock({ ...everyComment, groups: ['PEER'] }),
        ),
      );
    }
  }
  return { designs };
}
