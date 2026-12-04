import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, ViewChild, computed, signal } from '@angular/core';
import { selectAnswer, type Reading } from './answer-selection';
import { CastingScene } from './casting-scene';

function randomInt(max: number): number {
  const values = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  do { crypto.getRandomValues(values); } while (values[0] >= limit);
  return values[0] % max;
}

function localDate(): string {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) private canvas!: ElementRef<HTMLCanvasElement>;
  private scene?: CastingScene;
  private locked?: { question: string; number: number; date: string };
  private destroyed = false;

  protected readonly question = signal('');
  protected readonly number = signal('');
  protected readonly numberAngle = computed(() => `${(Number(this.number()) || 1) / 416 * 360}deg`);
  protected readonly streak = signal(0);
  protected readonly rolling = signal(false);
  protected readonly status = signal('靜心想好問題，準備擲出第一筊。');
  protected readonly faces = signal<[string, string]>(['', '']);
  protected readonly reading = signal<Reading | null>(null);
  protected readonly sceneError = signal('');
  protected readonly step = signal<'welcome' | 'question' | 'number' | 'cast' | 'result'>('welcome');
  protected readonly formError = signal('');
  protected readonly prompts = ['我應該勇敢往前走嗎？', '是時候放下了嗎？', '工作遇到瓶頸，怎麼辦？'];

  protected begin(): void {
    this.step.set('question');
    this.focus('question');
  }

  protected usePrompt(prompt: string): void {
    this.question.set(prompt);
    this.formError.set('');
    this.resetProgress();
    this.focus('question');
  }

  protected chooseNumber(event?: Event): void {
    event?.preventDefault();
    if (this.rolling()) return;
    if (!this.question().trim()) {
      this.formError.set('先留下一個問題，讓這首歌有個方向。');
      this.focus('question');
      return;
    }
    this.formError.set('');
    if (!this.number()) this.number.set(String(randomInt(416) + 1));
    this.step.set('number');
    this.focus('number');
  }

  protected prepareCast(event: Event): void {
    event.preventDefault();
    const number = Number(this.number());
    if (!Number.isInteger(number) || number < 1 || number > 416) {
      this.formError.set('請選擇 1 到 416 之間的整數。');
      this.focus('number');
      return;
    }
    this.formError.set('');
    this.step.set('cast');
    this.focus('cast-title');
  }

  protected backToQuestion(): void {
    if (!this.rolling()) this.begin();
  }

  protected backToNumber(): void {
    if (!this.rolling()) this.chooseNumber();
  }

  protected reveal(): void {
    if (!this.reading()) return;
    this.step.set('result');
    this.focus('result-title');
  }

  private focus(id: string): void {
    requestAnimationFrame(() => {
      if (!this.destroyed) document.getElementById(id)?.focus();
    });
  }

  ngAfterViewInit(): void {
    try {
      this.scene = new CastingScene(this.canvas.nativeElement);
    } catch (error) {
      console.error('Unable to initialize the 3D scene:', error);
      this.sceneError.set('無法啟用 3D 畫面，請確認瀏覽器支援 WebGL，然後重新整理頁面。');
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.scene?.dispose();
  }

  protected updateQuestion(event: Event): void {
    this.question.set((event.target as HTMLTextAreaElement).value);
    this.formError.set('');
    this.resetProgress();
  }

  protected updateNumber(event: Event): void {
    this.number.set((event.target as HTMLInputElement).value);
    this.formError.set('');
    this.resetProgress();
  }

  protected randomNumber(): void {
    this.number.set(String(randomInt(416) + 1));
    this.formError.set('');
    this.resetProgress();
  }

  private resetProgress(): void {
    this.streak.set(0);
    this.locked = undefined;
    this.reading.set(null);
    this.faces.set(['', '']);
    this.status.set('靜心想好問題，準備擲出第一筊。');
    this.scene?.reset();
  }

  protected again(): void {
    this.question.set('');
    this.number.set('');
    this.resetProgress();
    this.begin();
  }

  protected async cast(event: Event): Promise<void> {
    event.preventDefault();
    if (this.step() !== 'cast' || this.rolling() || this.reading()) return;
    const question = this.question().trim();
    const number = Number(this.number());
    if (!question) {
      this.status.set('請先寫下你的問題。');
      document.getElementById('question')?.focus();
      return;
    }
    if (!Number.isInteger(number) || number < 1 || number > 416) {
      this.status.set('請選擇 1 到 416 之間的整數。');
      document.getElementById('number')?.focus();
      return;
    }
    this.locked ??= { question, number, date: localDate() };
    this.rolling.set(true);
    this.faces.set(['', '']);
    this.status.set('筊杯落下中⋯');
    let sides: Awaited<ReturnType<CastingScene['cast']>>;
    try {
      if (!this.scene) throw new Error('3D casting scene is unavailable');
      sides = await this.scene.cast();
    } catch (error) {
      if (this.destroyed) return;
      console.error('Unable to animate the 3D cast:', error);
      this.sceneError.set('筊杯未能正常落定，請再試一次；如果問題持續，請重新整理頁面。');
      this.status.set('這次未能判讀，請重新擲筊。');
      this.streak.set(0);
      this.rolling.set(false);
      return;
    }
    if (this.destroyed) return;
    this.sceneError.set('');
    this.rolling.set(false);
    const label = (side: typeof sides[number]) => side === 'flat' ? '平面' : side === 'rounded' ? '凸面' : '立筊';
    this.faces.set([label(sides[0]), label(sides[1])]);
    if (sides.includes('standing')) {
      this.streak.set(0);
      this.status.set('立筊：無法判讀，連續次數歸零，請重新擲筊。');
      return;
    }
    if (sides[0] !== sides[1]) {
      this.streak.update(value => value + 1);
      this.status.set(`聖筊（一平一凸）！連續 ${this.streak()} 次。`);
    } else {
      this.streak.set(0);
      this.status.set(sides[0] === 'flat' ? '笑筊（兩平）：連續次數歸零，可再試一次。' : '陰筊（兩凸）：連續次數歸零，可再試一次。');
    }
    if (this.streak() === 3) {
      this.reading.set(selectAnswer(this.locked.question, this.locked.number, this.locked.date));
      this.status.set('三次聖筊。你的歌，已經準備好了。');
      this.focus('reveal');
    }
  }
}
