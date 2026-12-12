// The entry on Supabase. Everything else is in handler.ts, which the tests
// and the local server run under Node.
import { depsFromEnv, handle } from './handler.ts';

// Deno is the runtime of Supabase Edge Functions; this file is run nowhere else.
declare const Deno: {
  serve(handler: (request: Request) => Promise<Response>): unknown;
  env: { get(name: string): string | undefined };
};

Deno.serve((request: Request) => handle(request, depsFromEnv(Deno.env)));
