import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as contract from '@orbit360/contract';
import { HANDLERS } from './handlers';
import { REGISTRY } from './registry';
import { pendingRoutes } from './router';

/**
 * Reads the web client's source for every call it makes through the API
 * client, as a method and an address with `:p` wherever an identifier goes.
 * A call whose address it cannot read is reported, never skipped. Test
 * sources only.
 */

interface WebCall {
  readonly method: string;
  readonly path: string;
  readonly file: string;
}

interface WebCalls {
  readonly calls: readonly WebCall[];
  /** Calls whose address could not be read from the source, as `file: expression`. */
  readonly unread: readonly string[];
}

const SOURCE = 'apps/web/src/app';
const CALL =
  /\bapi\s*\.\s*(get|post|put|patch|delete|download)\s*(?:<[^()]*?>)?\s*\(/g;

function sourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return /^(testing|backend)$/.test(name) ? [] : sourceFiles(path);
    }
    return /\.ts$/.test(name) && !/\.(spec|testing)\.ts$/.test(name)
      ? [path]
      : [];
  });
}

/** The arguments of a call that opens at `from`, each as its source text. */
function argumentsAt(text: string, from: number): string[] {
  const found: string[] = [];
  let depth = 0;
  let start = from;
  let quote = '';
  for (let at = from; at < text.length; at += 1) {
    const char = text[at];
    if (quote) {
      if (char === '\\') {
        at += 1;
      } else if (char === quote) {
        quote = '';
      }
    } else if (char === "'" || char === '"' || char === '`') {
      quote = char;
    } else if ('([{'.includes(char)) {
      depth += 1;
    } else if (')]}'.includes(char)) {
      if (depth === 0) {
        found.push(text.slice(start, at).trim());
        return found.filter(Boolean);
      }
      depth -= 1;
    } else if (char === ',' && depth === 0) {
      found.push(text.slice(start, at).trim());
      start = at + 1;
    }
  }
  return found;
}

/** A template or a literal as an address: every `${...}` is an identifier, unless it names a constant of the file. */
function addressOf(literal: string, text: string): string | null {
  const body = literal.slice(1, -1);
  let known = true;
  const address = body.replace(/\$\{([^}]*)\}/g, (_, inner: string) => {
    if (/^[A-Z_]+$/.test(inner.trim())) {
      const constant = read(inner.trim(), text);
      known &&= constant !== null;
      return constant ?? '';
    }
    return ':p';
  });
  return known ? address : null;
}

/** The address an expression gives, or `null` where it cannot be read. */
function read(expression: string, text: string): string | null {
  const source = expression.trim();
  if (/^(['"`])[^]*\1$/.test(source)) {
    return addressOf(source, text);
  }
  // A route of the contract: the object itself is asked.
  const route = /^([A-Z_]+_ROUTES)\.(\w+)(\(|$)/.exec(source);
  if (route) {
    const member = (contract as Record<string, unknown>)[route[1]] as
      | Record<string, unknown>
      | undefined;
    const value = member?.[route[2]];
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'function') {
      return String(
        (value as (...ids: string[]) => unknown)(':p', ':p', ':p', ':p'),
      );
    }
    return null;
  }
  // A constant of the same file, or a helper of it called with its arguments.
  const named = /^(\w+)(?:\(([^]*)\))?$/.exec(source);
  if (!named) {
    return null;
  }
  const [, name, given] = named;
  if (given === undefined) {
    const constant = new RegExp(
      `const ${name}(?::[^=]+)? =\\s*(\`[^\`]*\`|'[^']*')`,
    ).exec(text)?.[1];
    return constant ? addressOf(constant, text) : null;
  }
  const helper = new RegExp(
    `const ${name} = \\(([^)]*)\\)(?::\\s*\\w+)?\\s*=>\\s*(\`[^\`]*\`)`,
  ).exec(text);
  if (!helper) {
    return null;
  }
  // Each parameter becomes what the call gives it: fixed text where the call
  // (or the parameter's default) writes fixed text, an identifier otherwise.
  const literal = /^['`]([^'`]*)['`]$/;
  const args = argumentsAt(`${given})`, 0);
  const template = helper[1].split(',').reduce((body, parameter, at) => {
    const [, parameterName, fallback] =
      /^\s*(\w+)[^=]*(?:=\s*(.+?))?\s*$/.exec(parameter) ?? [];
    const value = args[at] ?? fallback ?? '';
    const fixed = literal
      .exec(value.trim())?.[1]
      .replace(/\$\{[^}]*\}/g, '${id}');
    return body.split(`\${${parameterName}}`).join(fixed ?? '${id}');
  }, helper[2]);
  return addressOf(template, text);
}

function webCalls(root = process.cwd()): WebCalls {
  const calls: WebCall[] = [];
  const unread: string[] = [];
  for (const path of sourceFiles(join(root, SOURCE))) {
    const text = readFileSync(path, 'utf8');
    // Only where `api` is the API client itself: a feature's own wrapper of that name is not a call.
    if (!text.includes('api = inject(ApiClientService)')) {
      continue;
    }
    const file = path.slice(root.length + 1);
    for (const match of text.matchAll(CALL)) {
      const [first, , third] = argumentsAt(text, match.index + match[0].length);
      const address = first === undefined ? null : read(first, text);
      if (address === null) {
        unread.push(`${file}: ${first}`);
        continue;
      }
      const verb = match[1].toUpperCase();
      const method =
        verb === 'DOWNLOAD' ? (third?.includes('POST') ? 'POST' : 'GET') : verb;
      calls.push({ method, path: address.split('?')[0], file });
    }
  }
  return { calls, unread };
}

const partsOf = (path: string): string[] => path.split('/').filter(Boolean);

/** True where a registered address is the one a call names: an identifier of the call only where the registry has one. */
function names(route: string, call: WebCall): boolean {
  const [method, address] = route.split(' ');
  const registered = partsOf(address);
  const called = partsOf(call.path);
  return (
    method === call.method &&
    registered.length === called.length &&
    registered.every((part, at) =>
      part.startsWith(':') ? true : part === called[at],
    ) &&
    called.every((part, at) => part !== ':p' || registered[at].startsWith(':'))
  );
}

describe('the registry of operations', () => {
  const { calls, unread } = webCalls();

  it('reads the address of every call the web client makes', () => {
    expect(unread).toEqual([]);
    // Enough calls that the reading cannot have silently found next to nothing.
    expect(calls.length).toBeGreaterThan(70);
  });

  it('lists every method and address the web client calls', () => {
    const unlisted = calls
      .filter((call) => !REGISTRY.some(({ route }) => names(route, call)))
      .map((call) => `${call.method} ${call.path} (${call.file})`);
    expect(unlisted).toEqual([]);
  });

  it('lists nothing twice', () => {
    const routes = REGISTRY.map(({ route }) => route);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it('keeps every handler in the file of the module its entry names', () => {
    const misplaced = Object.entries(HANDLERS).flatMap(([module, routes]) =>
      Object.keys(routes).filter(
        (key) => REGISTRY.find(({ route }) => route === key)?.module !== module,
      ),
    );
    expect(misplaced).toEqual([]);
  });

  it('answers every operation but adding several people at once, which only the platform does', () => {
    expect(pendingRoutes(HANDLERS)).toEqual(['POST /users/bulk']);
    expect(built(HANDLERS)).toBe(REGISTRY.length - 1);
  });
});

function built(handlers: typeof HANDLERS): number {
  return Object.values(handlers).reduce(
    (total, routes) => total + Object.keys(routes).length,
    0,
  );
}
