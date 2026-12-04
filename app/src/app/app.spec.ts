import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';

const castMock = vi.fn();

describe('guided answer journey', () => {
  beforeEach(() => {
    castMock.mockReset();
    castMock.mockResolvedValue(['flat', 'rounded']);
    vi.spyOn(App.prototype, 'ngAfterViewInit').mockImplementation(() => {});
    TestBed.configureTestingModule({ imports: [App] });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  function setup() {
    const fixture = TestBed.createComponent(App);
    Object.defineProperty(fixture.componentInstance, 'scene', {
      value: { cast: castMock, reset() {}, dispose() {} },
    });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const element = <T extends HTMLElement>(selector: string) => {
      const found = root.querySelector<T>(selector);
      if (!found) throw new Error(`Missing ${selector}`);
      return found;
    };
    const click = (selector: string) => {
      element<HTMLButtonElement>(selector).click();
      fixture.detectChanges();
    };
    const submit = (selector: string) => {
      element<HTMLFormElement>(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    const input = (selector: string, value: string) => {
      const field = element<HTMLInputElement>(selector);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    const reachCast = () => {
      click('.album-art');
      click('.prompts button');
      submit('form.step-card');
      input('#number', '416');
      submit('form.number-card');
    };
    return { fixture, root, element, click, submit, input, reachCast };
  }

  it('guides entry, validates both steps, and synchronizes the number controls', () => {
    const { element, click, submit, input } = setup();
    expect(element('.listening-room').hidden).toBe(true);
    click('.album-art');
    input('#question', '   ');
    submit('form.step-card');
    expect(element('.form-error').textContent).toContain('先留下一個問題');
    click('.prompts button');
    submit('form.step-card');
    expect(element('form.number-card').hidden).toBe(false);
    input('#number', '417');
    submit('form.number-card');
    expect(element('.casting-panel').hidden).toBe(true);
    input('#number-slider', '1');
    expect(element<HTMLInputElement>('#number').value).toBe('1');
    submit('form.number-card');
    expect(element('.casting-panel').hidden).toBe(false);
  });

  it('requires three physical results and a deliberate reveal, then starts fresh', async () => {
    const { fixture, root, element, click, reachCast } = setup();
    reachCast();
    for (let i = 1; i <= 3; i++) {
      click('.cast-button');
      await fixture.whenStable();
      fixture.detectChanges();
      expect(root.querySelectorAll('.progress .done')).toHaveLength(i);
      expect(root.querySelector('#result')).toBeNull();
    }
    expect(castMock).toHaveBeenCalledTimes(3);
    click('#reveal');
    expect(element('#result').textContent).toContain('416');
    expect(element('.casting-panel').hidden).toBe(true);
    click('#result .primary');
    expect(element<HTMLTextAreaElement>('#question').value).toBe('');
    expect(root.querySelector('#result')).toBeNull();
  });

  it('disables navigation during a throw and clears the streak when the number changes', async () => {
    const { fixture, root, element, click, reachCast, input, submit } = setup();
    reachCast();
    let finish!: (sides: string[]) => void;
    castMock.mockReturnValueOnce(new Promise<string[]>(resolve => { finish = resolve; }));
    click('.cast-button');
    expect(element<HTMLButtonElement>('.step-nav button').disabled).toBe(true);
    expect(element<HTMLButtonElement>('.casting-panel .text-button').disabled).toBe(true);
    finish(['flat', 'rounded']);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelectorAll('.progress .done')).toHaveLength(1);
    click('.casting-panel .text-button');
    input('#number-slider', '7');
    submit('form.number-card');
    expect(root.querySelectorAll('.progress .done')).toHaveLength(0);
    expect(root.querySelector('#reveal')).toBeNull();
  });
});
