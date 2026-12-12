const $ = (id) => document.getElementById(id),
  mb = (n) => `${(n / 1e6).toFixed(1)} MB`,
  network = (id) => /^[afd]/.test(id);

// Only expand unambiguous shorthand. Show the exact wording; never evaluate it.
function expand(text) {
  const pair = /^(?:what is )?(\d+)\s*([+×x*−-])\s*(\d+)[?=]?$/i.exec(text);
  if (!pair) return text;
  const [, a, op, b] = pair;
  if (op === '+') return b === '0' ? `Add zero to ${a}. What do you get?` : `Calculate the sum of ${a} and ${b}.`;
  if ('-−'.includes(op)) return `Subtract ${b} from ${a}.`;
  return b === '1' ? `What is the product of ${a} and one?` : `Calculate ${a} multiplied by ${b}.`;
}

// A signpost, not a classifier trained on answers. Unknown wording has no preferred small mask.
const signs = [
  ['SEQ', /sequence|by twos?|comes next/], ['DIST', /distance|far apart/],
  ['RANGE2', /inclusive|through|integers? (?:are there )?(?:from|between)/],
  ['DIGITS2', /digits?/], ['MEMBER', /\b(odd|even)\b/],
  ['ENTRIES', /entries|items/], ['NUMBERS', /numbers .*list/],
  ['NEXT', /precedes?|follows?|right (after|before)|next integer|previous integer/],
  ['LG5', /least|greatest|smallest|largest/], ['SLf', /smaller|larger/],
  ['HD2', /half|double|twice/], ['ZERO', /add zero|plus zero/], ['ONE', /product .* and one|times one/],
  ['DIV', /quotient|divid|÷|\d\s*\//], ['MUL2', /multipl|times|product|[×*]|\d\s*x\s*\d/],
  ['ADD', /\badd|sum|plus|\+/], ['SUB2', /subtract|minus|difference|\d\s*[-−]/],
];
const suggest = (text) => signs.find(([, pattern]) => pattern.test(text.toLowerCase()))?.[0];

const examples = {
  MUL2: 'Calculate 6 multiplied by 7.', SLf: 'Which value is smaller: 7 or 15?',
  SEQ: 'The sequence is 13, 15, 17. If it continues by twos, what comes next?',
  ADD: 'Calculate the sum of 17 and 6.', LG5: 'Take the least of these integers: 7, 19, 12.',
  SUB2: 'Subtract 4 from 13.', HD2: 'What is half the number 26?',
  NUMBERS: 'Count the numbers in this list: 11, 34, 27, 3.',
  DIGITS2: 'How many decimal digits does 742 have?', DIV: 'Find the whole-number quotient 28 ÷ 4.',
  NEXT: 'What integer immediately follows 14?', DIST: 'Compute the distance between 7 and 15 on the number line.',
  ZERO: 'Add zero to 9. What do you get?', ONE: 'What is the product of 8 and one?',
  ENTRIES: 'How many entries are listed: map, nut, jar?', MEMBER: 'Find the odd member of this trio: 17, 14, 12.',
  RANGE2: 'Count from 8 through 11, including both ends. How many integers is that?',
};
// A lead from a single-pack search on the multiplication route. Offer only the questions
// and the stone, so the visitor can run both sides of the trade on their own machine.
const halving = [examples.HD2, 'What is half the number 12?'];

export { $, mb, network, expand, suggest, examples, halving };
