/**
 * Minimal but faithful fake Web Audio graph for tests.
 *
 * Supports the subset MusicPlayer/SoundEffects use: gain nodes with automation
 * curves, oscillators with frequency automation and start/stop, connections
 * (including modulation into AudioParams), a controllable currentTime/state,
 * and resume()/close(). Gain values can be evaluated at any audio time so tests
 * can assert that a scheduled note really reaches the destination with a
 * non-zero gain.
 */

export interface FakeParamEvent {
  type: 'setValue' | 'linear' | 'exponential' | 'target';
  value: number;
  time: number;
  timeConstant?: number;
}

export class FakeAudioParam {
  events: FakeParamEvent[] = [];
  /** Nodes modulating this parameter (e.g. an LFO into a frequency). */
  readonly modulators = new Set<FakeAudioNode>();
  private readonly ctx: FakeAudioContext;

  constructor(ctx: FakeAudioContext, private defaultValue = 1) {
    this.ctx = ctx;
  }

  get value(): number {
    return this.valueAt(this.ctx.currentTime);
  }

  set value(value: number) {
    this.defaultValue = value;
    this.events.push({ type: 'setValue', value, time: this.ctx.currentTime });
  }

  setValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'setValue', value, time });
    return this;
  }

  linearRampToValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'linear', value, time });
    return this;
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'exponential', value, time });
    return this;
  }

  setTargetAtTime(value: number, time: number, timeConstant: number): this {
    this.events.push({ type: 'target', value, time, timeConstant });
    return this;
  }

  cancelScheduledValues(cancelTime: number): this {
    // Keep the value where it is; drop events scheduled after the cutoff.
    this.events = this.events.filter((e) => e.time <= cancelTime);
    return this;
  }

  valueAt(time: number): number {
    const sorted = [...this.events].sort((a, b) => a.time - b.time);
    let value = this.defaultValue;
    let prevT = 0;
    let prevV = this.defaultValue;

    for (const e of sorted) {
      if (e.time > time) {
        // An upcoming event: interpolate from the previous event's value/time
        // toward it at `time` (Web Audio ramps begin at the previous event).
        if (e.time > prevT) {
          const k = Math.min(1, Math.max(0, (time - prevT) / (e.time - prevT)));
          switch (e.type) {
            case 'linear':
              value = prevV + (e.value - prevV) * k;
              break;
            case 'exponential':
              value =
                prevV > 0 && e.value > 0
                  ? prevV * Math.pow(e.value / prevV, k)
                  : e.value;
              break;
            case 'target':
              value =
                e.value +
                (prevV - e.value) * Math.exp(-(time - prevT) / (e.timeConstant ?? 0.1));
              break;
            default:
              value = e.value;
          }
        }
        break;
      }
      switch (e.type) {
        case 'setValue':
          value = e.value;
          prevT = e.time;
          prevV = e.value;
          break;
        case 'linear': {
          if (e.time > prevT) {
            const k = Math.min(1, Math.max(0, (time - prevT) / (e.time - prevT)));
            value = prevV + (e.value - prevV) * k;
          } else value = e.value;
          prevT = e.time;
          prevV = e.value;
          break;
        }
        case 'exponential': {
          if (e.time > prevT && prevV > 0 && e.value > 0) {
            const k = Math.min(1, Math.max(0, (time - prevT) / (e.time - prevT)));
            value = prevV * Math.pow(e.value / prevV, k);
          } else value = e.value;
          prevT = e.time;
          prevV = e.value;
          break;
        }
        case 'target': {
          if (e.time > prevT) {
            const dt = time - prevT;
            value = e.value + (prevV - e.value) * Math.exp(-dt / (e.timeConstant ?? 0.1));
          } else value = e.value;
          prevT = e.time;
          prevV = e.value;
          break;
        }
      }
    }
    return value;
  }
}

export class FakeAudioNode {
  readonly connections: FakeAudioNode[] = [];

  constructor(public readonly ctx: FakeAudioContext, public readonly nodeType: string) {}

  connect(dest: FakeAudioNode | FakeAudioParam | number): FakeAudioNode | FakeAudioParam {
    if (typeof dest === 'number') return this; // channel-count interpretation: ignore
    if (dest instanceof FakeAudioParam) {
      // Modulation input (e.g. an LFO into an oscillator frequency). Not part
      // of the audible graph to the destination.
      dest.modulators.add(this);
      return dest;
    }
    if (!this.connections.includes(dest)) this.connections.push(dest);
    return dest;
  }

  disconnect(): void {
    this.connections.length = 0;
  }
}

export class FakeGainNode extends FakeAudioNode {
  readonly gain: FakeAudioParam;
  constructor(ctx: FakeAudioContext, value = 1) {
    super(ctx, 'gain');
    this.gain = new FakeAudioParam(ctx, value);
  }
}

export class FakeOscillatorNode extends FakeAudioNode {
  readonly frequency: FakeAudioParam;
  type: OscillatorType = 'sine';
  startedAt: number | null = null;
  stoppedAt: number | null = null;

  constructor(ctx: FakeAudioContext, frequencyValue = 440) {
    super(ctx, 'oscillator');
    this.frequency = new FakeAudioParam(ctx, frequencyValue);
  }

  start(when?: number): void {
    this.startedAt = when ?? this.ctx.currentTime;
  }

  stop(when?: number): void {
    this.stoppedAt = when ?? this.ctx.currentTime;
  }
}

export class FakeBiquadFilterNode extends FakeAudioNode {
  readonly frequency: FakeAudioParam;
  readonly Q: FakeAudioParam;
  type = 'lowpass';

  constructor(ctx: FakeAudioContext) {
    super(ctx, 'biquad');
    this.frequency = new FakeAudioParam(ctx, 350);
    this.Q = new FakeAudioParam(ctx, 1);
  }
}

export class FakeBufferSourceNode extends FakeAudioNode {
  buffer: { length: number; sampleRate: number; duration: number } | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;

  constructor(ctx: FakeAudioContext) {
    super(ctx, 'buffer-source');
  }

  start(when?: number): void {
    this.startedAt = when ?? this.ctx.currentTime;
  }

  stop(when?: number): void {
    this.stoppedAt = when ?? this.ctx.currentTime;
  }
}

export interface FakeAudioContextOptions {
  /** Initial state (default: 'running'). */
  startRunning?: boolean;
  /** Whether resume() resolves (default: true). Set false to simulate autoplay blocking. */
  allowResume?: boolean;
}

let nextOptions: FakeAudioContextOptions = {};

export function setNextFakeContextOptions(options: FakeAudioContextOptions): void {
  nextOptions = options;
}

export function resetFakeContextOptions(): void {
  nextOptions = {};
}

export class FakeAudioContext {
  state: AudioContextState = 'suspended';
  currentTime = 0;
  sampleRate = 48000;
  baseLatency = 0;
  outputLatency = 0;

  readonly destination: FakeAudioNode;
  /** All oscillators created by this context, for assertions. */
  readonly oscillators: FakeOscillatorNode[] = [];
  readonly gains: FakeGainNode[] = [];

  closeCalls = 0;
  resumeCalls = 0;
  suspendCalls = 0;

  /** Flip to false to simulate autoplay policy / missing user gesture. */
  allowResume = true;

  private readonly listeners = new Map<string, Set<() => void>>();

  constructor() {
    const opts = nextOptions;
    nextOptions = {};
    if (opts.startRunning !== false) this.state = 'running';
    this.allowResume = opts.allowResume ?? true;
    this.destination = new FakeAudioNode(this, 'destination');
  }

  addEventListener(type: string, listener: () => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  private emit(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }

  createGain(): FakeGainNode {
    const node = new FakeGainNode(this);
    this.gains.push(node);
    return node;
  }

  createOscillator(): FakeOscillatorNode {
    const node = new FakeOscillatorNode(this);
    this.oscillators.push(node);
    return node;
  }

  createBiquadFilter(): FakeBiquadFilterNode {
    return new FakeBiquadFilterNode(this);
  }

  createBufferSource(): FakeBufferSourceNode {
    return new FakeBufferSourceNode(this);
  }

  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
    return {
      length,
      sampleRate,
      duration: length / sampleRate,
      numberOfChannels: channels,
      getChannelData: () => new Float32Array(length)
    } as unknown as AudioBuffer;
  }

  resume(): Promise<void> {
    this.resumeCalls++;
    if (!this.allowResume) {
      return Promise.reject(new Error('NotAllowedError: resume() blocked (autoplay policy)'));
    }
    if (this.state !== 'running') {
      this.state = 'running';
      this.emit('statechange');
    }
    return Promise.resolve();
  }

  suspend(): Promise<void> {
    this.suspendCalls++;
    if (this.state !== 'suspended') {
      this.state = 'suspended';
      this.emit('statechange');
    }
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.closeCalls++;
    this.state = 'closed';
    return Promise.resolve();
  }

  /** Simulate the tab being backgrounded / the audio session suspending. */
  suspendForTest(): void {
    void this.suspend();
  }

  advance(seconds: number): void {
    this.currentTime += seconds;
  }
}

/** Max effective gain from `start` to the destination, evaluated at `time`. */
export function maxGainToDestination(
  start: FakeAudioNode,
  destination: FakeAudioNode,
  time: number
): number {
  let best = 0;
  const seen = new Set<FakeAudioNode>();
  const queue: Array<{ node: FakeAudioNode; gain: number }> = [{ node: start, gain: 1 }];
  seen.add(start);

  while (queue.length > 0) {
    const { node, gain } = queue.shift()!;
    if (gain <= best) continue;
    for (const next of node.connections) {
      const nextGain = gain * (next instanceof FakeGainNode ? next.gain.valueAt(time) : 1);
      if (next === destination) {
        best = Math.max(best, nextGain);
      } else if (!seen.has(next)) {
        seen.add(next);
        queue.push({ node: next, gain: nextGain });
      }
    }
  }
  return best;
}