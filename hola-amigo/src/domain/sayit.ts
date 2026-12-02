// What "Say it!" asks a child to say: some of the lesson's words, then a
// couple of whole sentences (the phrase of the day and a model answer from the
// lesson's conversation), so speaking practice grows from words to sentences.
import { conversationFor, type Lesson } from "../content/index.ts";
import { shuffle } from "../lib/utils.ts";

export interface SayItem { kind: "word" | "sentence"; es: string; en: string; say?: string; emoji?: string }

const wordCount = (s: string) => s.trim().split(/\s+/).length;

export function sayItSentences(lesson: Lesson): SayItem[] {
  const seen = new Set(lesson.words.map(w => w.es.toLowerCase()));
  const out: SayItem[] = [];
  const add = (es: string, en: string) => {
    if (wordCount(es) < 2 || seen.has(es.toLowerCase())) return;
    seen.add(es.toLowerCase());
    out.push({ kind: "sentence", es, en });
  };
  add(lesson.phrase.es, lesson.phrase.en);
  const turns = shuffle(conversationFor(lesson.id)?.turns ?? []);
  for (const t of turns) add(t.answer, t.answerEn);
  return out;
}

// Six rounds: four words, then two sentences (or all words if a lesson has none).
export function sayItRounds(words: Lesson["words"], sentences: SayItem[] = [], rounds = 6): SayItem[] {
  const s = sentences.slice(0, 2);
  const w = shuffle(words.slice(0, 8)).slice(0, rounds - s.length)
    .map(x => ({ kind: "word" as const, es: x.es, en: x.en, say: x.say, emoji: x.emoji }));
  return [...w, ...s];
}
