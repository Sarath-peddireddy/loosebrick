// how words are written on screen: every line starts with a capital letter.
// this is only for show. json, tool names and what an agent sent inside a step stay exactly as they came
const SHORT = /^(ai|api|db|gps|id|json|llm|sql|ui|url)\b/i;

export function cap(x) {
  if (typeof x !== 'string' || !x) return x;
  if (SHORT.test(x)) return x.replace(SHORT, (w) => w.toUpperCase());
  // read_logs and getOrder are names from code, so they keep their letters
  if (/^[a-z]+(_|[A-Z])/.test(x)) return x;
  return x[0].toUpperCase() + x.slice(1);
}

// for our own text that has more than one sentence
export const sentences = (x) => typeof x === 'string' ? cap(x).replace(/([.?!]\s+)([a-z])/g, (m, end, letter) => end + letter.toUpperCase()) : x;
