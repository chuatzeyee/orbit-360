// The web client's copy of the rules of an address, read from the contract's
// own source so that a test here can hold the database to it. The contract
// is a CommonJS package of TypeScript, which Node will not import as it
// stands: the one file is stripped of its types and loaded as a module.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface TenantRules {
  RESERVED_SLUGS: readonly string[];
  FREE_SERVICE_LIMITS: Record<string, number>;
  isSlug(value: unknown): boolean;
  isReservedSlug(slug: string): boolean;
  slugSkeleton(slug: string): string;
}

export async function tenantRules(): Promise<TenantRules> {
  const source = readFileSync(
    new URL('../../../libs/contract/src/contract/tenant.ts', import.meta.url),
    'utf8',
  );
  const folder = mkdtempSync(join(tmpdir(), 'orbit-contract-'));
  const file = join(folder, 'tenant.mjs');
  writeFileSync(file, stripTypeScriptTypes(source));
  return (await import(pathToFileURL(file).href)) as TenantRules;
}
