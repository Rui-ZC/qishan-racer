/** Procedural engine / tyre / wind / nitro audio – no external samples. */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private engineGain!: GainNode;
  private engineFilter!: BiquadFilterNode;
  private oscA!: OscillatorNode;
  private oscB!: OscillatorNode;
  private oscC!: OscillatorNode;
  private windGain!: GainNode;
  private skidGain!: GainNode;
  private nitroGain!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private started = false;
  muted = false;
  volume = 0.75;

  async init() {
    if (this.started) {
      await this.ctx?.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.started = true;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(ctx.destination);

    // shared noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // engine: three oscillators + noise texture
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineFilter.Q.value = 3.2;
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.oscA = ctx.createOscillator();
    this.oscA.type = 'sawtooth';
    this.oscA.frequency.value = 60;
    this.oscB = ctx.createOscillator();
    this.oscB.type = 'square';
    this.oscB.frequency.value = 90;
    this.oscC = ctx.createOscillator();
    this.oscC.type = 'triangle';
    this.oscC.frequency.value = 30;
    const gA = ctx.createGain(); gA.gain.value = 0.34;
    const gB = ctx.createGain(); gB.gain.value = 0.12;
    const gC = ctx.createGain(); gC.gain.value = 0.5;
    this.oscA.connect(gA).connect(this.engineFilter);
    this.oscB.connect(gB).connect(this.engineFilter);
    this.oscC.connect(gC).connect(this.engineFilter);
    const engNoise = ctx.createBufferSource();
    engNoise.buffer = buf;
    engNoise.loop = true;
    const engNoiseGain = ctx.createGain();
    engNoiseGain.gain.value = 0.08;
    engNoise.connect(engNoiseGain).connect(this.engineFilter);
    this.oscA.start(); this.oscB.start(); this.oscC.start(); engNoise.start();

    // wind
    const wind = ctx.createBufferSource();
    wind.buffer = buf; wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass'; windFilter.frequency.value = 700;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    wind.connect(windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    // skid
    const skid = ctx.createBufferSource();
    skid.buffer = buf; skid.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass'; skidFilter.frequency.value = 1750; skidFilter.Q.value = 2.4;
    this.skidGain = ctx.createGain(); this.skidGain.gain.value = 0;
    skid.connect(skidFilter).connect(this.skidGain).connect(this.master);
    skid.start();

    // nitro
    const nitro = ctx.createBufferSource();
    nitro.buffer = buf; nitro.loop = true;
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass'; nitroFilter.frequency.value = 380; nitroFilter.Q.value = 0.8;
    this.nitroGain = ctx.createGain(); this.nitroGain.gain.value = 0;
    nitro.connect(nitroFilter).connect(this.nitroGain).connect(this.master);
    nitro.start();
  }

  private get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  update(p: {
    rpm: number;
    throttle: number;
    speed: number;
    slip: number;
    drifting: boolean;
    nitroActive: boolean;
    offRoad: boolean;
    running: boolean;
  }) {
    if (!this.ctx) return;
    const t = this.now;
    const rpm = Math.max(700, p.rpm);
    const f = 34 + rpm * 0.019;
    this.oscA.frequency.setTargetAtTime(f, t, 0.04);
    this.oscB.frequency.setTargetAtTime(f * 1.51, t, 0.05);
    this.oscC.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    const load = Math.min(1, 0.25 + p.throttle * 0.7);
    this.engineFilter.frequency.setTargetAtTime(260 + p.throttle * 1100 + rpm * 0.055, t, 0.08);
    const vol = p.running ? 0.12 + load * 0.2 : 0.03;
    this.engineGain.gain.setTargetAtTime(vol, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.22, (p.speed * p.speed) / 260000) * (p.running ? 1 : 0.3), t, 0.15);
    const skid = p.running && Math.abs(p.speed) > 6 ? Math.min(0.26, p.slip * 0.035) : 0;
    this.skidGain.gain.setTargetAtTime(skid, t, 0.06);
    this.nitroGain.gain.setTargetAtTime(p.nitroActive ? 0.2 : 0, t, 0.08);
  }

  crash(strength: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = this.now;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900 + strength * 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.8, 0.18 + strength * 0.7), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.36);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.25);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.5 * strength, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(og).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  beep(freq = 660, duration = 0.11, gain = 0.22) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = this.now;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  uiClick() {
    this.beep(880, 0.05, 0.1);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx && !this.muted) this.master.gain.setTargetAtTime(v, this.now, 0.05);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.now, 0.04);
  }

  suspend() {
    this.ctx?.suspend();
  }

  resume() {
    this.ctx?.resume();
  }
}
