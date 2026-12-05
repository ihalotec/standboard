// Only compares finalized synthetic QA speech, never production transcripts.
const REFERENCES = { en: 'this is a standup test', id: 'ini adalah tes rapat harian' };
const LIMIT = 600;

function normalize(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .replace(/\bstand\s+up\b/g, 'standup');
}

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
    }
    row = next;
  }
  return row[b.length];
}

export function scoreSyntheticTranscript(text, locale = 'en') {
  const REFERENCE = Object.hasOwn(REFERENCES, locale) ? REFERENCES[locale] : null;
  if (!REFERENCE) return { accepted: false, percent: 0 };
  if (typeof text !== 'string' || !text || text.length > LIMIT) return { accepted: false, percent: 0 };
  const normalized = normalize(text);
  if (normalized.length > LIMIT) return { accepted: false, percent: 0 };
  // Score the whole utterance; extra or hallucinated words count as edits.
  if (!normalized || (normalized !== REFERENCE &&
      (REFERENCE.startsWith(normalized) || REFERENCE.endsWith(normalized)))) {
    return { accepted: false, percent: 0 };
  }
  const candidateSymbols = Array.from(normalized);
  const referenceSymbols = Array.from(REFERENCE);
  const denominator = Math.max(candidateSymbols.length, referenceSymbols.length);
  const distance = editDistance(candidateSymbols, referenceSymbols);
  return {
    accepted: distance * 10 <= denominator,
    percent: Math.floor(100 * (denominator - distance) / denominator),
  };
}

export function createFinalTranscriptMatcher(locale = 'en') {
  let words = '', overflow = false;
  return {
    acceptEvent(type, text) {
      if (type !== 'final' || typeof text !== 'string' || overflow) return;
      const segment = text.trim();
      if (!segment) return;
      if (segment.length + words.length + (words ? 1 : 0) > LIMIT) {
        overflow = true;
        words = '';
        return;
      }
      words = words ? words + ' ' + segment : segment;
    },
    status(inputEnded) {
      const result = scoreSyntheticTranscript(words, locale);
      return { accepted: inputEnded === true && result.accepted, percent: result.percent };
    },
  };
}
