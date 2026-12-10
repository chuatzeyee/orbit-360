import { addressLine, copyText } from './copy-addresses';

describe('addressLine', () => {
  it('joins the addresses exactly as sent, in their order, with a semicolon and a space', () => {
    expect(
      addressLine([
        'Aisha.Redfern@example.org',
        'ben.thorne@example.org',
        'chet@example.org',
      ]),
    ).toBe('Aisha.Redfern@example.org; ben.thorne@example.org; chet@example.org');
  });

  it('one address stands alone, with no separator', () => {
    expect(addressLine(['ben.thorne@example.org'])).toBe('ben.thorne@example.org');
  });
});

describe('copyText', () => {
  it('gives the clipboard exactly the text, and says that it was copied', async () => {
    const writeText = vi.fn(() => Promise.resolve());

    await expect(
      copyText('a@example.org; b@example.org', { writeText }),
    ).resolves.toBe(true);

    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      'a@example.org; b@example.org',
    );
  });

  it('says that nothing was copied when the browser refuses the clipboard', async () => {
    const writeText = vi.fn(() =>
      Promise.reject(new DOMException('NotAllowedError')),
    );

    await expect(copyText('a@example.org', { writeText })).resolves.toBe(false);
  });

  it('says that nothing was copied where the browser has no clipboard to give', async () => {
    await expect(copyText('a@example.org', undefined)).resolves.toBe(false);
  });
});
