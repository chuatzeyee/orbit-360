import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * The rules of the set-up's motion, held over its own files: no duration and
 * no curve is written in them (every one is a token of the stage), and
 * nothing is animated but transform and opacity, so that a phone keeps its
 * frames. The walkthroughs are another part of the product and are not read.
 */
const APP = join(process.cwd(), 'apps/web/src/app');
const ROOTS = [
  'features/onboarding',
  'features/survey/welcome',
  'features/admin/organisation/structure',
];

function filesOf(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'tour' ? [] : filesOf(path);
    }
    return /\.(ts|scss|html)$/.test(name) && !name.endsWith('.spec.ts')
      ? [path]
      : [];
  });
}

const FILES = ROOTS.flatMap((root) => filesOf(join(APP, root))).map((path) => ({
  name: relative(APP, path),
  // Comments say what they like.
  text: readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, ''),
}));

/** The declarations of a sheet, or of the styles a component writes inline, that name what moves. */
function movedBy(text: string, property: string): string[] {
  return Array.from(
    text.matchAll(new RegExp(`(?<![\\w-])${property}\\s*:\\s*([^;}]+)[;}]`, 'g')),
    (match) => match[1].trim(),
  );
}

describe('the motion of the set-up, by its own files', () => {
  it('reads the wizard, its steps, its drawings, the structure editor and the welcome', () => {
    expect(FILES.length).toBeGreaterThan(20);
  });

  it('writes no duration and no curve of its own', () => {
    const written = FILES.flatMap(({ name, text }) => [
      ...Array.from(
        text.matchAll(/(?<![\w.-])\d*\.?\d+m?s\b(?!\w)/g),
        ([found]) => `${name}: ${found}`,
      ),
      ...(/cubic-bezier\(|\bease(-in|-out|-in-out)?\b(?!\w|-)/.test(
        text.replace(/var\(--[\w-]+\)/g, ''),
      )
        ? [`${name}: a curve`]
        : []),
    ]);

    expect(written).toEqual([]);
  });

  it('gives a transition to transform and opacity alone', () => {
    const others = FILES.flatMap(({ name, text }) =>
      movedBy(text, 'transition')
        .flatMap((value) => value.split(/,(?![^(]*\))/))
        .map((one) => one.trim().split(/\s+/)[0])
        .filter((property) => !['transform', 'opacity', 'none'].includes(property))
        .map((property) => `${name}: ${property}`),
    );

    expect(others).toEqual([]);
  });

  it('keeps no keyframes of its own: what moves is moved by the engine', () => {
    const kept = FILES.filter(
      ({ text }) =>
        /@keyframes\b/.test(text) ||
        // A parameter of that name and type is no declaration of a sheet.
        movedBy(text, 'animation').some((value) => !value.startsWith('Animation')),
    ).map(({ name }) => name);

    expect(kept).toEqual([]);
  });

  it('animates nothing that would lay the page out again', () => {
    const LAID_OUT =
      /\b(width|height|top|left|right|bottom|margin\w*|padding\w*|inset|clipPath|strokeDash\w*|fontSize|borderWidth)\s*:/;
    const found = FILES.filter(({ name }) => name.endsWith('.ts')).flatMap(
      ({ name, text }) =>
        // Every literal list of keyframes: an array of objects, each of which may only name transform, opacity and where it falls.
        Array.from(text.matchAll(/\[\s*\{[^[\]]*(transform|opacity)[^[\]]*\}\s*,?\s*\]/g))
          .filter(([frames]) => LAID_OUT.test(frames))
          .map(([frames]) => `${name}: ${frames.slice(0, 60)}`),
    );

    expect(found).toEqual([]);
  });
});
