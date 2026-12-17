import { afterEach, describe, expect, it, vi } from 'vitest';
import { BubbleBlowSound, bubbleVoice } from '../src/typewriter/blowSound';

class FakeContext {
  static instances: FakeContext[] = [];
  static blocked = false;
  state = FakeContext.blocked ? 'suspended' : 'running';
  sampleRate = 48000;
  currentTime = 5;
  destination = {};
  sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  constructor() { FakeContext.instances.push(this); }
  resume = vi.fn(async () => { if (FakeContext.blocked) throw new Error('blocked'); this.state = 'running'; });
  close = vi.fn(async () => { this.state = 'closed'; });
  createBuffer(_channels: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
  createGain() { return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }; }
  createBufferSource() {
    const source = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), onended: null, buffer: null };
    this.sources.push(source); return source;
  }
}
afterEach(() => { vi.unstubAllGlobals(); FakeContext.instances = []; FakeContext.blocked = false; });

describe('blowing bubble audio', () => {
  it('produces quiet finite water pulses with silent edges and different sizes/voices', () => {
    for (const rate of [22050, 44100, 48000]) for (const size of [40, 84, 180]) {
      const samples = bubbleVoice(rate, 0, size);
      expect(samples.every(Number.isFinite)).toBe(true);
      const peak = samples.reduce((n, x) => Math.max(n, Math.abs(x)), 0);
      const rms = Math.sqrt(samples.reduce((n, x) => n + x * x, 0) / samples.length);
      expect(peak).toBeGreaterThan(.06); expect(peak).toBeLessThan(.2);
      expect(rms).toBeGreaterThan(.015); expect(rms).toBeLessThan(.05);
      expect(samples[0]).toBe(0); expect(Math.abs(samples[samples.length - 1])).toBe(0);
      expect(Math.max(...samples.slice(-Math.floor(rate * .01)).map(Math.abs))).toBeLessThan(.001);
    }
    expect(bubbleVoice(44100, 0, 84)).not.toEqual(bubbleVoice(44100, 1, 84));
    expect(bubbleVoice(44100, 0, 40)).not.toEqual(bubbleVoice(44100, 0, 180));
  });

  it('unlocks only for playback, mutes active voices, resumes only future emissions and cancels stop/replay', () => {
    vi.stubGlobal('window', { AudioContext: FakeContext });
    const sound = new BubbleBlowSound();
    expect(FakeContext.instances).toHaveLength(0); expect(sound.emit(0, 84)).toBe(false);
    sound.setEnabled(false); sound.begin(); expect(FakeContext.instances).toHaveLength(0);
    sound.setEnabled(true); const context = FakeContext.instances[0];
    expect(sound.emit(0, 84)).toBe(true); expect(context.sources).toHaveLength(1);
    sound.setEnabled(false); expect(context.sources[0].stop).toHaveBeenCalledOnce();
    expect(sound.emit(1, 84)).toBe(false); expect(context.sources).toHaveLength(1);
    sound.setEnabled(true); expect(context.sources).toHaveLength(1);
    sound.emit(2, 84); sound.begin(); expect(context.sources[1].stop).toHaveBeenCalledOnce();
    sound.emit(3, 84); sound.stop(); expect(context.sources[2].stop).toHaveBeenCalledOnce();
    expect(sound.emit(4, 84)).toBe(false);
    sound.dispose(); expect(context.close).toHaveBeenCalledOnce();
  });

  it('bounds simultaneous voices even if a caller emits too quickly', () => {
    vi.stubGlobal('window', { AudioContext: FakeContext });
    const sound = new BubbleBlowSound(); sound.begin();
    for (let i = 0; i < 20; i++) sound.emit(i, 84);
    const sources = FakeContext.instances[0].sources;
    expect(sources.filter(source => !source.stop.mock.calls.length)).toHaveLength(4);
    sound.stop(); expect(sources.every(source => source.stop.mock.calls.length === 1)).toBe(true);
    sound.dispose();
  });

  it('does not queue late audio after a blocked unlock, stop or unsupported host', async () => {
    vi.stubGlobal('window', {}); const missing = new BubbleBlowSound();
    expect(() => { missing.begin(); missing.emit(0, 84); missing.dispose(); }).not.toThrow();
    vi.stubGlobal('window', { AudioContext: FakeContext }); FakeContext.blocked = true;
    const blocked = new BubbleBlowSound(); blocked.begin(); await Promise.resolve();
    expect(blocked.emit(0, 84)).toBe(false); blocked.stop();
    FakeContext.instances[0].state = 'running';
    expect(blocked.emit(1, 84)).toBe(false); expect(FakeContext.instances[0].sources).toHaveLength(0);
    blocked.dispose();
  });
});
