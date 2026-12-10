import { createHash } from 'node:crypto';
import { sha256Hex, sha256HexOfBytes } from './sha256';

const reference = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex');

describe('sha256Hex', () => {
  it('gives the published digests of the standard test messages', () => {
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(
      sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
    ).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  });

  it('reads text as UTF-8', () => {
    const text = 'naïve café, 評価, \u{1F600}';
    expect(sha256Hex(text)).toBe(reference(new TextEncoder().encode(text)));
  });

  it('agrees with the platform digest at every length around the block edges', () => {
    for (let length = 0; length <= 200; length += 1) {
      const bytes = Uint8Array.from({ length }, (_, i) => (i * 131 + length) % 256);
      expect(sha256HexOfBytes(bytes)).toBe(reference(bytes));
    }
  });

  it('agrees with the platform digest on a long message', () => {
    const bytes = Uint8Array.from({ length: 100_003 }, (_, i) => (i * 7) % 251);
    expect(sha256HexOfBytes(bytes)).toBe(reference(bytes));
  });
});
