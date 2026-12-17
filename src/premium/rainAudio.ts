/**
 * Procedural Rain Sound Engine built with the Web Audio API.
 * Uses a looping pink-noise buffer shaped with warm lowpass + gentle droplet bandpass filters.
 */
export class RainAudioEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private masterGain: GainNode | null = null;
  private playing = false;

  public isPlaying(): boolean {
    return this.playing;
  }

  public async start(volume = 0.42): Promise<void> {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) throw Error('Audio is unavailable on this device.');

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (!this.ctx || this.playing) return;

    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = this.ctx.createBuffer(2, length, sampleRate);

    // Generate stereo pink-ish noise (Paul Kellet's refined filter)
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
        b6 = white * 0.115926;
        // Subtle random raindrop texture modulation
        const drop = Math.random() > 0.9985 ? (Math.random() * 0.25) : 0;
        data[i] = Math.max(-1, Math.min(1, pink + drop));
      }
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1150;
    lowpass.Q.value = 0.5;

    const highpass = this.ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 160;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.01, Math.min(1, volume)), now + 0.55);

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(this.ctx.destination);

    source.start();
    this.source = source;
    this.masterGain = gain;
    this.playing = true;
  }

  public stop(): void {
    if (!this.playing || !this.ctx || !this.masterGain || !this.source) {
      this.playing = false;
      return;
    }

    const ctx = this.ctx;
    const gain = this.masterGain;
    const src = this.source;
    const now = ctx.currentTime;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

    setTimeout(() => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }, 380);

    this.source = null;
    this.masterGain = null;
    this.playing = false;
  }

  public async toggle(volume = 0.42): Promise<boolean> {
    if (this.playing) {
      this.stop();
      return false;
    }
    await this.start(volume);
    return this.playing;
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
