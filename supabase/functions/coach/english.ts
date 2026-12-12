// The coach reads and answers in English, in Latin letters. Every guard of
// this folder (the fixed refusals, the checks on a reply) is a list of
// English patterns: a question or a reply in another language or another
// script would pass them all unread. So neither is let through. A question
// that is not English is answered with fixed words and reaches no model; a
// reply that is not English is thrown away.

const list = (text: string): Set<string> => new Set(text.split(/\s+/).filter((word) => word !== ''));

/** The small words English cannot do without. A sentence of any length holds some. */
const FUNCTION_WORDS = list(`
  a an the and or but if so to of in on at for with from by as is are was were be been being am do does did
  have has had not no it its this that these those i you your yours me my mine we our us they them their he she
  his her him what which who whom whose how why when where there here can could would should will shall may
  might must about into than then more most some any one out up over under again also just only very too
  im ive id ill its thats whats dont cant wont isnt arent didnt doesnt wasnt
`);

/**
 * Small words of the other languages people in Singapore write in Latin
 * letters (Malay, Indonesian, romanised Mandarin, Tamil and Hindi, Tagalog).
 * None is an English word or a common given name.
 */
const FOREIGN_WORDS = list(`
  yang saya anda awak kamu ini itu tidak dengan untuk dari daripada oleh adalah ialah akan sudah telah boleh
  kami kita mereka bukan kenapa mengapa bagaimana tentang kepada pada juga sangat tiada jika kalau kerana sebab
  tetapi tapi atau komen tulis menulis ditulis penulis pengurus rakan sekerja apakah siapakah macam mana
  xie shuo wode nide shenme weishenme
  mga niya ako ikaw siya bakit paano
  nahi nahin kya kyon kaise mera aap
`);

/** "Who", in those languages. One of these is enough. */
const FOREIGN_WHO = list('siapa siapakah sapa shei shui sinong kaun kisne yaar yaaru yaru quien');

const LETTERS = /\p{L}+/gu;
const NOT_LATIN = /(?=\p{L})\P{Script=Latin}/u;
// Marks no reader sees: joiners, direction marks, soft hyphens, private use.
const UNSEEN = /[\p{Cf}\p{Co}\p{Cn}]/u;

/** The text without the marks no reader sees. */
export function seen(text: string): string {
  return text.replace(/[\p{Cf}\p{Co}\p{Cn}]/gu, '');
}

function wordsOf(text: string): string[] {
  return (text.toLowerCase().replace(/['’]/g, '').match(LETTERS) ?? []);
}

function foreign(words: string[]): boolean {
  if (words.some((word) => FOREIGN_WHO.has(word))) {
    return true;
  }
  let english = 0;
  let other = 0;
  for (const word of words) {
    if (FUNCTION_WORDS.has(word)) {
      english += 1;
    } else if (FOREIGN_WORDS.has(word)) {
      other += 1;
    }
  }
  // Two small words of another language and fewer of English; or a long
  // sentence with hardly a small word of English in it.
  if (other >= 2 && other > english) {
    return true;
  }
  return words.length >= 8 && english / words.length < 0.12;
}

/**
 * Whether a text is, or holds a sentence that is, not English in Latin
 * letters, or carries a mark no reader would see. A rule of thumb on
 * purpose: it errs towards refusing.
 */
export function notEnglish(text: string): boolean {
  const tidy = text.normalize('NFKC');
  if (NOT_LATIN.test(tidy) || UNSEEN.test(tidy)) {
    return true;
  }
  if (foreign(wordsOf(tidy))) {
    return true;
  }
  return tidy.split(/[.?!;\n]+/).some((sentence) => foreign(wordsOf(sentence)));
}

/**
 * Everyday English words. A capitalised word that opens a sentence of a
 * reply is taken for a name unless it is one of these, or a word of the
 * questionnaire or of the reader's own.
 */
export const EVERYDAY = list(`
  a about above across act action after again against ahead all almost alone along already also although always
  am among an and another any anyone anything are around as ask asking at away
  back based be because been before begin beginning behind being below beside besides best better between
  beyond both bring but by
  can cannot care change check choose clear clearly close come comment comments common compare consider could
  day days dear did different do does done down during
  each early either else end enough even every everyone everything example
  far feedback feel few figure figures find first focus for from full further
  gap gaps general gently get give given go goal goals going good grace great group groups growth
  had hard has have having he hearing hello help helpful her here hi high him his hold honest hope how however
  i if imagine in indeed instead into is it its
  just
  keep keeping kind know knowing
  last later least less let lets like likely listening little long look looking low lower
  make making many may maybe me might more most much must my
  near neither never next no nobody none nor not note nothing notice now
  of often ok okay on once one only open or other others our out over overall own
  part peers people perhaps pick place plan please point possibly put
  question questions quite
  rather rating ratings reading ready real really recent reflect remember report reports right
  same say see seeing seems set several shall she should show since small so some someone something sometimes
  soon sorry start starting still strength strengths such sure
  take taken taking talk tell than thank thanks that the their them then there these they thing things think
  thinking this those though three through time to today together too try trying turn turning two
  under understand understood unless until up upon us use useful
  very view
  want was way we welcome well were what whatever when where whether which while who whose why will wish with
  within without wonder word words work working worth would
  yes yet you your yours yourself
  absolutely actually certainly clearly finally frankly honestly usually simply especially equally similarly
  fortunately unfortunately ideally hopefully obviously exactly firstly secondly lastly mostly partly slowly
  quickly surely sadly happily thankfully naturally typically
  agreed alright anyone apologies average averages based big biggest bringing building calm clarity
  collaboration communication compare conversations critical data decisions delegation describe difficult direct
  easy everybody fair feeling few fewer fine glad got half happy hearing hence higher highest hmm holding
  larger learning likewise looks manager managers meanwhile meetings mixed moreover name naming
  negative nevertheless nonetheless noted numbers off oh otherwise pattern patterns peer picture positive
  practice progress read respect rest results say score scores self share signals similar smaller sounds stay
  step steps strong suppose teamwork theme themes therefore thus tough true trust whenever wherever whichever
  widest wow write ah
`);

/**
 * Words that are a given name or a surname and an everyday word as well. A
 * word of the reader's or the manager's name is replaced in lower case too,
 * unless it is an everyday word or one of these: "he will help" stays.
 */
const NAME_AND_WORD = list(`
  april august june march mark bill rose joy faith dawn summer art rich pat sue young white brown black green
  king wise ray penny dale glen heath lane reed wade miles grant chase dean earl frank guy jack rob
  bay hill wood woods stone field ford brook church bell cook baker smith page price
`);

/** Whether a word in lower case is too ordinary to be replaced as a name. */
export function ordinary(word: string): boolean {
  const lower = word.toLowerCase();
  return EVERYDAY.has(lower) || NAME_AND_WORD.has(lower);
}

/** Endings English makes its own words with, and hardly a name carries. */
const ENGLISH_ENDING = /(?:ships?|ing|tion|tions|sion|ment|ments|ness|ity|ous|ive|able|ible|ally|ful|less|wards?|ever|ence|ance)$/;

/** Whether a word that opens a sentence reads as an English word and not a name. */
export function everyday(word: string): boolean {
  const lower = word.toLowerCase().replace(/['’].*$/, '');
  return EVERYDAY.has(lower) || (lower.length >= 6 && ENGLISH_ENDING.test(lower));
}
