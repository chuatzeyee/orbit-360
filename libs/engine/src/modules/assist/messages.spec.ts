import {
  MESSAGE_KINDS,
  messageFor,
  noticeSentences,
  whoReads,
  type MessageFacts,
} from './messages';

const FACTS: MessageFacts = {
  organisation: 'An organisation',
  address: 'https://orbit.example/o/an-organisation/',
  cycle: 'Spring review',
  endDate: '30 April 2027',
  groups: [
    { raterGroupType: 'SELF', isAnonymous: false, minimum: null },
    { raterGroupType: 'MANAGER', isAnonymous: false, minimum: null },
    { raterGroupType: 'PEER', isAnonymous: true, minimum: 3 },
    { raterGroupType: 'DIRECT_REPORT', isAnonymous: true, minimum: 3 },
  ],
  purpose: 'DEVELOPMENT',
  months: 24,
  officer: 'The data protection officer',
  officerContact: 'dpo@orbit.example',
};

describe('who reads the answers', () => {
  it('is the plan’s sentences for a cycle of all four groups', () => {
    expect(whoReads(FACTS.organisation, FACTS.groups)).toBe(
      'Answers given as a peer or a direct report are shown only combined with the others of that group, and only when at least 3 people answer. Comments are shown word for word, without a name. Answers given as a manager, and a person’s answers about themselves, are shown with the name. Administrators of An organisation can see who has submitted. The person who operates Orbit, and its database host, can read stored answers.',
    );
  });

  it('says nothing of a group the cycle does not use, and each minimum of its own', () => {
    const peers = whoReads('An organisation', [
      { raterGroupType: 'PEER', isAnonymous: true, minimum: 4 },
    ]);
    expect(peers).toContain('Answers given as a peer are shown only combined');
    expect(peers).toContain('at least 4 people');
    expect(peers).not.toContain('manager');
    const two = whoReads('An organisation', [
      { raterGroupType: 'PEER', isAnonymous: true, minimum: 3 },
      { raterGroupType: 'DIRECT_REPORT', isAnonymous: true, minimum: 5 },
    ]);
    expect(two).toContain('as a peer are shown');
    expect(two).toContain('as a direct report are shown');
    expect(two).toContain('at least 5 people');
  });

  it('always says that the operator and the host can read stored answers', () => {
    expect(whoReads('An organisation', [])).toBe(
      'Administrators of An organisation can see who has submitted. The person who operates Orbit, and its database host, can read stored answers.',
    );
  });
});

describe('the messages', () => {
  it.each(MESSAGE_KINDS)('%s has a subject and a body with no gap left unfilled', (kind) => {
    const { subject, body } = messageFor(kind, FACTS);
    expect(subject).not.toBe('');
    expect(`${subject} ${body}`).not.toMatch(/[{}]|undefined|null/);
    expect(`${subject} ${body}`).not.toMatch(/[–—·]/);
  });

  it('tells a reviewer the purpose, who reads, how long it is kept and whom to ask', () => {
    const { body } = messageFor('REVIEWERS', FACTS);
    expect(body).toContain('The feedback is for each person’s own development.');
    expect(body).toContain('at least 3 people answer');
    expect(body).toContain('due for deletion 24 months after the cycle closes');
    expect(body).toContain('The data protection officer, dpo@orbit.example');
  });

  it('tells a reviewee who is asked and of access and correction', () => {
    const { body } = messageFor('REVIEWEES', FACTS);
    expect(body).toContain(
      'from yourself, your manager, your peers and your direct reports, until 30 April 2027',
    );
    expect(body).toContain('for access to your personal data or for a correction');
  });

  it('says the purpose of an appraisal cycle as it is', () => {
    expect(messageFor('REVIEWERS', { ...FACTS, purpose: 'APPRAISAL' }).body).toContain(
      'The feedback is used in performance appraisal.',
    );
    expect(messageFor('REVIEWERS', { ...FACTS, purpose: 'BOTH' }).body).toContain(
      'development and is used in performance appraisal',
    );
  });

  it('never claims compliance with a law', () => {
    for (const kind of MESSAGE_KINDS) {
      expect(messageFor(kind, FACTS).body).not.toMatch(/compliant|PDPA/i);
    }
  });
});

describe('the notice', () => {
  it('uses the same sentences as the messages', () => {
    const sentences = noticeSentences({ ...FACTS });
    const { body } = messageFor('REVIEWEES', FACTS);
    for (const sentence of sentences) {
      expect(body).toContain(sentence);
    }
    expect(sentences).toHaveLength(4);
  });

  it('leaves the officer out where the organisation has named none', () => {
    expect(
      noticeSentences({ ...FACTS, officer: null, officerContact: null }),
    ).toHaveLength(3);
  });

  it('writes a notice for a cycle from before purposes were kept: every other sentence, and none invented for the purpose', () => {
    const sentences = noticeSentences({ ...FACTS, purpose: null });
    expect(sentences).toHaveLength(noticeSentences({ ...FACTS }).length - 1);
    expect(sentences.join(' ')).not.toMatch(/development|appraisal|undefined|null/i);
    expect(sentences.join(' ')).toContain('24 months');
  });

  it('promises a date that deletion is due, not one that it has happened by', () => {
    const kept = noticeSentences({ ...FACTS }).find((each) => each.includes('24 months'));
    expect(kept).toContain('due for deletion');
    expect(kept).toContain('request');
  });
});
