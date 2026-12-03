import { answers, categories, type Answer } from './answers';

export type Reading = { answer: Answer; matched: boolean; question: string; number: number; date: string };

export function selectAnswer(question: string, number: number, date: string): Reading {
  const tags = new Set(categories.filter(c => c.terms.test(question)).flatMap(c => c.tags));
  const candidates = tags.size ? answers.filter(a => a.tags.some(tag => tags.has(tag))) : answers;
  let hash = 2166136261;
  for (const char of `${date}|${question}|${number}`) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619) >>> 0;
  return { answer: candidates[hash % candidates.length], matched: tags.size > 0, question, number, date };
}
