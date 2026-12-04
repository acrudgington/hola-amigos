// ============================================================
// SPEECH RECOGNITION (Web Speech API) for the "Say it!" game.
// Spoken output lives in src/audio/player.ts.
// ============================================================

// Minimal typings for the (still non-standard) speech recognition API.
interface RecognitionAlt { transcript: string }
type RecognitionResult = ArrayLike<RecognitionAlt> & { isFinal?: boolean };
interface RecognitionEvent { results: ArrayLike<RecognitionResult> }
export interface Recognizer {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  start(): void; abort(): void; stop?(): void;
}
type RecognizerCtor = new () => Recognizer;
const recognizerCtor = (): RecognizerCtor | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
};

// Timings (ms). Exported for tests.
export const SPEECH_TIMING = {
  // Waiting for the mic to open. The first time, this includes the browser's
  // "allow microphone?" prompt, so it is generous and not part of `timeoutMs`.
  open: 20000,
  // After words stop arriving, ask the browser to finish up.
  quiet: 1200,
  // If it still hasn't finished after that, use what we heard.
  settle: 1500,
  // Someone is mid-sentence when time runs out: give them this much longer.
  grace: 3000,
};

export const speech = {
  recogSupported: () => !!recognizerCtor(),

  // Listen for one Spanish utterance. Call this straight from a tap: some
  // browsers (Safari especially) only open the microphone during a user gesture.
  // Returns the recogniser (call .abort() to cancel).
  //
  // Every call ends exactly once: onResult or onError, then onEnd.
  //  - Some browsers never report back when the mic fails to open, so a
  //    watchdog gives up with the error "timeout"; without it a game could
  //    wait forever. The `timeoutMs` listening time starts when the mic is
  //    actually open, not at the tap (the permission prompt can take a while).
  //  - Some browsers (Safari on iPhone and iPad) hear the words but never send
  //    a final result until they are told to stop. So we ask for interim
  //    results, stop the recogniser once the words pause, and if it still
  //    doesn't finish we use the last words we heard rather than throwing
  //    them away and saying "I didn't hear anything".
  listen({ onResult, onError, onEnd, timeoutMs = 9000 }: { onResult?: (alts: string[]) => void; onError?: (e: string) => void; onEnd?: () => void; timeoutMs?: number }): Recognizer | null {
    const SR = recognizerCtor();
    if (!SR) { onError?.("unsupported"); onEnd?.(); return null; }
    let r: Recognizer;
    try { r = new SR(); } catch { onError?.("unsupported"); onEnd?.(); return null; }
    let settled = false, ended = false, heard: string[] = [];
    let watchdog: ReturnType<typeof setTimeout> | undefined, quiet: ReturnType<typeof setTimeout> | undefined, settle: ReturnType<typeof setTimeout> | undefined;
    const clear = () => { clearTimeout(watchdog); clearTimeout(quiet); clearTimeout(settle); };
    const end = () => { if (ended) return; ended = true; clear(); onEnd?.(); };
    const finish = (alts: string[]) => { if (settled) return; settled = true; clear(); onResult?.(alts); end(); };
    const fail = (e: string) => { if (settled) return; settled = true; clear(); onError?.(e); end(); };
    const kill = () => { try { r.abort(); } catch { /* ignore */ } };
    // Ask the browser to wrap up (stop keeps what it heard; abort throws it away).
    const wrapUp = () => {
      if (settled) return;
      try { if (r.stop) r.stop(); } catch { /* ignore */ }
      clearTimeout(settle);
      settle = setTimeout(() => { if (heard.length) { finish(heard); kill(); } }, SPEECH_TIMING.settle);
    };
    const timeUp = () => {
      if (settled) return;
      if (heard.length) { finish(heard); kill(); return; }
      fail("timeout"); kill();
    };
    const arm = (ms: number) => { clearTimeout(watchdog); watchdog = setTimeout(timeUp, ms); };
    arm(Math.max(timeoutMs, SPEECH_TIMING.open));

    r.lang = "es-ES";
    r.continuous = false;
    r.interimResults = true;
    r.maxAlternatives = 3;
    // The mic is open: now the child gets the full listening time.
    r.onaudiostart = () => { if (!settled) arm(timeoutMs); };
    r.onresult = e => {
      if (settled || !e.results.length) return;
      const res = e.results[e.results.length - 1];
      const alts: string[] = [];
      for (let i = 0; i < res.length; i++) { const t = res[i]?.transcript?.trim(); if (t) alts.push(t); }
      if (!alts.length) return;
      // Older recognisers don't mark results at all: those are final.
      if (res.isFinal !== false) { finish(alts); return; }
      heard = alts;
      clearTimeout(quiet);
      quiet = setTimeout(wrapUp, SPEECH_TIMING.quiet);
      // Still talking when time is nearly up? Don't cut them off mid-word.
      arm(SPEECH_TIMING.grace + SPEECH_TIMING.quiet + SPEECH_TIMING.settle);
    };
    r.onspeechend = () => { if (!settled && heard.length) { clearTimeout(quiet); wrapUp(); } };
    r.onerror = e => {
      // "no-speech" after we already caught some words: use them.
      if (heard.length && e.error !== "aborted" && e.error !== "not-allowed" && e.error !== "service-not-allowed") { finish(heard); return; }
      fail(e.error || "error");
    };
    // Ended without a final result: use any words we caught, otherwise
    // treat it as "didn't hear anything".
    r.onend = () => { if (heard.length) finish(heard); else fail("no-speech"); };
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
