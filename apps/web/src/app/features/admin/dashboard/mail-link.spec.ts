import { mailLink } from './mail-link';

/** The parts of a mail link as a mail program reads them. */
function read(link: string) {
  const [, to, query = ''] = /^mailto:([^?]*)(?:\?(.*))?$/.exec(link) ?? [];
  const fields = query.split('&').map((pair) => pair.split('='));
  return {
    to: decodeURIComponent(to),
    fieldNames: fields.map(([name]) => name),
    subject: decodeURIComponent(fields[0]?.[1] ?? ''),
  };
}

describe('mailLink', () => {
  it('holds the person’s address and a subject naming Orbit and the cycle, and nothing else', () => {
    const link = mailLink(
      'victor.marlow@example.org',
      'Year-end 360 review 2026',
    );

    expect(link).toBe(
      'mailto:victor.marlow@example.org?subject=Orbit%3A%20Year-end%20360%20review%202026',
    );
    expect(read(link)).toEqual({
      to: 'victor.marlow@example.org',
      fieldNames: ['subject'],
      subject: 'Orbit: Year-end 360 review 2026',
    });
  });

  it.each([
    ['an ampersand', 'Q4 & year-end&cc=all@example.org'],
    ['a question mark', 'Ready? Review?bcc=all@example.org'],
    ['a per cent sign', '100% review %0Abcc:all@example.org'],
    ['a hash', 'Review #2'],
    ['another script', '年终 360 评估'],
  ])(
    'a cycle’s name holding %s adds no recipient and no field',
    (_what, name) => {
      const { to, fieldNames, subject } = read(
        mailLink('victor.marlow@example.org', name),
      );

      expect(to).toBe('victor.marlow@example.org');
      expect(fieldNames).toEqual(['subject']);
      expect(subject).toBe(`Orbit: ${name}`);
    },
  );

  it('a line break in a cycle’s name becomes a space, so that it starts no new line of the message’s head', () => {
    const link = mailLink(
      'victor.marlow@example.org',
      'Review\r\nBcc: all@example.org',
    );

    expect(link).not.toMatch(/%0[AD]/i);
    expect(read(link).subject).toBe('Orbit: Review Bcc: all@example.org');
  });

  it.each([
    ['a comma', 'a,b@example.org'],
    ['a question mark', 'a?cc=b@example.org'],
    ['an ampersand', 'a&bcc=b@example.org'],
    ['a space', 'a b@example.org'],
  ])(
    'an address holding %s stays one recipient and adds no field',
    (_what, address) => {
      const link = mailLink(address, 'Review');
      const recipient = link.slice('mailto:'.length, link.indexOf('?subject='));

      expect(recipient).not.toMatch(/[,?& ]/);
      expect(read(link)).toMatchObject({
        to: address,
        fieldNames: ['subject'],
      });
    },
  );
});
