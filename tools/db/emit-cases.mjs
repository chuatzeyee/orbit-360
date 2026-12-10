// Writes tools/db/cases/*.json: the shared named cases of the anonymity wall,
// each with what the ENGINE makes of it. The database tests hold SQL to these.
//   node tools/db/emit-cases.mjs           write the files
//   node tools/db/emit-cases.mjs --check   fail if a file is not current
//
// The engine is not built and nothing of libs/ is changed: the generator
// (engine-cases/build-cases.ts) imports the engine's sources, and esbuild,
// which the workspace already has, bundles them through the workspace's own
// TypeScript paths into tools/db/.local (ignored by git) to be run by Node.
import { createRequire } from 'node:module';
import {
  existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE, LOCAL_DIR, ROOT } from './local.mjs';

export const CASES_DIR = join(HERE, 'cases');
export const DESIGNS_FILE = 'designs.json';

/** Bundles one generator of tools/db/engine-cases with the engine it imports, and loads it. */
export async function engineModule(name) {
  const require = createRequire(join(ROOT, 'package.json'));
  const esbuild = require('esbuild');
  const bundle = join(LOCAL_DIR, `${name}.mjs`);
  mkdirSync(LOCAL_DIR, { recursive: true });
  await esbuild.build({
    entryPoints: [join(HERE, 'engine-cases', `${name}.ts`)],
    outfile: bundle,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    tsconfig: join(ROOT, 'tsconfig.base.json'),
    logLevel: 'error',
  });
  return import(`${pathToFileURL(bundle).href}?at=${Date.now()}`);
}

/** Every case file and its text, from a fresh run of the engine. */
export async function generate() {
  const { build } = await engineModule('build-cases');
  const { designCases } = await engineModule('build-designs');
  return {
    ...Object.fromEntries(
      Object.entries(build()).map(([file, content]) => [file, render(content)]),
    ),
    [DESIGNS_FILE]: renderDesigns(designCases()),
  };
}

/** The designs, one to a line: a design is long, and a change to one should read as one line. */
function renderDesigns(content) {
  const lines = content.designs.map((design) => `    ${JSON.stringify(design)}`);
  return `{\n  "designs": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

/** One assignment or list entry to a line, so that a case can be read and a change reviewed. */
function render(content) {
  const lines = (list) =>
    list.length === 0 ? '[]' : `[\n${list.map((item) => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`;
  const parts = Object.entries(content).map(([key, value]) => {
    if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object') {
      return `  ${JSON.stringify(key)}: ${lines(value)}`;
    }
    if (key === 'expected') {
      const inner = Object.entries(value).map(([k, v]) =>
        k === 'ratees'
          ? `    "ratees": ${v.length === 0 ? '[]' : `[\n${v.map((item) => `      ${JSON.stringify(item)}`).join(',\n')}\n    ]`}`
          : `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`,
      );
      return `  "expected": {\n${inner.join(',\n')}\n  }`;
    }
    return `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`;
  });
  return `{\n${parts.join(',\n')}\n}\n`;
}

/** The files that differ from a fresh run: missing, stale or left over. */
export async function stale() {
  const fresh = await generate();
  const onDisk = existsSync(CASES_DIR)
    ? readdirSync(CASES_DIR).filter((file) => file.endsWith('.json'))
    : [];
  const differing = Object.keys(fresh).filter(
    (file) => !onDisk.includes(file) || readFileSync(join(CASES_DIR, file), 'utf8') !== fresh[file],
  );
  const leftOver = onDisk.filter((file) => !(file in fresh));
  return [...differing, ...leftOver];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--check')) {
    const files = await stale();
    if (files.length > 0) {
      console.error(`The cases are not what the engine gives now: ${files.join(', ')}. Run node tools/db/emit-cases.mjs.`);
      process.exit(1);
    }
    console.log('The cases are current.');
  } else {
    const fresh = await generate();
    mkdirSync(CASES_DIR, { recursive: true });
    for (const file of readdirSync(CASES_DIR).filter((each) => each.endsWith('.json'))) {
      if (!(file in fresh)) {
        rmSync(join(CASES_DIR, file));
      }
    }
    for (const [file, text] of Object.entries(fresh)) {
      writeFileSync(join(CASES_DIR, file), text);
    }
    console.log(`Wrote ${Object.keys(fresh).length} files to tools/db/cases.`);
  }
}
