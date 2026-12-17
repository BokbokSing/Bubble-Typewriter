const VOICE_SECONDS = .27;

/** A rounded water resonator followed by a smaller, softer bubble. No asset fetch. */
export function bubbleVoice(sampleRate: number, index: number, size: number) {
  const samples = new Float32Array(Math.ceil(sampleRate * VOICE_SECONDS));
  let seed = (Math.imul(index + 1, 2654435761) ^ 0x57b0b1e) >>> 0;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const pitch = 300 * Math.sqrt(84 / Math.max(40, Math.min(180, size))) * (.9 + random() * .22);
  const smallDelay = .065 + random() * .025, smallPitch = pitch * (1.65 + random() * .25);
  let phase = 0, smallPhase = 0, water = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate, smallAge = t - smallDelay;
    // A damped upward bend gives a liquid "gloop", without a pitched melody.
    phase += Math.PI * 2 * pitch * (.8 + .6 * (1 - Math.exp(-t / .035)) + .045 * Math.sin(t * 110) * Math.exp(-t * 18)) / sampleRate;
    const envelope = (1 - Math.exp(-t / .004)) * Math.exp(-t / .046);
    water += .25 * (random() * 2 - 1 - water);
    let value = envelope * (.15 * Math.sin(phase) + .014 * Math.sin(phase * 2) + .02 * water * Math.exp(-t / .018));
    if (smallAge > 0) {
      smallPhase += Math.PI * 2 * smallPitch * (.85 + .45 * (1 - Math.exp(-smallAge / .025))) / sampleRate;
      value += .055 * (1 - Math.exp(-smallAge / .003)) * Math.exp(-smallAge / .03) * Math.sin(smallPhase);
    }
    const tail = Math.min(1, Math.max(0, (samples.length - 1 - i) / (sampleRate * .035)));
    samples[i] = value * tail * tail;
  }
  return samples;
}

interface Voice { source: AudioBufferSourceNode; gain: GainNode; finish: () => void }

/** Emit from the animation clock, so stalled frames never queue a burst of old notes. */
export class BubbleBlowSound {
  private context?: AudioContext;
  private voices = new Set<Voice>();
  private enabled = true;
  private active = false;

  private unlock() {
    try {
      const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Audio) return;
      const context = this.context && this.context.state !== 'closed' ? this.context : (this.context = new Audio({ latencyHint: 'interactive' }));
      // Called synchronously by Play / Unmute. A rejected unlock cannot start later audio.
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch { /* Audio availability must not block the performance. */ }
  }

  begin() {
    this.stop(); this.active = true;
    if (this.enabled) this.unlock();
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.silence();
    else if (this.active) this.unlock();
  }

  emit(index: number, size: number) {
    const context = this.context;
    if (!this.active || !this.enabled || context?.state !== 'running') return false;
    let voice: Voice | undefined;
    try {
      if (this.voices.size >= 4) this.cancel(this.voices.values().next().value!);
      const samples = bubbleVoice(context.sampleRate, index, size);
      const buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.getChannelData(0).set(samples);
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer; source.connect(gain); gain.connect(context.destination);
      const finish = () => { this.voices.delete(voice!); source.disconnect(); gain.disconnect(); };
      voice = { source, gain, finish }; this.voices.add(voice); source.onended = finish;
      source.start();
      return true;
    } catch { voice?.finish(); return false; }
  }

  private cancel(voice: Voice) {
    if (!this.voices.delete(voice)) return;
    try {
      if (this.context?.state === 'running') {
        const now = this.context.currentTime;
        voice.gain.gain.setValueAtTime(1, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + .012);
        voice.source.stop(now + .012);
      } else { voice.source.stop(); voice.finish(); }
    } catch { voice.finish(); }
  }

  private silence() { for (const voice of Array.from(this.voices)) this.cancel(voice); }
  stop() { this.active = false; this.silence(); }
  dispose() { this.stop(); void this.context?.close().catch(() => {}); this.context = undefined; }
}
