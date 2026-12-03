import { describe, expect, it } from 'vitest';
import { selectAnswer } from './answer-selection';
import { answers } from './answers';

describe('answer selection', () => {
  it('keeps the same answer for the same date, question, and number', () => {
    expect(selectAnswer('要放下嗎', 416, '2026-12-03')).toEqual(selectAnswer('要放下嗎', 416, '2026-12-03'));
  });

  it('matches relevant categories for a question', () => {
    const result = selectAnswer('工作怎麼辦', 1, '2026-12-03');
    expect(result.matched).toBe(true);
    expect(result.answer.tags.some(tag => ['工作', '成長'].includes(tag))).toBe(true);
  });

  it('chooses from all supplied excerpts when no keyword matches', () => {
    const result = selectAnswer('xyz', 416, '2026-12-03');
    expect(result.matched).toBe(false);
    expect(answers).toContain(result.answer);
  });
});
