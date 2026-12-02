import { describe, expect, it } from "vitest";
import { LESSONS, PACK_LESSONS } from "../src/content/index.ts";
import { sayItRounds, sayItSentences } from "../src/domain/sayit.ts";
import { collectClips, spanish } from "../src/audio/catalog.ts";
import { clipId } from "../src/audio/text.ts";
import { similarity, spellNumbers } from "../src/lib/speech.ts";

describe("Say it! words and sentences", () => {
  const all = [...LESSONS, ...PACK_LESSONS];

  it("gives every lesson a sentence to say, and nearly all of them two", () => {
    expect(all.filter(l => sayItSentences(l).length < 1).map(l => l.id)).toEqual([]);
    expect(all.filter(l => sayItSentences(l).length < 2).length).toBeLessThanOrEqual(3);
  });

  it("plays four words, then two sentences", () => {
    const l = LESSONS[0];
    const rounds = sayItRounds(l.words, sayItSentences(l));
    expect(rounds.map(r => r.kind)).toEqual(["word", "word", "word", "word", "sentence", "sentence"]);
    expect(sayItRounds(l.words).every(r => r.kind === "word")).toBe(true);
  });

  it("has a voice clip for every sentence", () => {
    const ids = new Set(collectClips().map(c => c.id));
    const missing = all.flatMap(l => sayItSentences(l)).flatMap(s => spanish(s.es)).filter(seg => !ids.has(clipId(seg.role, seg.text)));
    expect(missing).toEqual([]);
  });

  it("matches numbers the recogniser writes as digits", () => {
    expect(spellNumbers("Abrid el libro en la página 10")).toBe("Abrid el libro en la página diez");
    expect(spellNumbers("Tengo cita a las 10:00")).toBe("Tengo cita a las diez");
    expect(spellNumbers("Tengo 25 años")).toBe("Tengo veinticinco años");
    expect(spellNumbers("Son 42")).toBe("Son cuarenta y dos");
    expect(similarity("Tengo cita a las 10:00", "Tengo cita a las diez.")).toBe(1);
  });
});
