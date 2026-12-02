import { useEffect, useRef, useState } from "react";
import { voice } from "../audio/player.ts";
import { similarity, speech, type Recognizer } from "../lib/speech.ts";
import type { Word } from "../content/index.ts";
import { sayItRounds, type SayItem } from "../domain/sayit.ts";
import type { GameProps } from "./types.ts";
import { Button, SpeakButton } from "../components/ui.tsx";
import { Unsupported } from "./ChoiceGames.tsx";
import { Art } from "../components/Art.tsx";

type Outcome = "pass" | "close" | "fail";
const RESULTS: Record<Outcome, { emoji: string; title: string; color: string }> = {
  pass: { emoji: "🤩", title: "¡Perfecto!", color: "var(--mint-d)" },
  close: { emoji: "😊", title: "Close enough!", color: "var(--sun-d)" },
  fail: { emoji: "🙉", title: "Let’s try again!", color: "var(--coral-d)" },
};

// Say the word (and then whole sentences) aloud; the browser's speech recogniser checks it.
export function SayItGame({ words, sentences, onDone, onWord }: GameProps & { words: Word[]; sentences?: SayItem[] }) {
  const [pool] = useState(() => sayItRounds(words, sentences));
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"idle" | "listening" | "result">("idle");
  const [heard, setHeard] = useState<string | null>(null);
  const [result, setResult] = useState<Outcome | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const score = useRef(0);
  const scored = useRef(false);
  const recog = useRef<Recognizer | null>(null);
  const attempt = useRef(0);
  
  // Stop the microphone if the child leaves mid-listen.
  useEffect(() => () => { try { recog.current?.abort(); } catch { /* ignore */ } }, []);
  // Say each new word once, after any instructions that are playing.
  useEffect(() => { const w = pool[idx]; if (w) voice.spanish(w.es, { mode: "queue" }); }, [idx, pool]);

  if (!speech.recogSupported()) {
    return <Unsupported emoji="🎤" title="Microphone game not available"
      text="Speech recognition works best in Chrome, Edge or Safari. You can skip this one for now!" onSkip={() => onDone(0, 0)} />;
  }
  const word = pool[idx];
  if (!word) return null;
  const isSentence = word.kind === "sentence";

  // Tapping the mic opens it straight away (it must happen inside the tap, or
  // Safari won't allow it) and tapping again stops listening. The word itself
  // is played when it appears, and with "Listen first".
  const listen = () => {
    if (phase === "listening") { stopListening(); return; }
    setHeard(null); setResult(null); setErr(null);
    voice.stop();   // the mic shouldn't hear the app talking
    setPhase("listening");
    const run = ++attempt.current;   // ignore late events from an earlier, cancelled try
    recog.current = speech.listen({
      timeoutMs: isSentence ? 12000 : 9000,
      onResult: alts => {
        if (run !== attempt.current) return;
        // Start below zero so a completely different answer is still shown as "I heard…".
        const best = alts.reduce((b, t) => { const s = similarity(t, word.es); return s > b.s ? { t, s } : b; }, { t: "", s: -1 });
        // Sentences are longer, so a small slip counts for less; be a little kinder.
        const [pass, close] = isSentence ? [0.7, 0.5] : [0.75, 0.55];
        const res = best.s >= pass ? "pass" : best.s >= close ? "close" : "fail";
        setHeard(best.t);
        setResult(res);
        setPhase("result");
        const ok = res !== "fail";
        // Only the first scored attempt counts, but retries are encouraged.
        // Sentences aren't added to the word review deck.
        if (!scored.current) { scored.current = true; if (ok) score.current += 1; if (!isSentence) onWord?.(word.es, word.en, ok); }
      },
      onError: e => {
        if (run !== attempt.current) return;
        if (e === "not-allowed" || e === "service-not-allowed") setErr("I need permission to use the microphone. Ask a grown-up to allow it!");
        else if (e === "no-speech" || e === "timeout") setErr("I didn’t hear anything. Tap the mic and try a bit louder!");
        else if (e === "audio-capture") setErr("I can’t find a microphone. Ask a grown-up to check it!");
        else if (e !== "aborted") setErr("Oops! Tap the mic to try again.");
      },
      onEnd: () => { if (run !== attempt.current) return; recog.current = null; setPhase(p => (p === "listening" ? "idle" : p)); },
    });
  };
  const stopListening = () => {
    attempt.current += 1;
    try { recog.current?.abort(); } catch { /* ignore */ }
    recog.current = null;
    setPhase("idle");
  };

  const next = () => {
    attempt.current += 1;
    try { recog.current?.abort(); } catch { /* ignore */ }
    setHeard(null); setResult(null); setErr(null); setPhase("idle");
    scored.current = false;
    if (idx + 1 < pool.length) setIdx(idx + 1);
    else onDone(score.current, pool.length);
  };
  const r = result && RESULTS[result];

  return <div className="text-center">
    <div className="counter" style={{ marginBottom: 10 }}>{isSentence ? "Sentence" : "Word"} {idx + 1} / {pool.length}</div>
    <div key={idx} style={{ animation: "bounce-in .4s var(--ease-spring)" }}>
      {isSentence
        ? <>
          <div className="say-sentence-badge">💬 Now a whole sentence!</div>
          <div className="big-word big-word--sentence" lang="es" style={{ marginTop: 8 }}>{word.es}</div>
          <div className="say-hint" style={{ marginTop: 6 }}><i>{word.en}</i></div>
        </>
        : <>
          <div className="big-emoji"><Art e={word.emoji ?? "💬"} size={120} eager /></div>
          <div className="big-word" lang="es" style={{ marginTop: 4 }}>{word.es}</div>
          <div className="say-hint" style={{ marginTop: 6 }}>🗣️ say: <b>{word.say}</b> · <i>{word.en}</i></div>
        </>}
    </div>
    <div className="row row--center" style={{ margin: "14px 0 18px" }}>
      <SpeakButton text={word.es} size={46} label="Listen first" />
    </div>

    {!r && <>
      <button type="button" className={`mic-btn ${phase === "listening" ? "is-listening" : ""}`} onClick={listen}
        aria-label={phase === "listening" ? "Listening. Tap to stop" : isSentence ? "Tap and say the sentence" : "Tap and say the word"} aria-pressed={phase === "listening"}>🎤</button>
      <p className="say-hint" style={{ marginTop: 14, color: phase === "listening" ? "var(--coral-d)" : undefined }}>
        {phase === "listening" ? <>I’m listening… say “{word.es}”</> : isSentence ? "Listen first, then tap the mic and say it all!" : "Tap the mic and say the word!"}
      </p>
    </>}

    {r && <div style={{ animation: "bounce-in .4s var(--ease-spring)" }}>
      <Art e={r.emoji} size={80} eager />
      <div className="h2" style={{ color: r.color }}>{r.title}</div>
      {heard && <p className="small muted" style={{ marginTop: 4 }}>I heard: “{heard}”</p>}
    </div>}

    {err && <p className="form-error" style={{ marginTop: 12 }}>{err}</p>}

    <div className="row row--center row--wrap" style={{ gap: 10, marginTop: 18 }}>
      {(result === "fail" || result === "close") && <Button onClick={listen}>🎤 Try again</Button>}
      {(r || err)
        ? <Button variant="mint" onClick={next}>{idx + 1 < pool.length ? (pool[idx + 1].kind === "sentence" ? "Next →" : "Next word →") : "Finish 🏆"}</Button>
        : phase === "idle" && <Button variant="ghost" size="sm" onClick={next}>{isSentence ? "Skip this sentence" : "Skip this word"}</Button>}
    </div>
  </div>;
}
