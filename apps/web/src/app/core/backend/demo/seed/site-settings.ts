import {
  NO_STRUCTURE,
  type IsoDateTime,
  type RichTextBlock,
  type RichTextDocument,
  type RichTextRun,
  type SiteSettings,
} from '@orbit360/contract';

/**
 * The site settings the demonstration begins with: an invented company, no
 * logo (so the product's own mark stands alone), one copyright line, and two
 * short policies that say they are examples.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long before the first visit the policies were last written. */
const WRITTEN_DAYS = -90;

export const SEED_COMPANY_NAME = 'Larkfield Works';

const run = (text: string): RichTextRun => ({ type: 'text', text });
const bold = (text: string): RichTextRun => ({
  type: 'text',
  text,
  marks: [{ type: 'bold' }],
});
const link = (text: string, href: string): RichTextRun => ({
  type: 'text',
  text,
  marks: [{ type: 'link', attrs: { href } }],
});
const heading = (text: string): RichTextBlock => ({
  type: 'heading',
  attrs: { level: 2 },
  content: [run(text)],
});
const paragraph = (...content: RichTextRun[]): RichTextBlock => ({
  type: 'paragraph',
  content,
});
const bullets = (...items: string[]): RichTextBlock => ({
  type: 'bulletList',
  content: items.map((text) => ({
    type: 'listItem',
    content: [{ type: 'paragraph', content: [run(text)] }],
  })),
});

const PRIVACY: RichTextDocument = {
  type: 'doc',
  content: [
    paragraph(
      bold('This is an example policy.'),
      run(
        ' Larkfield Works is an invented company, and nothing on this page is a real commitment. A super administrator can replace these words under Organisation settings.',
      ),
    ),
    heading('What this demonstration keeps'),
    bullets(
      'The invented people, questionnaires and answers it starts with',
      'Whatever you change while you look around',
      'Nothing about you: there is no account and no password',
    ),
    heading('Where it is kept'),
    paragraph(
      run(
        'Everything stays in this browser. Nothing is sent to a server, and the control at the foot of the page puts it all back as it began.',
      ),
    ),
    heading('Questions'),
    paragraph(
      run('A real policy would say whom to ask. This example gives '),
      link('an address that reaches nobody', 'mailto:privacy@orbit360.example'),
      run('.'),
    ),
  ],
};

const TERMS: RichTextDocument = {
  type: 'doc',
  content: [
    paragraph(
      bold('These are example terms.'),
      run(
        ' They show where an organisation’s own terms of use would be read, and bind nobody.',
      ),
    ),
    heading('Using the demonstration'),
    paragraph(
      run(
        'Look around as any of the invented people. Answer a form, close a cycle, read a report: none of it leaves this browser.',
      ),
    ),
    heading('What to expect'),
    bullets(
      'Every name, answer and figure is invented',
      'What you change can be reset at any time',
      'The demonstration may change or go without notice',
    ),
  ],
};

/** The settings as the demonstration begins, dated from the moment given. The structure is the store's own record, put in as the settings are read. */
export function seedSiteSettings(now: Date): SiteSettings {
  const writtenAt = new Date(
    now.getTime() + WRITTEN_DAYS * DAY_MS,
  ).toISOString() as IsoDateTime;
  return {
    companyName: SEED_COMPANY_NAME,
    logo: null,
    copyrightLine: `Copyright ${now.getUTCFullYear()} ${SEED_COMPANY_NAME}, an invented company`,
    privacyPolicy: { content: PRIVACY, updatedAt: writtenAt },
    termsOfUse: { content: TERMS, updatedAt: writtenAt },
    structure: NO_STRUCTURE,
    editCounter: 0,
    updatedAt: writtenAt,
  };
}
