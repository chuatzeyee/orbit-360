import { drawnFace } from './drawn-face';

const set = (families: readonly string[]): FontFaceSet =>
  ({
    forEach: (visit: (face: { family: string }) => void) =>
      families.forEach((family) => visit({ family })),
  }) as unknown as FontFaceSet;

const LIST = "'Canela', 'Fraunces', 'IBM Plex Sans', system-ui, serif";

describe('drawnFace', () => {
  it('is the licensed serif where the build declares it', () => {
    expect(drawnFace(set(['Canela', 'Fraunces', 'IBM Plex Sans']), LIST)).toBe(
      "'Canela'",
    );
  });

  it('is the fallback where the build does not', () => {
    expect(drawnFace(set(['"Fraunces"', 'IBM Plex Sans']), LIST)).toBe(
      "'Fraunces'",
    );
  });

  it('is the whole list where the document declares none of it', () => {
    expect(drawnFace(set([]), LIST)).toBe(LIST);
  });
});
