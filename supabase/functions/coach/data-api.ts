// Calls to Orbit's own functions through the Data API, as the caller. The
// caller's Authorization and apikey headers are forwarded unchanged: the Data
// API verifies the token again and runs each function as that person, so the
// coach can read nothing the person could not. The function holds no key of
// the database and reads none from its environment.

export interface DataAnswer {
  status: number;
  body: any;
}

export interface Caller {
  authorization: string;
  apikey: string | null;
}

export async function rpc(
  fetcher: typeof fetch,
  supabaseUrl: string,
  caller: Caller,
  name: string,
  args: Record<string, unknown>,
): Promise<DataAnswer> {
  const headers: Record<string, string> = {
    authorization: caller.authorization,
    'content-type': 'application/json',
    'content-profile': 'api',
  };
  if (caller.apikey) {
    headers.apikey = caller.apikey;
  }
  try {
    const answer = await fetcher(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
    });
    const text = await answer.text();
    let body: unknown = null;
    try {
      body = text === '' ? null : JSON.parse(text);
    } catch {
      body = null;
    }
    return { status: answer.status, body };
  } catch {
    return { status: 0, body: null };
  }
}
