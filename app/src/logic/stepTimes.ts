// Finds cooking times in a step's text, such as "bake for 12 to 15 minutes".
// The steps are plain text, so this reads them; it never guesses a time.

export interface StepTime {
  /** For a range, the lower time: you can check the food, then add more. */
  seconds: number;
  /** What the timer runs for: '12 min'. */
  timer_label: string;
  /** What the step says: '12 to 15 min', or the same as timer_label. */
  label: string;
}

const UNITS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty ninety'.split(' ');
const TENS_VALUE: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const WORDS: Record<string, number> = { a: 1, an: 1, 'half a': 0.5, 'half an': 0.5 };
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

// A regular expression, built from named parts. (?:…) groups without keeping.
const NUMBER = String.raw`(?:\d+\s+\d/\d|\d/\d|\d+(?:\.\d+)?\s?[½¼¾]?|[½¼¾]|${Object.keys(WORDS)
  .sort((a, b) => b.length - a.length)
  .join('|')})`;
const UNIT = '(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)';
/** "1 hour", "1 hour 30 minutes", "1 hour and 30 mins", "10-minute" */
const amount = (unit: string) => String.raw`${NUMBER}[\s-]*${unit}\b\.?`;
const and = (unit: string) => String.raw`(?:\s*(?:,|and)?\s*${amount(unit)})?`;
const [HOURS, MINUTES, SECONDS] = ['(?:hours?|hrs?)', '(?:minutes?|mins?)', '(?:seconds?|secs?)'];
// Only from big to small, so "3 minutes and 2 minutes" stays two times
const DURATION = `(?:${amount(HOURS)}${and(MINUTES)}${and(SECONDS)}|${amount(MINUTES)}${and(SECONDS)}|${amount(SECONDS)})`;
/** One duration, or a range: "12 to 15 minutes", "12-15 mins", "50 minutes to 1 hour" */
const TIME = new RegExp(
  String.raw`(?<![\w.,/½¼¾])(?:(${NUMBER})\s*(?:-|–|—|\bto\b|\bor\b)\s*(${DURATION})|(${DURATION})(?:\s*(?:-|–|—|\bto\b|\bor\b)\s*(${DURATION}))?)`,
  'gi',
);
const PART = new RegExp(String.raw`(${NUMBER})[\s-]*(${UNIT})\b`, 'gi');

/** Straight before a time: "stirring every 2 minutes", "eat within 2 hours". */
const NOT_COOKING_BEFORE = /\b(?:every|within)\s*$/i;
/** Anywhere before it in the sentence, these make it about keeping food: "keeps in the fridge for". */
const STORING =
  /\b(?:keeps|kept|will keep|keep (?:it |them )?(?:for|up to|refrigerated|frozen|in (?:the|an?) (?:fridge|freezer|airtight))|store[sd]?|storing|lasts|leftovers (?:will )?(?:keep|last)|(?:eat|use) (?:it |them )?(?:in|by))\b[^.;!?]*$/i;
/** After one: "2 hours ahead", "a 12 hour old loaf", "5 minutes before the end". */
const NOT_COOKING_AFTER = /^[\s-]*(?:old|ahead|in advance|earlier|beforehand|less|fewer|before the end)\b/i;
const DAY = 24 * 60 * 60;

/** Writes the many ways to say a number one way: "twenty-five" → "25", "between 5 and 7" → "5 to 7". */
function inDigits(step: string): string {
  const any = (words: string[]) => words.join('|');
  return step
    .replace(new RegExp(String.raw`\b(${any(TENS)})(?:[\s-](${any(UNITS.slice(0, 9))}))?\b`, 'gi'), (_, tens, one) =>
      String(TENS_VALUE[tens.toLowerCase()] + (one ? UNITS.indexOf(one.toLowerCase()) + 1 : 0)),
    )
    .replace(new RegExp(String.raw`\b(${any(UNITS)})\b`, 'gi'), (word) => String(UNITS.indexOf(word.toLowerCase()) + 1))
    .replace(/\b(\d+) and a half\b/gi, '$1½')
    .replace(/\b(?:an?|1) (hour|minute) and a half\b/gi, '1½ $1s')
    .replace(/\bbetween (\d+) and (\d+)\b/gi, '$1 to $2')
    .replace(/(\d|½) (?:more|further|extra|additional) (?=hour|hr|min|sec)/gi, '$1 ');
}

/** Every time in the step you could set a timer for, in order. The same time twice is listed once. */
export function findTimes(text: string): StepTime[] {
  const step = inDigits(text);
  const times: StepTime[] = [];
  for (const match of step.matchAll(TIME)) {
    const [found, bareFrom, bareTo, from, to] = match;
    const before = step.slice(0, match.index);
    if (NOT_COOKING_BEFORE.test(before) || STORING.test(before)) continue;
    if (NOT_COOKING_AFTER.test(step.slice(match.index + found.length))) continue;

    let seconds: number;
    let upTo: number | null = null;
    if (bareTo) {
      // "12 to 15 minutes": the first number takes the unit of the second
      const unit = bareTo.match(new RegExp(UNIT, 'i'))![0];
      seconds = numberOf(bareFrom) * secondsIn(unit);
      upTo = secondsOf(bareTo);
    } else {
      seconds = secondsOf(from);
      upTo = to ? secondsOf(to) : null;
    }
    seconds = Math.round(seconds);
    if (seconds <= 0 || seconds > DAY) continue;
    const timer_label = durationLabel(seconds);
    const label = upTo !== null && upTo > seconds ? rangeLabel(seconds, Math.round(upTo)) : timer_label;
    if (!times.some((time) => time.label === label)) times.push({ seconds, timer_label, label });
  }
  return times;
}

function numberOf(text: string): number {
  const word = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (word in WORDS) return WORDS[word];
  // '1 1/2' and '1½' are the whole number plus the fraction
  return (word.match(/\d\/\d|\d+(?:\.\d+)?|[½¼¾]/g) ?? []).reduce((sum, part) => {
    if (part.includes('/')) return sum + Number(part[0]) / Number(part[2]);
    return sum + (FRACTIONS[part] ?? Number(part));
  }, 0);
}

const secondsIn = (unit: string) => (/^h/i.test(unit) ? 3600 : /^m/i.test(unit) ? 60 : 1);

const secondsOf = (duration: string) =>
  [...duration.matchAll(PART)].reduce((sum, [, number, unit]) => sum + numberOf(number) * secondsIn(unit), 0);

/** 720 → '12 min', 5400 → '1 h 30 min', 30 → '30 sec'. */
export function durationLabel(seconds: number): string {
  const parts = [
    [Math.floor(seconds / 3600), 'h'],
    [Math.floor((seconds % 3600) / 60), 'min'],
    [seconds % 60, 'sec'],
  ] as const;
  return parts
    .filter(([amount]) => amount > 0)
    .map(([amount, unit]) => `${amount} ${unit}`)
    .join(' ');
}

/** '12 to 15 min', but '50 min to 1 h'. */
function rangeLabel(from: number, to: number): string {
  const [a, b] = [durationLabel(from), durationLabel(to)];
  const [amount, unit, ...more] = a.split(' ');
  return more.length === 0 && b.split(' ').length === 2 && b.endsWith(` ${unit}`) ? `${amount} to ${b}` : `${a} to ${b}`;
}
