/**
 * Hindi (hi) and Marathi (mr) calm lexicons, plus the Devanagari matching rules.
 *
 * Why a separate file: Devanagari needs different matching from Latin text.
 * English entries are matched as substrings of the normalised text, which is
 * fine for space-delimited English. Devanagari is more agglutinative, so a bare
 * substring match on a short word produces false positives — "डर" (fear) would
 * match inside "अंडर" (under). Devanagari single words are therefore matched as
 * a *prefix of a whole token*, which still catches inflections
 * ("खतर" → खतरा, खतरे, खतरनाक) without matching mid-word.
 *
 * Hindi and Marathi share the script and a lot of vocabulary, so both lists are
 * applied to any Devanagari text and the matched phrases are de-duplicated.
 * Nothing here is a classifier; these are auditable heuristics. See
 * docs/ranking-spec.md.
 */

export const DEVANAGARI_RE = /[\u0900-\u097F]/;

/* ------------------------------------------------------------------ Hindi */

/** Conflict, outrage, drama and aggression framing (Hindi). */
export const OUTRAGE_WORDS_HI: readonly string[] = [
  'बहस', 'झगड़ा', 'झगडा', 'हमला', 'हमलावर', 'हमलों', 'तबाह', 'बर्बाद',
  'विवाद', 'विवादित', 'टकराव', 'आक्रोश', 'गुस्सा', 'नाराज़गी', 'बदला',
  'साजिश', 'षड्यंत्र', 'घोटाला', 'भ्रष्टाचार', 'फर्जी', 'झूठ', 'झूठा',
  'धोखा', 'धोखाधड़ी', 'लड़ाई', 'मारपीट', 'गिरफ्तार', 'आरोप', 'आरोपी',
  'दंगा', 'हंगामा', 'बवाल', 'अपमान', 'बेइज़्ज़त', 'बेइज्जत', 'कलंक',
  'मुकदमा', 'चुनौती', 'बगावत', 'विद्रोह', 'हिंसा', 'झड़प', 'धमाका',
  'तमाशा', 'बदनामी', 'जलील', 'खून', 'हत्या', 'कत्ल',
];

/** Fear, doom, catastrophe and threat framing (Hindi). */
export const FEAR_WORDS_HI: readonly string[] = [
  'खतरा', 'खतरे', 'खतरनाक', 'डर', 'डरावना', 'भय', 'भयानक', 'खौफ',
  'आतंक', 'आतंकी', 'तबाही', 'महामारी', 'आपदा', 'संकट', 'मौत', 'मृत्यु',
  'चेतावनी', 'धमकी', 'विनाश', 'प्रलय', 'संहार', 'हादसा', 'दुर्घटना',
  'बीमारी', 'महंगाई', 'महँगाई', 'अकाल', 'बाढ़', 'भूकंप', 'तूफान', 'जहर',
  'ज़हर', 'संक्रमण', 'तनाव', 'चिंता', 'हड़कंप', 'भुखमरी', 'गरीबी',
  'बर्बादी', 'नुकसान', 'संक्रमित', 'मौतें',
];

/** Curiosity-gap and hype patterns (Hindi). */
export const CLICKBAIT_PATTERNS_HI: readonly string[] = [
  'आप चौंक जाएंगे', 'चौंकाने वाला', 'चौंकाने वाली', 'हैरान कर देने वाला',
  'हैरानी', 'सच्चाई', 'पर्दाफाश', 'पर्दाफ़ाश', 'खुलासा', 'बड़ा खुलासा',
  'राज खुला', 'राज खुल गया', 'जरूर देखें', 'ज़रूर देखें', 'ये देखिए',
  'वायरल', 'सनसनी', 'सनसनीखेज', 'गुप्त', 'रहस्य', 'अंतिम सच',
  'दुनिया हिल गई', 'कभी नहीं देखा', 'आप नहीं जानते', 'सच क्या है',
  'पोल खुल', 'बेनकाब', 'जिंदगी बदल', 'यही कारण है', 'मत चूको',
  'शेयर करें', 'अभी देखें',
];

/** Calm, constructive and skill-oriented signals (Hindi). */
export const POSITIVE_WORDS_HI: readonly string[] = [
  'सीखें', 'सीखो', 'सीखिए', 'शिक्षा', 'शैक्षिक', 'ट्यूटोरियल', 'पाठ',
  'ज्ञान', 'रेसिपी', 'पकाना', 'पकाने', 'व्यंजन', 'खाना', 'चाय', 'संगीत',
  'गाना', 'गीत', 'शास्त्रीय', 'राग', 'प्रकृति', 'जंगल', 'समुद्र', 'नदी',
  'पहाड़', 'बगीचा', 'फूल', 'पक्षी', 'जानवर', 'वन्यजीव', 'योग', 'ध्यान',
  'मेडिटेशन', 'शांत', 'आराम', 'कला', 'शिल्प', 'हस्तशिल्प', 'कहानी',
  'कविता', 'विज्ञान', 'इतिहास', 'गणित', 'पुस्तक', 'पढ़ाई', 'अभ्यास',
  'कार्यशाला', 'प्रयोग', 'सफर', 'यात्रा', 'संग्रहालय', 'तारे', 'अंतरिक्ष',
];

/* ---------------------------------------------------------------- Marathi */

/** Conflict, outrage, drama and aggression framing (Marathi). */
export const OUTRAGE_WORDS_MR: readonly string[] = [
  'भांडण', 'हल्ला', 'हल्ले', 'हल्लेखोर', 'संघर्ष', 'विरोध', 'आरोप',
  'आरोपी', 'घोटाळा', 'भ्रष्टाचार', 'फसवणूक', 'लढाई', 'मारहाण', 'टीका',
  'निषेध', 'गोंधळ', 'संताप', 'दंगा', 'चकमक', 'वाद', 'आक्रमण', 'अपमान',
  'बदनामी', 'कट', 'कारस्थान', 'खटला', 'आव्हान', 'बंड', 'हिंसा',
  'झटापट', 'धक्काबुक्की', 'निंदा', 'गुन्हा', 'अटक',
];

/** Fear, doom, catastrophe and threat framing (Marathi). */
export const FEAR_WORDS_MR: readonly string[] = [
  'धोका', 'धोके', 'धोकादायक', 'भीती', 'भीतीदायक', 'भय', 'धास्ती',
  'आतंक', 'संकट', 'आपत्ती', 'महामारी', 'भयंकर', 'मृत्यू', 'चेतावणी',
  'नाश', 'प्रलय', 'हादरा', 'अपघात', 'आजार', 'महागाई', 'पूर', 'भूकंप',
  'वादळ', 'विष', 'संसर्ग', 'तणाव', 'काळजी', 'खळबळ', 'नुकसान',
  'उपासमार', 'गरिबी', 'मृत्यूं', 'बळी',
];

/** Curiosity-gap and hype patterns (Marathi). */
export const CLICKBAIT_PATTERNS_MR: readonly string[] = [
  'आश्चर्यकारक', 'धक्कादायक', 'थक्क करणारे', 'थक्क', 'सत्य', 'पोलखोल',
  'खुलासा', 'मोठा खुलासा', 'गुपित', 'रहस्य', 'नक्की पहा', 'हे पहा',
  'व्हायरल', 'खळबळजनक', 'बेनकाब', 'कधीही न पाहिलेले', 'तुम्हाला माहीत नाही',
  'खरे काय', 'शेवटचे सत्य', 'जग हादरले', 'शेअर करा', 'आत्ता पहा',
  'चुकवू नका',
];

/** Calm, constructive and skill-oriented signals (Marathi). */
export const POSITIVE_WORDS_MR: readonly string[] = [
  'शिका', 'शिकवण', 'शिक्षण', 'ट्युटोरियल', 'धडा', 'ज्ञान', 'पाककृती',
  'स्वयंपाक', 'खाणे', 'चहा', 'संगीत', 'गाणे', 'गीत', 'शास्त्रीय', 'राग',
  'निसर्ग', 'जंगल', 'समुद्र', 'नदी', 'डोंगर', 'बाग', 'फुले', 'पक्षी',
  'प्राणी', 'योग', 'ध्यान', 'शांत', 'आराम', 'कला', 'हस्तकला', 'गोष्ट',
  'कविता', 'विज्ञान', 'इतिहास', 'गणित', 'पुस्तक', 'अभ्यास', 'कार्यशाळा',
  'प्रयोग', 'प्रवास', 'संग्रहालय', 'अवकाश', 'तारे',
];

/** The most distressing terms (Hindi), scored as a heavier tier. */
export const SEVERE_WORDS_HI: readonly string[] = [
  'खून', 'खूनी', 'हत्या', 'कत्ल', 'मौत', 'मौतें', 'मृत्यु', 'लाश', 'रक्त',
  'भयानक', 'भयंकर', 'संहार', 'तबाही', 'प्रलय', 'बर्बादी', 'पीड़ा', 'यातना',
  'नरसंहार', 'हिंसा', 'जख्म', 'घायल', 'मरना', 'आतंकी', 'दुर्घटना',
];

/** The most distressing terms (Marathi), scored as a heavier tier. */
export const SEVERE_WORDS_MR: readonly string[] = [
  'खून', 'हत्या', 'मृत्यू', 'मृत', 'रक्त', 'रक्तरंजित', 'भयंकर',
  'भीतीदायक', 'संहार', 'नाश', 'प्रलय', 'छळ', 'हिंसा', 'जखमी', 'मरणे',
  'आतंक', 'अपघात',
];

/* ---------------------------------------------------------- topic keywords */

/** Extra topic keywords for Hindi and Marathi, merged into TOPIC_RULES. */
export const TOPIC_KEYWORDS_HI_MR: Readonly<Record<string, readonly string[]>> = {
  news: ['समाचार', 'खबर', 'ख़बर', 'बातमी', 'वृत्त', 'न्यूज़', 'बुलेटिन', 'मुद्दा', 'बातम्या'],
  politics: ['राजनीति', 'राजकारण', 'सरकार', 'नेता', 'चुनाव', 'निवडणूक', 'मंत्री', 'पार्टी', 'संसद', 'विधानसभा', 'राजकीय पक्ष'],
  'true-crime': ['अपराध', 'गुन्हा', 'हत्या', 'खून', 'पोलीस', 'पोलिस', 'अटक', 'कोर्ट', 'न्यायालय', 'गुन्हेगार'],
  conflict: ['युद्ध', 'सेना', 'सैन्य', 'संघर्ष', 'हिंसा', 'आक्रमण'],
  finance: ['शेयर', 'बाजार', 'क्रिप्टो', 'निवेश', 'अर्थव्यवस्था', 'महागाई', 'पैसा', 'बँक', 'बैंक'],
  nature: ['प्रकृति', 'निसर्ग', 'जंगल', 'समुद्र', 'नदी', 'पक्षी', 'फूल', 'फुले', 'वन्यजीव', 'बाग', 'डोंगर'],
  music: ['संगीत', 'गीत', 'गाणे', 'गाना', 'राग', 'सुर', 'शास्त्रीय संगीत'],
  food: ['रेसिपी', 'पाककृती', 'पकाना', 'स्वयंपाक', 'खाना', 'खाणे', 'व्यंजन', 'चाय', 'चहा'],
  craft: ['शिल्प', 'हस्तशिल्प', 'हस्तकला', 'मिट्टी के बर्तन', 'लाकडी'],
  learning: ['शिक्षा', 'शिक्षण', 'सीखें', 'शिका', 'ट्यूटोरियल', 'ट्युटोरियल', 'पाठ', 'धडा', 'ज्ञान', 'अभ्यास'],
  calm: ['ध्यान', 'योग', 'शांत', 'मेडिटेशन', 'प्राणायाम'],
  space: ['अंतरिक्ष', 'अवकाश', 'इसरो', 'नासा', 'ग्रह', 'तारे'],
  technology: ['तकनीक', 'तंत्रज्ञान', 'प्रोग्रामिंग', 'सॉफ्टवेयर', 'कंप्यूटर', 'संगणक'],
  sport: ['खेल', 'क्रिकेट', 'फुटबॉल', 'खेळ'],
  comedy: ['कॉमेडी', 'विनोद', 'मजेदार', 'विनोदी'],
  gaming: ['गेमिंग', 'व्हिडिओ गेम', 'वीडियो गेम'],
};

/* --------------------------------------------------------------- matching */

/** Words containing at least one Devanagari character. */
export function devanagariTokens(text: string): string[] {
  return (text.match(/[\u0900-\u097F]+/g) ?? []);
}

/**
 * Every word token in the text, used for whole-word matching of Latin entries.
 * Latin words are space-delimited, so exact token matching is both sufficient
 * and far more precise than substring matching.
 */
export function wordTokens(text: string): string[] {
  // \p{M} matters: Devanagari vowel signs (matras) are combining marks, not
  // letters, so without it "शिका" tokenises as ["श", "क"].
  return (text.toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) ?? []);
}

/**
 * Matches lexicon entries against normalised text.
 *
 * - Multi-word entries (any script): substring of the normalised text.
 * - Devanagari single words: prefix of a whole token, so inflections match
 *   ("खतर" → खतरनाक) but mid-word fragments do not ("डर" inside "अंडर").
 * - Latin single words: **whole token**, or that token plus a plural "s".
 *
 * The Latin rule used to be a plain substring test, which produced real false
 * positives: "warm" matched "war", "families" matched "lie", "familiar" matched
 * "liar" and "deadline" matched "dead". On a search for "whale facts" that was
 * enough to label a David Attenborough documentary as conflict content. Whole-word
 * matching removes the class of bug; inflected forms are listed explicitly.
 */
export function matchEntries(
  normalizedText: string,
  tokens: readonly string[],
  entries: readonly string[],
): string[] {
  const tokenSet = new Set(tokens.map((t) => t.toLowerCase()));
  const out: string[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    const needle = entry.toLowerCase();
    if (needle.includes(' ')) {
      if (normalizedText.includes(needle)) out.push(entry);
      continue;
    }
    if (DEVANAGARI_RE.test(needle)) {
      if (tokens.some((t) => t.startsWith(needle))) out.push(entry);
      continue;
    }
    // Latin single word: whole token, or its plural.
    if (tokenSet.has(needle) || tokenSet.has(`${needle}s`)) out.push(entry);
  }
  return out;
}

/**
 * Removes entries that another entry already covers, so one word cannot count
 * twice. "nightmares" is dropped because "nightmare" plus the plural rule already
 * matches it, and "खूनी" is dropped because the Devanagari prefix rule already
 * matches it from "खून". The result is that a hit count means "distinct concepts
 * matched", which is what the penalty weights assume.
 */
export function collapseRedundant(entries: readonly string[]): string[] {
  const list = [...new Set(entries)];
  const set = new Set(list);
  return list.filter((entry) => {
    if (DEVANAGARI_RE.test(entry)) {
      return !list.some((other) => other !== entry && other.length < entry.length
        && entry.startsWith(other) && !other.includes(' '));
    }
    if (entry.endsWith('s') && !entry.includes(' ')) {
      return !set.has(entry.slice(0, -1));
    }
    return true;
  });
}

/** Merged Hindi + Marathi lists, with duplicates removed. */
export function mergeDevanagari(...lists: ReadonlyArray<readonly string[]>): string[] {
  return [...new Set(lists.flat())];
}

export type Script = 'latin' | 'devanagari' | 'mixed' | 'none';

/** Which script(s) a piece of text is written in. */
export function detectScript(text: string): Script {
  if (!text) return 'none';
  const hasDevanagari = DEVANAGARI_RE.test(text);
  const hasLatin = /[A-Za-z]/.test(text);
  if (hasDevanagari && hasLatin) return 'mixed';
  if (hasDevanagari) return 'devanagari';
  if (hasLatin) return 'latin';
  return 'none';
}

export type ContentLanguage = 'en' | 'hi' | 'mr' | 'unknown';

/*
 * Hindi and Marathi share a script, so telling them apart needs markers rather
 * than characters. These are frequent, highly distinctive function words. The
 * score is a heuristic and is reported as a guess, never as a fact — mixed and
 * short texts are frequently ambiguous, which is recorded in the limitations.
 */
const MARATHI_MARKERS = [
  'आहे', 'आहेत', 'आणि', 'मध्ये', 'साठी', 'होते', 'झाले', 'केले', 'जाते',
  'नाही', 'पण', 'तसेच', 'यांनी', 'त्यांनी', 'म्हणून', 'करण्यात', 'आला',
  'आली', 'झाला', 'झाली', 'असेल', 'होती', 'करून', 'पासून', 'वर',
];
const HINDI_MARKERS = [
  'है', 'हैं', 'और', 'में', 'के', 'की', 'को', 'से', 'नहीं', 'लेकिन',
  'हुआ', 'गया', 'कर', 'था', 'थी', 'थे', 'रहा', 'रही', 'जाएगा', 'किया',
  'अपने', 'यह', 'वह', 'क्या', 'कैसे', 'लिए', 'साथ',
];

function markerScore(tokens: readonly string[], markers: readonly string[]): number {
  let score = 0;
  for (const token of tokens) {
    for (const marker of markers) {
      if (token === marker || token.startsWith(marker)) {
        score += 1;
        break;
      }
    }
  }
  return score;
}

/**
 * Best-effort language guess for a title/description. Returns `en`, `hi`, `mr`
 * or `unknown`. Latin text is reported as `en`; Devanagari is scored against
 * Hindi and Marathi function words, and a tie is reported as `hi` (the larger
 * speaker base) with the caveat recorded in the docs.
 */
export function guessLanguage(text: string): ContentLanguage {
  if (!text) return 'unknown';
  const script = detectScript(text);
  if (script === 'latin') return 'en';
  if (script === 'none') return 'unknown';

  const tokens = devanagariTokens(text.toLowerCase());
  if (tokens.length === 0) return 'en';

  const marathi = markerScore(tokens, MARATHI_MARKERS);
  const hindi = markerScore(tokens, HINDI_MARKERS);

  if (marathi === 0 && hindi === 0) return 'unknown';
  // Marathi has distinctive endings; require it to clearly beat Hindi.
  if (marathi > hindi) return 'mr';
  return 'hi';
}
