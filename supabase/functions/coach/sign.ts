// Every reply the function gives is signed, and a history is taken only
// where each of its coach turns carries the function's own signature for
// this person, this run and this conversation, in this order. So a caller
// cannot put words in the coach's mouth to steer the model, reorder what it
// said, or bring a conversation from another report.
//
// A signature is  marker.n.prev.mac  where
//   marker  16 hexadecimal characters made for the conversation;
//   n       the number of the turn, from 1;
//   prev    a digest of the signature of the turn before (zeros for the first);
//   mac     HMAC-SHA-256 over the workspace, the run, the reader's person,
//           the marker, n, prev, what the reader said and the reply.
import type { HistoryItem, Reply } from './shapes.ts';

const encoder = new TextEncoder();

const hex = (bytes: ArrayBuffer | Uint8Array): string =>
  [...(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

const FIRST = '0'.repeat(16);

export interface Conversation {
  ws: string;
  cycleId: string;
  personId: string;
}

export interface Place {
  marker: string;
  /** The number the next turn takes. */
  next: number;
  prev: string;
}

/** The reply with its keys in one fixed order, so that the same reply is always the same bytes. */
function canonical(reply: Reply): string {
  return JSON.stringify([
    reply.text,
    reply.figures.map((f) => [f.questionId, f.group, f.question, f.mean, f.count, f.own]),
    reply.quotes.map((q) => [q.questionId, q.group, q.text]),
    reply.ask,
    reply.fixed,
  ]);
}

async function mac(secret: string, parts: unknown[]): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify(parts))));
}

async function link(signature: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(signature))).slice(0, 16);
}

/** Compares without stopping at the first difference. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let difference = 0;
  for (let at = 0; at < a.length; at += 1) {
    difference |= a.charCodeAt(at) ^ b.charCodeAt(at);
  }
  return difference === 0;
}

export function newMarker(random: (bytes: number) => Uint8Array): string {
  return hex(random(8));
}

export async function sign(
  secret: string, conversation: Conversation, place: Place, said: string, reply: Reply,
): Promise<string> {
  const code = await mac(secret, [
    conversation.ws, conversation.cycleId, conversation.personId,
    place.marker, place.next, place.prev, said, canonical(reply),
  ]);
  return `${place.marker}.${place.next}.${place.prev}.${code}`;
}

/**
 * Where the conversation stands after this history, or null where any coach
 * turn of it was not signed by the function for this conversation in this
 * order. A history may begin anywhere (the oldest pairs are dropped to keep
 * it short) but no pair may be missing from its middle.
 */
export async function verifyHistory(
  secret: string, conversation: Conversation, history: readonly HistoryItem[],
  random: (bytes: number) => Uint8Array,
): Promise<Place | null> {
  if (history.length === 0) {
    return { marker: newMarker(random), next: 1, prev: FIRST };
  }
  let place: Place | null = null;
  for (let at = 0; at + 1 < history.length; at += 2) {
    const reader = history[at];
    const coach = history[at + 1];
    if (reader.role !== 'reader' || coach.role !== 'coach') {
      return null;
    }
    const parts = coach.signature.split('.');
    if (
      parts.length !== 4 ||
      !/^[0-9a-f]{16}$/.test(parts[0]) ||
      !/^[1-9][0-9]{0,3}$/.test(parts[1]) ||
      !/^[0-9a-f]{16}$/.test(parts[2]) ||
      !/^[0-9a-f]{64}$/.test(parts[3])
    ) {
      return null;
    }
    const here: Place = { marker: parts[0], next: Number(parts[1]), prev: parts[2] };
    if (place && (here.marker !== place.marker || here.next !== place.next || here.prev !== place.prev)) {
      return null;
    }
    if (!place && here.next === 1 && here.prev !== FIRST) {
      return null;
    }
    const expected = await sign(secret, conversation, here, reader.text, coach.reply);
    if (!same(expected, coach.signature)) {
      return null;
    }
    place = { marker: here.marker, next: here.next + 1, prev: await link(coach.signature) };
  }
  return place;
}
