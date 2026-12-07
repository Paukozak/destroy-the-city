import { describe, expect, it } from 'vitest';
import { DAY_IDS } from '../../shared/days';
import { parseDayInput } from './day-input';

describe('parseDayInput', () => {
  it('accepts every catalog day id', () => {
    for (const id of DAY_IDS) {
      expect(parseDayInput(id)).toEqual({ ok: true, dayId: id });
    }
  });

  it('trims spaces and pads short numbers', () => {
    expect(parseDayInput(' 003 ')).toEqual({ ok: true, dayId: '003' });
    expect(parseDayInput('3')).toEqual({ ok: true, dayId: '003' });
    expect(parseDayInput('03')).toEqual({ ok: true, dayId: '003' });
  });

  it('accepts the list a select field gives', () => {
    expect(parseDayInput(['002'])).toEqual({ ok: true, dayId: '002' });
  });

  it('refuses a day that is not in the catalog, and lists the valid ones', () => {
    for (const bad of ['999', '0', 'abc', '003x', '../003']) {
      const out = parseDayInput(bad);
      expect(out.ok, bad).toBe(false);
      if (!out.ok) expect(out.message).toContain(DAY_IDS.join(', '));
    }
  });

  it('refuses the legacy id: only the real catalog ids create posts', () => {
    expect(parseDayInput('demo-day-1').ok).toBe(false);
  });

  it('refuses empty and non-text input', () => {
    for (const bad of [undefined, null, '', '   ', 3, {}, []]) {
      expect(parseDayInput(bad).ok, String(bad)).toBe(false);
    }
  });

  it('uses the ids it is given (so it follows the catalog)', () => {
    expect(parseDayInput('010', ['001', '010'])).toEqual({
      ok: true,
      dayId: '010',
    });
  });
});
