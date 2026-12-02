// ============================================================
// SPEECH RECOGNITION (Web Speech API) for the "Say it!" game.
// Spoken output lives in src/audio/player.ts.
// ============================================================

// Minimal typings for the (still non-standard) speech recognition API.
interface RecognitionAlt { transcript: string }
interface RecognitionEvent { results: ArrayLike<ArrayLike<RecognitionAlt>> }
export interface Recognizer {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; abort(): void;
}
type RecognizerCtor = new () => Recognizer;
const recognizerCtor = (): RecognizerCtor | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
};

export const speech = {
  recogSupported: () => !!recognizerCtor(),

  // Listen for one Spanish utterance. Call this straight from a tap: some
  // browsers (Safari especially) only open the microphone during a user gesture.
  // Returns the recogniser (call .abort() to cancel).
  //
  // Every call ends exactly once: onResult or onError, then onEnd. Some browsers
  // never report back when the mic fails to open, so a watchdog gives up after
  // `timeoutMs` with the error "timeout"; without it a game could wait forever.
  listen({ onResult, onError, onEnd, timeoutMs = 9000 }: { onResult?: (alts: string[]) => void; onError?: (e: string) => void; onEnd?: () => void; timeoutMs?: number }): Recognizer | null {
    const SR = recognizerCtor();
    if (!SR) { onError?.("unsupported"); onEnd?.(); return null; }
    let r: Recognizer;
    try { r = new SR(); } catch { onError?.("unsupported"); onEnd?.(); return null; }
    let settled = false, ended = false;
    const end = () => { if (ended) return; ended = true; clearTimeout(watchdog); onEnd?.(); };
    const fail = (e: string) => { if (settled) return; settled = true; onError?.(e); end(); };
    const watchdog = setTimeout(() => { fail("timeout"); try { r.abort(); } catch { /* ignore */ } }, timeoutMs);
    r.lang = "es-ES";
    r.continuous = false;
    r.interimResults = false;
    r.maxAlternatives = 3;
    r.onresult = e => {
      if (settled) return;
      const alts: string[] = [];
      for (let i = 0; i < e.results[0].length; i++) alts.push(e.results[0][i].transcript);
      settled = true;
      onResult?.(alts);
      end();
    };
    r.onerror = e => fail(e.error || "error");
    // Ended without a word or an error: treat it as "didn't hear anything".
    r.onend = () => fail("no-speech");
    try { r.start(); } catch (err) { fail(err instanceof Error && /not.?allowed/i.test(err.message) ? "not-allowed" : "error"); }
    return r;
  },
};

// How close are two strings? 0–1 (1 = identical). Ignores case, punctuation
// and accents so children aren't penalised for the recogniser's spelling.
// Recognisers often write numbers as digits ("10", "las 10:00"); spell them
// out so "página diez" still matches.
const UNITS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince",
  "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis",
  "veintisiete", "veintiocho", "veintinueve"];
const TENS: Record<number, string> = { 3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa" };
export function numberToSpanish(n: number): string | null {
  if (!Number.isInteger(n) || n < 0 || n > 100) return null;
  if (n === 100) return "cien";
  if (n < 30) return UNITS[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${UNITS[n % 10]}` : "");
}
export const spellNumbers = (s: string) => s.replace(/(\d+):00\b/g, "$1").replace(/\b\d+\b/g, d => numberToSpanish(Number(d)) ?? d);

export function similarity(a: string, b: string): number {
  const clean = (s: string) => spellNumbers(s).toLowerCase().trim()
    .replace(/[¿?¡!.,;:…]/g, "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");
  a = clean(a); b = clean(b);
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    }
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}
