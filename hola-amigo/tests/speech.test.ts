import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SPEECH_TIMING, speech } from "../src/lib/speech.ts";

// A fake browser recogniser whose behaviour each test sets.
let mode: "silent" | "opens" | "ends" | "hears" | "throws" | "safari" | "interim-end" | "interim-nospeech" | "slow-talker" = "silent";
let stops = 0;
class FakeRecognizer {
  lang = ""; continuous = false; interimResults = false; maxAlternatives = 1;
  onresult: ((e: { results: ({ transcript: string }[] & { isFinal?: boolean })[] }) => void) | null = null;
  onaudiostart: (() => void) | null = null;
  onspeechend: (() => void) | null = null;
  private interim(t: string) { const r = Object.assign([{ transcript: t }], { isFinal: false }); this.onresult?.({ results: [r] }); }
  onerror: ((e: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start() {
    if (mode === "throws") throw new Error("not-allowed: needs a user gesture");
    if (mode === "ends") setTimeout(() => this.onend?.(), 10);
    if (mode === "hears") setTimeout(() => { this.onresult?.({ results: [[{ transcript: "hola" }, { transcript: "ola" }]] }); this.onend?.(); }, 10);
    if (mode !== "silent" && mode !== "ends" && mode !== "hears") setTimeout(() => this.onaudiostart?.(), 3000);   // e.g. after the permission prompt
    // Safari: words arrive as interim results, then nothing until stop() is called… and sometimes not even then.
    if (mode === "safari") setTimeout(() => { this.interim("buenos"); this.interim("buenos días"); }, 4000);
    if (mode === "interim-end") setTimeout(() => { this.interim("adiós"); this.onend?.(); }, 4000);
    if (mode === "interim-nospeech") setTimeout(() => { this.interim("gracias"); this.onerror?.({ error: "no-speech" }); this.onend?.(); }, 4000);
    // Starts talking just before the listening time runs out.
    if (mode === "slow-talker") setTimeout(() => this.interim("me llamo"), 3000 + 8500);
  }
  stop() { stops += 1; }
  abort() { setTimeout(() => { this.onerror?.({ error: "aborted" }); this.onend?.(); }, 1); }
}

beforeEach(() => { stops = 0; vi.useFakeTimers(); (globalThis as unknown as { window: unknown }).window = { webkitSpeechRecognition: FakeRecognizer }; });
afterEach(() => { vi.useRealTimers(); delete (globalThis as unknown as { window?: unknown }).window; });

const run = (timeoutMs?: number) => {
  const calls: string[] = [];
  speech.listen({ onResult: a => calls.push(`result:${a.join("|")}`), onError: e => calls.push(`error:${e}`), onEnd: () => calls.push("end"), timeoutMs });
  return calls;
};

describe("speech.listen always finishes, exactly once", () => {
  it("gives up when the browser never answers (the stuck-mic bug)", () => {
    mode = "silent";
    const calls = run(5000);
    vi.advanceTimersByTime(SPEECH_TIMING.open - 1);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(calls).toEqual(["error:timeout", "end"]);
  });
  it("starts the listening time when the mic opens, not at the tap", () => {
    mode = "opens";   // mic opens after 3s (permission prompt), then silence
    const calls = run(5000);
    vi.advanceTimersByTime(3000 + 4999);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(10);
    expect(calls).toEqual(["error:timeout", "end"]);
  });
  it("treats ending without a word as not hearing anything", () => {
    mode = "ends";
    const calls = run();
    vi.runAllTimers();
    expect(calls).toEqual(["error:no-speech", "end"]);
  });
  it("reports what it heard once", () => {
    mode = "hears";
    const calls = run();
    vi.runAllTimers();
    expect(calls).toEqual(["result:hola|ola", "end"]);
  });
  it("reports a refused start as a permission problem", () => {
    mode = "throws";
    const calls = run();
    vi.runAllTimers();
    expect(calls).toEqual(["error:not-allowed", "end"]);
  });
});

describe("speech.listen never throws away words it heard", () => {
  it("Safari: interim words only, never a final result — stops, then uses them", () => {
    mode = "safari";
    const calls = run(9000);
    vi.advanceTimersByTime(4000 + SPEECH_TIMING.quiet);
    expect(stops).toBe(1);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(SPEECH_TIMING.settle);
    expect(calls).toEqual(["result:buenos días", "end"]);
  });
  it("uses interim words when the browser ends without a final result", () => {
    mode = "interim-end";
    const calls = run();
    vi.advanceTimersByTime(4000);
    expect(calls).toEqual(["result:adiós", "end"]);
  });
  it("uses interim words when the browser then says no-speech", () => {
    mode = "interim-nospeech";
    const calls = run();
    vi.advanceTimersByTime(4000);
    expect(calls).toEqual(["result:gracias", "end"]);
  });
  it("doesn't cut off a child who starts talking just before time is up", () => {
    mode = "slow-talker";
    const calls = run(9000);
    vi.advanceTimersByTime(3000 + 9000);
    expect(calls).toEqual([]);
    vi.runAllTimers();
    expect(calls).toEqual(["result:me llamo", "end"]);
  });
});
