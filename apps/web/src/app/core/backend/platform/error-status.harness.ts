import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ERROR_STATUS } from '@orbit360/contract';
import { PLATFORM_CODES, refusalFrom } from './error-codes';

/**
 * Every code the database registers (`app.error_status`, in the migrations)
 * is one the web client has an answer for: a code of the contract with the
 * same status, or one of the platform's own with a contract code to stand
 * for it. Read from the migrations, so a code added there fails here.
 */
describe('the codes the database refuses with', () => {
  it('are each known to the web client', async () => {
    const fs = (await import('node:fs' as string)) as {
      readdirSync(path: string): string[];
      readFileSync(path: string, encoding: string): string;
    };
    const folder = 'supabase/migrations';
    const registered = new Map<string, number>();
    for (const file of fs.readdirSync(folder).sort()) {
      const sql = fs.readFileSync(`${folder}/${file}`, 'utf8');
      for (const insert of sql.matchAll(
        /insert into app\.error_status[^;]*;/g,
      )) {
        for (const [, code, status] of insert[0].matchAll(
          /\('([A-Z_]+)',\s*(\d{3})\)/g,
        )) {
          registered.set(code, Number(status));
        }
      }
    }
    expect(registered.size).toBeGreaterThan(40);
    const contract = new Set<string>(ERROR_CODES);
    const unknown: string[] = [];
    for (const [code, status] of registered) {
      const refusal = refusalFrom({
        ok: false,
        status,
        body: { code, message: 'Said by the database.' },
      });
      if (contract.has(code)) {
        if (code !== 'PAYLOAD_TOO_LARGE' && refusal.code !== code) {
          unknown.push(`${code}: answered as ${refusal.code}`);
        }
        if (
          code !== 'PAYLOAD_TOO_LARGE' &&
          ERROR_STATUS[code as keyof typeof ERROR_STATUS] !== status
        ) {
          unknown.push(`${code}: ${status} in the database`);
        }
      } else if (!(code in PLATFORM_CODES)) {
        unknown.push(`${code}: no answer for it`);
      }
    }
    console.log(`codes registered by the database: ${registered.size}`);
    expect(unknown).toEqual([]);
  });
});
