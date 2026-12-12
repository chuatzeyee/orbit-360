import {
  MESSAGE_KINDS,
  coachSentences,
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

describe('what a reviewer is told of the AI coach', () => {
  const COACH = {
    providerName: 'Groq',
    providerPlaces: 'the United States and other countries where Groq operates',
    retentionLine: 'It keeps nothing after it has answered',
  };

  it('is nothing for a cycle without the coach', () => {
    expect(coachSentences(null, FACTS.groups)).toEqual([]);
    expect(coachSentences(undefined, FACTS.groups)).toEqual([]);
    expect(messageFor('REVIEWERS', FACTS).body).not.toContain('AI coach');
    expect(
      noticeSentences({ ...FACTS, officer: null, officerContact: null }).join(' '),
    ).not.toContain('AI coach');
  });

  it('names the provider, the place, what is kept and how each group is labelled', () => {
    expect(coachSentences(COACH, FACTS.groups).join(' ')).toBe(
      'After release, the person you are reviewing may talk their report through with an AI coach. Your answers as a peer or a direct report, without your name, would then be sent to Groq in the United States and other countries where Groq operates. Answers given as a manager are labelled as the manager’s, and a person’s answers about themselves as their own. It keeps nothing after it has answered. Names you type inside a comment are sent as typed, except the reviewee’s and their manager’s.',
    );
  });

  it('does not say "without your name" where every group is shown by name', () => {
    const said = coachSentences(COACH, [
      { raterGroupType: 'MANAGER', isAnonymous: false, minimum: null },
    ]).join(' ');
    expect(said).toContain('Your answers would then be sent to Groq');
    expect(said).not.toContain('without your name');
    expect(said).toContain('labelled as the manager’s.');
  });

  it('is in the message to reviewers and in the notice, and in no other message', () => {
    const facts = { ...FACTS, coach: COACH };
    for (const kind of MESSAGE_KINDS) {
      const { body } = messageFor(kind, facts);
      expect(body.includes('AI coach')).toBe(kind === 'REVIEWERS');
      expect(body).not.toMatch(/[–—·]|\.\./);
    }
    const notice = noticeSentences({ ...facts, officer: 'An officer', officerContact: 'dpo@orbit.example' });
    expect(notice).toHaveLength(5);
    expect(notice[3]).toContain('sent to Groq');
    expect(notice[4]).toContain('You may ask An officer');
  });

  it('ends the operator’s sentence with one full stop, given with or without', () => {
    const withStop = coachSentences({ ...COACH, retentionLine: 'It keeps nothing. ' }, []);
    expect(withStop).toContain('It keeps nothing.');
    expect(withStop.join(' ')).not.toContain('..');
  });
});
