import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { speech } from "../src/lib/speech.ts";

// A fake browser recogniser whose behaviour each test sets.
let mode: "silent" | "ends" | "hears" | "throws" = "silent";
class FakeRecognizer {
  lang = ""; continuous = false; interimResults = false; maxAlternatives = 1;
  onresult: ((e: { results: { transcript: string }[][] }) => void) | null = null;
  onerror: ((e: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start() {
    if (mode === "throws") throw new Error("not-allowed: needs a user gesture");
    if (mode === "ends") setTimeout(() => this.onend?.(), 10);
    if (mode === "hears") setTimeout(() => { this.onresult?.({ results: [[{ transcript: "hola" }, { transcript: "ola" }]] }); this.onend?.(); }, 10);
  }
  abort() { setTimeout(() => { this.onerror?.({ error: "aborted" }); this.onend?.(); }, 1); }
}

beforeEach(() => { vi.useFakeTimers(); (globalThis as unknown as { window: unknown }).window = { webkitSpeechRecognition: FakeRecognizer }; });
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
    vi.advanceTimersByTime(4999);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(100);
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
