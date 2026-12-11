import {
  COMMENT_NOTES_MOST,
  checkComment,
  type CommentContext,
  type CommentNoteCode,
} from './comment-check';

const CONTEXT: CommentContext = {
  reviewerName: 'Will Dunmore Corin Ashby',
  revieweeName: 'Farid Rahman',
  otherNames: ['Mei Chen', 'Grace Lim'],
  anonymous: true,
  questionnaireWords: ['Plain writing', 'Early Warning'],
};

const codes = (text: string, context = CONTEXT): CommentNoteCode[] =>
  checkComment(text, context).map(({ code }) => code);

/** Sentences that must give no note at all. */
const QUIET: readonly string[] = [
  'Lazy loading was the right call for the mobile pages',
  'May was a hard month for the whole team',
  'Will you share the slides with the wider group afterwards',
  'The Teams call ran over by nearly an hour',
  'Explains the reason for a change before asking for the work',
  'Hands over work with a short summary of what changed',
  'Asks a clarifying question before starting on a request',
  'Reviews are returned within the day and catch real problems',
  'Farid explains a trade-off in plain words to the client',
  'Shares notes after a meeting so that absent colleagues can follow',
  'Could give more notice before a deadline moves',
  'Quiet in large meetings, clearer in a small group',
  'The handover document saved the support team a week',
  'Takes on the difficult tickets without being asked to',
  'Would gain from delegating more of the routine reporting',
  'Feedback on drafts is specific and kind in tone',
  'Not lazy at all, in fact the most thorough reviewer here',
  'Far from useless advice, your notes fixed the release',
  'Rose to the challenge of the migration this quarter',
  'Hope to see more of the same planning next quarter',
  'Mark each task done once the tests pass, as agreed',
  'Bill of materials was checked twice before the order',
  'The Excel model is easy for other people to follow',
  'Presented in Mandarin to the visiting partners with confidence',
  'Stayed late before National Day to finish the rollout',
  'The Slack summary each week keeps everyone informed',
  'Writes test cases that other engineers can read quickly',
  'Calm in an incident and clear about the next step',
  'Would like to see more questions asked in planning',
  'Good at spotting a risk early and raising it calmly',
  'Plain writing is a real strength of this colleague',
  'Early Warning was given about the vendor delay, which helped',
  'Sometimes takes on too much and then runs short of time',
  'Decisions are explained, which makes them easier to accept',
  'Often checks that a new joiner has what they need',
  'Listens fully before offering a different view on the design',
  'A good job on the audit because the evidence was ready',
  'Well done on the launch, for example the dry run',
  'Pat answers are rare, each reply fits the question',
  'Art of the possible is how the roadmap gets framed',
  'Summer workload was shared out fairly across the group',
  'Joy to see such careful documentation on a legacy system',
  'Rich detail in the design notes makes reviews faster',
  'Dawn shifts were covered without any complaint or fuss',
  'Faith in the process showed during a tense release',
  'Grace under pressure is the phrase that comes to mind',
  'Sue for peace early is the approach taken in conflict',
  'Singapore customers get a reply within the hour',
  'Zoom sessions start on time and finish with actions',
  'Microsoft licensing questions get a careful, sourced answer',
  'Gives credit to the person who did the work',
  'Makes clear which work matters most in a given week',
  'Could say sooner that a task is running behind',
  'The English summary of the report was easy to follow',
  'Checks figures against the source before sending them on',
  'More structure in the weekly update would help readers',
  'Handles a toxic spill drill by the book every time',
  'Clears rubbish from the backlog so priorities stay visible',
  'Hari Raya cover was arranged weeks ahead for the desk',
  'Deepavali week handover notes were complete and clear',
  'Chinese New Year rota was fair to everybody involved',
  '这位同事在会议上说明得很清楚，也愿意帮助别人解决问题',
  // Two capitals together are a place, a team or a meeting far more often than a person.
  'Spoke clearly at the Town Hall about the reorganisation plan',
  'Keeps Senior Management informed without flooding them with detail',
  'The Budget Review papers were ready a week ahead',
  'Works closely with Human Resources on the hiring plan',
  'Handled the Changi Airport Group account with real care',
  'Could learn planning from Nur Hidayah on the other team',
  'Unlike Arjun Nair, the estimates are usually realistic',
  'A damn good presenter who holds a room with ease',
  'Reviews are returned the same day, which the team values',
];

/** Sentences that must give the note named, whatever else they give. */
const NOTED: readonly (readonly [CommentNoteCode, string])[] = [
  ['IDENTIFIES_YOU', 'As your manager I have seen steady progress this year'],
  ['IDENTIFIES_YOU', 'Dunmore Corin Ashby thinks the planning has improved a lot'],
  ['IDENTIFIES_YOU', 'Speaking as Corin Ashby, the handovers are much better'],
  ['IDENTIFIES_YOU', 'I hired Farid and the choice has paid off well'],
  ['IDENTIFIES_YOU', 'In our one-to-one the agenda is prepared in advance'],
  ['IDENTIFIES_YOU', 'I am the only tester so this affects my work'],
  ['IDENTIFIES_YOU', 'I sit next to Farid and hear the client calls'],
  ['IDENTIFIES_YOU', 'My direct report has grown in confidence this year'],
  ['IDENTIFIES_YOU', 'When you reported to me the updates were clearer'],
  ['IDENTIFIES_YOU', 'As the team lead I would like earlier warning'],
  ['IDENTIFIES_YOU', 'Our 1:1 notes show that goals are followed up'],
  ['IDENTIFIES_YOU', 'Will Dunmore would like more notice of schedule changes'],
  ['IDENTIFIES_YOU', 'When I interviewed him the same strength stood out'],
  ['IDENTIFIES_YOU', 'As the only one on nights I rely on the notes'],
  ['IDENTIFIES_YOU', 'corin ashby here, the handovers are much better now'],
  ['IDENTIFIES_YOU', 'Signed WILL DUNMORE, with thanks for the year'],
  ['NAMES_OTHERS', 'Works better with Mei Chen than with the rest'],
  ['NAMES_OTHERS', 'Should hand more of the testing to Grace Lim soon'],
  ['NAMES_OTHERS', 'Interrupted Mr Kumar twice in the design review'],
  ['NAMES_OTHERS', 'The disagreement with Dr Lee was handled with care'],
  ['NAMES_OTHERS', 'Left Chen to finish the report alone again'],
  ['NAMES_OTHERS', 'Relies too much on Ms Wong for the figures'],
  ['NAMES_OTHERS', 'Talks over Mei in most of the weekly meetings'],
  ['NAMES_OTHERS', 'Unlike Mr Arjun Nair, the estimates are usually realistic'],
  ['NAMES_OTHERS', 'Depends on grace lim to check every figure'],
  ['NAMES_OTHERS', 'Mdm Lee has raised the same point about lateness'],
  ['NAMES_OTHERS', 'Covers for Prof Goh when lectures clash with meetings'],
  ['HARSH', 'You are lazy and it shows in the reviews'],
  ['HARSH', 'He is useless in a crisis and everyone knows it'],
  ['HARSH', 'Farid is incompetent with the budget figures'],
  ['HARSH', 'She is an idiot about the release process'],
  ['HARSH', 'Your updates are a waste of time for the team'],
  ['HARSH', 'They are clueless about what the client wants'],
  ['HARSH', 'He cannot make it as a lead, frankly'],
  ['HARSH', 'Your attitude is toxic to the newer staff'],
  ['HARSH', 'She gave a shitty answer to the client question'],
  ['HARSH', 'You are so arrogant in the planning meetings'],
  ['HARSH', 'He is a liar about what was agreed'],
  ['HARSH', 'Farid is hopeless at keeping a schedule'],
  ['HARSH', 'Your code is garbage and needs a rewrite'],
  ['HARSH', 'Him being so bodoh about tooling slows us down'],
  ['ABSOLUTE', 'You always interrupt before the point is made'],
  ['ABSOLUTE', 'He never replies to a message on the same day'],
  ['ABSOLUTE', 'She always leaves the difficult part to somebody else'],
  ['ABSOLUTE', 'They never share the agenda before a meeting'],
  ['ABSOLUTE', 'Farid always knows where the project stands'],
  ['ABSOLUTE', 'Never replies to emails'],
  ['ABSOLUTE', 'Always leaves the hard part to somebody else in the team'],
  ['HARSH', 'A bit arrogant when challenged'],
  ['HARSH', 'Arrogant when challenged in a meeting by anyone junior'],
  ['HARSH', 'Is lazy about writing anything down after a call'],
  ['HARSH', 'Can be quite useless under pressure, to be frank'],
  ['HARSH', 'Gave a damn poor answer to you in the review'],
  ['SPECIFIC', 'On 3 March the demo failed in front of the client'],
  ['SPECIFIC', 'The deploy on 03/03 went badly for the whole team'],
  ['SPECIFIC', 'Last Tuesday the stand-up was skipped without notice'],
  ['SPECIFIC', 'Yesterday the handover was missing the key figures'],
  ['SPECIFIC', 'The ticket ABC-123 sat untouched for a fortnight'],
  ['YOUR_PART', 'I asked for the figures twice and got no reply'],
  ['YOUR_PART', 'Told me the report would be ready and it was not'],
  ['YOUR_PART', 'I asked her twice'],
  ['SPECIFIC', 'Said "this is not my problem to solve" in the review'],
  ['SPECIFIC', 'The call at 4.30pm was dropped without explanation'],
  ['SPECIFIC', 'Wrote to someone@example.com instead of the client'],
  ['SPECIFIC', 'The update on March 14 left out the main risk'],
  ['VAGUE', 'Good job overall'],
  ['VAGUE', 'Keep it up, well done'],
  ['VAGUE', 'Needs improvement in some areas'],
  ['VAGUE', 'Great to work with and a nice person'],
  ['VAGUE', 'Can do better on communication'],
  ['VAGUE', 'No issues from my side'],
  ['SHORT', 'Helpful and kind'],
  ['SHORT', 'More planning'],
  ['SHORT', 'Solid work'],
];

describe('the comment check', () => {
  it('has a table large enough to mean something', () => {
    expect(QUIET.length).toBeGreaterThanOrEqual(60);
    expect(NOTED.length).toBeGreaterThanOrEqual(60);
  });

  it.each(QUIET)('gives no note: %s', (text) => {
    expect(codes(text)).toEqual([]);
  });

  it.each(NOTED)('gives %s: %s', (code, text) => {
    expect(codes(text)).toContain(code);
  });

  it('gives at most two notes, in the order of the list', () => {
    const many = codes(
      'As your manager I told Mei Chen on 3 March that you are always lazy',
    );
    expect(many).toHaveLength(COMMENT_NOTES_MOST);
    expect(many).toEqual(['IDENTIFIES_YOU', 'NAMES_OTHERS']);
  });

  it('does not ask an identified reviewer to hide', () => {
    const identified = { ...CONTEXT, anonymous: false };
    expect(
      codes('As your manager I have seen steady progress this year', identified),
    ).toEqual([]);
    expect(
      codes('On 3 March the demo failed in front of the client', identified),
    ).toEqual([]);
  });

  it('says a date or a quote only where there is one', () => {
    expect(codes('I asked her twice')).not.toContain('SPECIFIC');
    expect(codes('On 3 March the demo failed in front of the client')).not.toContain(
      'YOUR_PART',
    );
    expect(
      checkComment('I asked her twice', CONTEXT).map(({ label }) => label),
    ).toContain('What you did or said can point to you');
  });

  it('a lower-case surname that is also a word is not taken for the writer', () => {
    const low = { ...CONTEXT, reviewerName: 'Low Kim Long' };
    expect(codes('Morale was low for a long while after the move', low)).toEqual([]);
    expect(codes('low kim long wrote this in a hurry, sorry', low)).toContain(
      'IDENTIFIES_YOU',
    );
  });

  it('does not count the reviewee by name as someone else', () => {
    expect(codes('The plan from Farid Rahman was clear and well costed')).toEqual(
      [],
    );
  });

  it('says nothing of an empty comment or one that says nothing', () => {
    expect(codes('')).toEqual([]);
    expect(codes('   ')).toEqual([]);
    expect(codes('n/a')).toEqual([]);
    expect(codes('None')).toEqual([]);
  });

  it('runs only the name rules on text that is mostly not Latin', () => {
    expect(codes('很好')).toEqual([]);
    expect(codes('这位同事 Mei Chen 说明得很清楚')).toEqual(['NAMES_OTHERS']);
  });

  it('negation is praise: never late is not strong wording', () => {
    expect(codes('She is never late with a review')).not.toContain('HARSH');
    expect(codes('You are not lazy, quite the opposite')).not.toContain('HARSH');
  });

  describe('whatever it is given', () => {
    // A fixed pseudo-random run: the same texts each time.
    let seed = 20261211;
    const next = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed;
    };
    const ALPHABET =
      'abcdefghijklmnopqrstuvwxyz ABCDEFGH .,!?"@/-:0123456789\n\t“”é漢字😀\u0000\\[](){}*+^$|';
    const letters = Array.from(ALPHABET);
    const textOf = (length: number): string =>
      Array.from({ length }, () => letters[next() % letters.length]).join('');
    const texts = Array.from({ length: 300 }, (_, at) => textOf(at * 10));

    it('never throws, on any text up to 3,000 bytes', () => {
      for (const text of texts) {
        expect(() => checkComment(text, CONTEXT)).not.toThrow();
      }
      expect(() =>
        checkComment('a'.repeat(3000), { ...CONTEXT, reviewerName: '(.*)+' }),
      ).not.toThrow();
    });

    it('answers the same for the same text', () => {
      for (const text of texts.slice(0, 60)) {
        expect(checkComment(text, CONTEXT)).toEqual(checkComment(text, CONTEXT));
      }
    });

    it('never quotes the comment in a note', () => {
      for (const [, text] of NOTED) {
        for (const { label } of checkComment(text, CONTEXT)) {
          for (const word of text.split(/\s+/).filter((w) => w.length > 6)) {
            expect(label).not.toContain(word);
          }
        }
      }
    });

    it('is quick on a long text', () => {
      const long = 'You are never on time and Mr Tan said so. '.repeat(70);
      const before = Date.now();
      checkComment(long, CONTEXT);
      expect(Date.now() - before).toBeLessThan(200);
    });
  });
});
