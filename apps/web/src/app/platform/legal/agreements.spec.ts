import { AGREEMENT_HASHES, AGREEMENT_VERSIONS } from '@orbit360/contract';
import { ORBIT_DPA } from './dpa';
import { orbitPrivacy } from './privacy';
import { ORBIT_TERMS } from './terms';

async function sha256(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

const wordsOf = (document: unknown): string => JSON.stringify(document);

describe('the texts an organisation accepts', () => {
  it('are each the text their version was given: a change of words needs a new version', async () => {
    expect(await sha256(wordsOf(ORBIT_TERMS.content))).toBe(
      AGREEMENT_HASHES.terms[AGREEMENT_VERSIONS.terms],
    );
    expect(await sha256(wordsOf(ORBIT_DPA.content))).toBe(
      AGREEMENT_HASHES.dpa[AGREEMENT_VERSIONS.dpa],
    );
  });

  const texts = [
    ['terms', wordsOf(ORBIT_TERMS)],
    ['agreement', wordsOf(ORBIT_DPA)],
    ['privacy, shared address', wordsOf(orbitPrivacy({ sharedAddress: true }))],
    ['privacy, own address', wordsOf(orbitPrivacy({ sharedAddress: false }))],
  ] as const;

  it.each(texts)('the %s says that Orbit handles personal data in accordance with the Act', (_name, text) => {
    expect(text).toContain('in accordance with the Personal Data Protection Act 2012 (PDPA)');
    expect(text).toContain('Data Protection Officer');
  });

  it.each(texts)('the %s hedges nothing', (_name, text) => {
    expect(text).not.toMatch(/legal advice|lawyer|does not claim|makes no claim|with the .{0,40} in mind/i);
  });

  const OBLIGATIONS = [
    'Consent',
    'Purpose and notification',
    'Access and correction',
    'Accuracy',
    'Protection',
    'Retention',
    'Transfer',
    'Data breach notification',
    'Accountability',
  ];

  it('the privacy policy and the agreement set out each obligation under its own heading, with both sides', () => {
    const headings = (document: { content: { content: readonly unknown[] } }): string[] =>
      (document.content.content as { type: string; content?: { text: string }[] }[])
        .filter((block) => block.type === 'heading')
        .map((block) => block.content?.[0]?.text ?? '');
    const privacy = orbitPrivacy({ sharedAddress: true });
    for (const obligation of OBLIGATIONS) {
      expect(headings(privacy)).toContain(obligation);
      expect(headings(ORBIT_DPA)).toContain(obligation);
      expect(wordsOf(ORBIT_TERMS)).toContain(`${obligation}. `);
    }
    expect(wordsOf(privacy)).toContain('Your organisation: ');
    expect(wordsOf(privacy)).toContain('Orbit: ');
    expect(wordsOf(ORBIT_DPA)).toContain('The operator: ');
    expect(wordsOf(ORBIT_DPA)).toContain('The organisation: ');
  });

  it('say under transfers what is outside Singapore', () => {
    for (const text of [wordsOf(ORBIT_DPA), wordsOf(orbitPrivacy({ sharedAddress: false }))]) {
      expect(text).toMatch(/Outside Singapore: [^"]*logs[^"]*European Union/);
    }
  });

  it.each(texts)('the %s has no dash and no middle dot', (_name, text) => {
    expect(text).not.toMatch(/[–—·]/);
  });

  it('say where the data is in the words that are true: the database and sign-in records in Singapore, logs in the European Union', () => {
    for (const text of [wordsOf(ORBIT_DPA), wordsOf(orbitPrivacy({ sharedAddress: true }))]) {
      expect(text).toContain('Singapore region');
      expect(text).toContain('European Union');
      expect(text).not.toMatch(/stays in Singapore|never leaves Singapore/i);
    }
  });

  it('name every party that handles the data', () => {
    const agreement = wordsOf(ORBIT_DPA);
    for (const party of ['Supabase', 'Cloudflare', 'GitHub', 'Google', 'Groq LLC']) {
      expect(agreement).toContain(party);
    }
  });

  it('say that a model is sent personal data only where the organisation switched the coach on, and no longer that none is', () => {
    const agreement = wordsOf(ORBIT_DPA);
    const privacy = wordsOf(orbitPrivacy({ sharedAddress: true }));
    expect(agreement).toContain('sends none of it to any AI model except as the organisation instructs by switching on the AI coach');
    expect(privacy).toContain('sends personal data to an AI model only where your organisation has switched on the AI coach');
    expect(privacy).not.toContain('sends no personal data to an AI model');
  });

  it('say who runs the model, where, what it is sent and what it keeps', () => {
    for (const text of [wordsOf(ORBIT_DPA), wordsOf(orbitPrivacy({ sharedAddress: false }))]) {
      // The party Groq's Services Agreement names for a customer in Singapore, and no other.
      expect(text).toContain('Groq LLC');
      expect(text).not.toContain('Groq, Inc.');
      expect(text).toContain('in the United States and other countries where it operates');
      expect(text).toMatch(/own released report, without (the reader’s|their) name and their manager’s/);
      expect(text).not.toContain('with names removed');
      expect(text).toMatch(/may not use (them|the text) to train any model/);
      expect(text).toContain('for up to 30 days to investigate a fault or abuse, or longer where the law requires it to');
      // What the texts rest on is said as what it is: a contract the operator enters before the coach is on.
      expect(text).toContain('only after entering that agreement');
      expect(text).not.toMatch(/binds Groq to a standard of protection comparable to the PDPA/);
      expect(text).toMatch(/A cycle keeps the provider its reviewers were told/);
      expect(text).toContain('Customer Data Processing Addendum');
      expect(text).toContain('comparable to the PDPA');
      // A name inside a comment is not promised away.
      expect(text).toContain('is sent as typed');
    }
  });

  it('the terms say the coach is optional, a machine, and switched on only while a cycle is a draft', () => {
    const terms = wordsOf(ORBIT_TERMS);
    expect(terms).toContain('The AI coach');
    expect(terms).toContain('only while the cycle is a draft');
    expect(terms).toContain('generated by a machine');
    expect(terms).toContain('You require nobody to use the coach');
  });

  it('every text stores no conversation', () => {
    for (const [, text] of texts) {
      expect(text).toMatch(/stores no conversation/);
    }
  });

  // What the review of 2026-12-11 found said and not true, or not held.
  it.each(texts)('the %s claims no deletion it cannot promise', (_name, text) => {
    expect(text).not.toMatch(/there are no backups|keeps no backups|has no backups|without backups|What is deleted is gone|made anonymous|operator holds none of its data/i);
  });

  it('say that the host keeps backups Orbit cannot delete from, and that a record of registration stays', () => {
    for (const text of [wordsOf(ORBIT_DPA), wordsOf(orbitPrivacy({ sharedAddress: true }))]) {
      expect(text).toMatch(/Supabase keeps (its own )?automated backups/);
      expect(text).toContain('cannot restore');
      expect(text).toMatch(/record that (it|the organisation) was registered and deleted/);
    }
  });

  it('say when a reviewee is told, and that the organisation must tell them itself', () => {
    const privacy = wordsOf(orbitPrivacy({ sharedAddress: true }));
    expect(privacy).toContain('when you next open Orbit after the cycle starts');
    expect(privacy).not.toContain('when a cycle is about you');
    expect(wordsOf(ORBIT_TERMS)).toContain('when they next open Orbit after the cycle starts');
  });

  it('give the time for a request as the Act and the Regulations do', () => {
    const terms = wordsOf(ORBIT_TERMS);
    expect(terms).toContain('as soon as reasonably possible');
    expect(terms).toContain('within those 30 days');
    expect(terms).not.toContain('within 30 days, or say');
  });

  it('say what a standing request holds, by hand as well, and that a review by the Commission holds longer', () => {
    const agreement = wordsOf(ORBIT_DPA);
    expect(agreement).toContain('at an administrator’s instruction');
    expect(agreement).toContain('under review by the Commission');
  });

  it('speak of withdrawal of consent, which Orbit has no function for', () => {
    expect(wordsOf(ORBIT_TERMS)).toContain('withdraws');
  });

  it('do not tell an organisation to enter nothing real while agreeing how real data is processed', () => {
    for (const shared of [true, false]) {
      const privacy = wordsOf(orbitPrivacy({ sharedAddress: shared }));
      expect(privacy).not.toContain('Do not enter real appraisals');
      expect(privacy).not.toContain('at the top of this page');
    }
  });

  it('the agreement says where the operator is named', () => {
    expect(wordsOf(ORBIT_DPA)).toContain('named on the Orbit privacy page');
  });
});
