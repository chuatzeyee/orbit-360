// How zod is set up, imported for its effect by every file that writes a schema. The web
// app's content security policy allows no eval, and zod asks the browser whether it may
// compile its checks with one the first time a schema reads an object: the browser
// refuses, the policy holds, and a violation is reported on every load. Told here not to
// compile, zod never asks.
import { config } from 'zod';

config({ jitless: true });
