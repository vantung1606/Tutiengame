/** Toàn bộ âm thanh tổng hợp bằng WebAudio, không tải file. */
type Opt = { v?: number; p?: number; pan?: number };
export class Sfx {
  ctx: AudioContext | null = null; master!: GainNode; sfx!: GainNode; mus!: GainNode; amb!: GainNode; private noise!: AudioBuffer; private rev!: ConvolverNode; vol = { master: 0.8, sfx: 0.9, music: 0.55 }; private fall!: GainNode; private wind!: GainNode; private cave!: GainNode; private musT = 0; private step = 0; battle = 0; private last = new Map<string, number>(); private plucks = new Map<number, AudioBuffer>();
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; } const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!C) return; const c = (this.ctx = new C()); const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(c.destination); this.master = g(this.vol.master, comp); this.sfx = g(this.vol.sfx, this.master); this.mus = g(this.vol.music, this.master); this.amb = g(0.5, this.master);
    const L = c.sampleRate * 2; this.noise = c.createBuffer(1, L, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < L; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.8, c.sampleRate); for (let k = 0; k < 2; k++) { const a = ir.getChannelData(k); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3.2); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = g(0.35, this.master); this.rev.connect(rg);
    const loop = (f: number, q: number, type: BiquadFilterType) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const o = g(0, this.amb); s.connect(b).connect(o); s.start(); return o; }; this.fall = loop(900, 0.4, 'lowpass'); this.wind = loop(380, 1.2, 'bandpass'); this.cave = loop(110, 2.5, 'bandpass'); this.wind.gain.value = 0.1; this.musT = c.currentTime + 0.6;
  }
  setVol() { if (!this.ctx) return; this.master.gain.value = this.vol.master; this.sfx.gain.value = this.vol.sfx; this.mus.gain.value = this.vol.music; }
  private ok(k: string, gap: number) { if (!this.ctx) return false; const t = this.ctx.currentTime, l = this.last.get(k) ?? -9; if (t - l < gap) return false; this.last.set(k, t); return true; }
  private out(o: Opt, wet = 0.25) { const c = this.ctx!, g = c.createGain(); g.gain.value = o.v ?? 1; g.connect(this.sfx); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.rev); } return g; }
  private nz(to: AudioNode, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, v: number, q = 1, att = 0.005) { const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  private osc(to: AudioNode, t: number, dur: number, type: OscillatorType, f0: number, f1: number, v: number, att = 0.004) { const c = this.ctx!, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(0.0006, t + dur); o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.02); }
  play(k: string, o: Opt = {}) {
    if (!this.ok(k, 0.035)) return; const t = this.ctx!.currentTime, p = o.p ?? 1, R = 0.94 + Math.random() * 0.12, n = (d: number, ty: BiquadFilterType, a: number, b: number, v: number, q = 1, at = 0.005, dl = 0) => this.nz(g, t + dl, d, ty, a * p * R, b * p * R, v, q, at), s = (d: number, ty: OscillatorType, a: number, b: number, v: number, dl = 0, at = 0.004) => this.osc(g, t + dl, d, ty, a * p * R, b * p * R, v, at); const g = this.out(o, k.startsWith('ui') || k === 'step' ? 0 : 0.3);
    switch (k) {
      case 'swing': n(0.2, 'bandpass', 900, 3200, 0.5, 1.4, 0.05); break;
      case 'punch': n(0.13, 'bandpass', 500, 1300, 0.4, 1, 0.04); break;
      case 'slash': n(0.26, 'bandpass', 2600, 700, 0.75, 1.1, 0.02); s(0.3, 'sine', 2900, 2300, 0.05); break;
      case 'hit': n(0.1, 'lowpass', 2600, 300, 1.0); s(0.16, 'sine', 210, 55, 0.9); n(0.06, 'highpass', 4200, 3000, 0.4); break;
      case 'metal': for (const f of [1870, 2840, 4120]) s(0.5, 'sine', f, f * 0.99, 0.13); n(0.05, 'highpass', 5000, 4000, 0.5); s(0.1, 'sine', 240, 80, 0.5); break;
      case 'stone': n(0.22, 'lowpass', 900, 120, 1.0); s(0.2, 'triangle', 130, 45, 0.8); break;
      case 'draw': for (const f of [2300, 3350, 5100]) s(0.8, 'sine', f, f * 1.05, 0.07); n(0.28, 'bandpass', 2500, 7500, 0.35, 2, 0.12); break;
      case 'kiemkhi': n(0.5, 'bandpass', 4200, 600, 0.8, 1.6, 0.02); s(0.55, 'sawtooth', 620, 110, 0.14); s(0.7, 'sine', 1760, 1300, 0.09); break;
      case 'charge': s(0.5, 'sine', 160, 620, 0.22, 0, 0.3); n(0.5, 'bandpass', 500, 2600, 0.25, 3, 0.4); break;
      case 'fire': n(0.6, 'lowpass', 500, 2600, 0.7, 0.7, 0.05); s(0.4, 'sine', 120, 60, 0.4); break;
      case 'boom': n(0.95, 'lowpass', 1900, 60, 1.3, 0.7); s(0.75, 'sine', 120, 28, 1.2); n(0.14, 'highpass', 2500, 1500, 0.4); break;
      case 'dragon': s(1.5, 'sawtooth', 95, 210, 0.22, 0, 0.3); s(1.5, 'square', 142, 98, 0.12, 0.05, 0.2); n(1.6, 'bandpass', 380, 1500, 0.8, 1.2, 0.35); break;
      case 'zap': for (let i = 0; i < 7; i++) n(0.06, 'highpass', 1800 + Math.random() * 3500, 900, 0.55, 1, 0.002, i * 0.055 + Math.random() * 0.03); s(0.4, 'square', 110, 80, 0.12); break;
      case 'thunder': n(0.09, 'highpass', 3500, 900, 1.2); n(1.9, 'lowpass', 1100, 50, 1.5, 0.6); s(1.1, 'sine', 85, 24, 1.1); n(0.5, 'bandpass', 700, 200, 0.7, 1, 0.01, 0.18); break;
      case 'wind': n(0.42, 'bandpass', 700, 3000, 0.75, 2.4, 0.12); n(0.36, 'highpass', 3500, 6500, 0.16, 1, 0.12); break;
      case 'dash': n(0.3, 'bandpass', 400, 2600, 0.7, 1, 0.03); s(0.22, 'sine', 380, 110, 0.18); break;
      case 'shield': for (const [f, d] of [[523, 0], [784, 0.05], [1046, 0.1]]) s(1.1, 'sine', f, f, 0.15, d, 0.03); n(0.6, 'bandpass', 900, 2400, 0.22, 3, 0.2); break;
      case 'block': s(0.4, 'sine', 940, 700, 0.24); n(0.12, 'bandpass', 2000, 900, 0.45, 2); break;
      case 'domain': s(1.7, 'sine', 65, 98, 0.65, 0, 0.12); for (const f of [392, 587, 880]) s(1.6, 'sine', f, f * 1.003, 0.09, 0.1, 0.2); n(0.8, 'lowpass', 400, 1400, 0.4, 1, 0.3); break;
      case 'rage': s(1.3, 'sawtooth', 72, 46, 0.4, 0, 0.1); n(1.3, 'bandpass', 260, 700, 0.9, 1.6, 0.2); s(0.2, 'sine', 60, 40, 0.9, 0.95); break;
      case 'mind': s(1.4, 'sine', 210, 208, 0.35, 0, 0.05); s(1.4, 'sine', 216, 205, 0.35, 0, 0.05); s(0.9, 'sine', 1240, 620, 0.13, 0.05); break;
      case 'space': s(1.0, 'sine', 1300, 70, 0.3); n(0.9, 'bandpass', 5200, 200, 0.6, 4, 0.02); s(0.7, 'triangle', 60, 36, 0.8, 0.2); break;
      case 'swordrain': n(0.12, 'bandpass', 5200, 2200, 0.5, 2); s(0.25, 'sine', 3100, 2500, 0.09); s(0.09, 'sine', 170, 60, 0.4); break;
      case 'flap': for (let i = 0; i < 6; i++) n(0.05, 'bandpass', 1500, 900, 0.35 - i * 0.04, 1.2, 0.012, i * 0.055 + Math.random() * 0.01); break;
      case 'bird': { const q = 2600 + Math.random() * 1600, m = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < m; i++) s(0.09, 'sine', q * (1 + (i % 2) * 0.12), q * (1.18 - (i % 3) * 0.12), 0.13, i * 0.13, 0.015); break; }
      case 'caw': for (let i = 0; i < 2; i++) { s(0.24, 'sawtooth', 620, 470, 0.09, i * 0.36, 0.03); n(0.22, 'bandpass', 1300, 900, 0.2, 3, 0.03, i * 0.36); } break;
      case 'hen': for (let i = 0; i < 3; i++) s(0.07, 'triangle', 620 + i * 60, 480, 0.16, i * 0.16, 0.01); s(0.2, 'triangle', 900, 560, 0.14, 0.5, 0.02); break;
      case 'forge': for (const f of [1560, 2380, 3710]) s(0.42, 'sine', f, f * 0.99, 0.11); n(0.05, 'highpass', 4200, 3600, 0.4); break; case 'chisel': for (const f of [2900, 4300]) s(0.1, 'sine', f, f * 0.98, 0.09); n(0.06, 'bandpass', 2600, 1400, 0.5, 1.5); break;
      case 'crackle': for (let i = 0; i < 4; i++) n(0.02 + Math.random() * 0.03, 'highpass', 1800 + Math.random() * 2600, 1400, 0.5, 1, 0.002, Math.random() * 0.35); break; case 'frog': for (let i = 0; i < 5; i++) s(0.06, 'square', 190, 240, 0.05, i * 0.075, 0.01); break;
      case 'qin': { const q = [220, 247.5, 277.2, 330, 370, 440][Math.floor(Math.random() * 6)]; s(1.8, 'triangle', q, q, 0.2); s(1.2, 'sine', q * 2, q * 2, 0.08); n(0.03, 'bandpass', 2400, 1200, 0.2); break; } case 'bell': for (const [f, v] of [[131, 0.6], [262, 0.35], [393, 0.22], [559, 0.12]]) s(5, 'sine', f, f * 0.996, v, 0, 0.02); break;
      case 'gust': n(2.6, 'bandpass', 260, 620, 0.55, 1.4, 1.1); break; case 'howl': s(2.2, 'sine', 380, 520, 0.12, 0, 0.5); s(1.6, 'sine', 520, 340, 0.1, 1.7, 0.2); break; case 'icecrack': n(0.05, 'highpass', 3000, 2000, 0.6); s(0.7, 'sine', 900, 180, 0.12, 0.02); break;
      case 'lava': s(0.24, 'sine', 90, 170, 0.5, 0, 0.05); n(0.3, 'lowpass', 500, 140, 0.4, 1, 0.05); break; case 'rumble': n(3.4, 'lowpass', 120, 60, 1, 1, 0.9); s(3, 'sine', 42, 34, 0.5, 0, 0.8); break;
      case 'pickup': s(0.22, 'sine', 880, 890, 0.2); s(0.35, 'sine', 1320, 1330, 0.18, 0.07); break;
      case 'gulp': s(0.12, 'sine', 300, 520, 0.4); s(0.6, 'sine', 660, 990, 0.12, 0.1, 0.1); break;
      case 'level': [523, 659, 784, 1046, 1318].forEach((f, i) => s(1.2, 'sine', f, f, 0.18, i * 0.09, 0.01)); break;
      case 'gong': for (const [f, v] of [[98, 0.8], [147, 0.4], [233, 0.3], [311, 0.2], [466, 0.12]]) s(3.6, 'sine', f, f * 0.985, v, 0, 0.01); n(1.6, 'bandpass', 700, 300, 0.25, 1); break;
      case 'break': s(2.6, 'sine', 55, 220, 0.6, 0, 1.6); n(2.4, 'bandpass', 300, 4200, 0.55, 1.4, 1.8); break;
      case 'burst': n(1.8, 'lowpass', 4800, 80, 1.1, 0.7); s(1.4, 'sine', 160, 30, 1.1); [784, 1046, 1318, 1568].forEach((f, i) => s(2.4, 'sine', f, f, 0.14, 0.05 + i * 0.05, 0.02)); break;
      case 'growl': s(0.5, 'sawtooth', 105, 72, 0.28, 0, 0.06); n(0.5, 'bandpass', 330, 210, 0.7, 2, 0.08); break;
      case 'yelp': s(0.22, 'sawtooth', 620, 300, 0.16); n(0.16, 'bandpass', 1100, 600, 0.3, 2); break;
      case 'ghost': s(1.1, 'sine', 520, 300, 0.18, 0, 0.25); s(1.1, 'sine', 531, 290, 0.16, 0, 0.25); n(0.9, 'bandpass', 1400, 500, 0.18, 6, 0.3); break;
      case 'laugh': for (let i = 0; i < 5; i++) s(0.17, 'sawtooth', 128 - i * 7, 88 - i * 5, 0.32, i * 0.19, 0.02); break;
      case 'hurt': n(0.14, 'lowpass', 1500, 250, 0.8); s(0.18, 'triangle', 190, 90, 0.5); break;
      case 'die': s(1.2, 'triangle', 220, 50, 0.5); n(0.8, 'lowpass', 900, 80, 0.5); break;
      case 'step': n(0.07, 'lowpass', 620, 220, 0.24); break; case 'jump': n(0.16, 'bandpass', 500, 1200, 0.25, 1, 0.04); break; case 'land': n(0.12, 'lowpass', 500, 90, 0.6); break;
      case 'ui': s(0.07, 'sine', 1180, 980, 0.14); break; case 'uiopen': s(0.16, 'sine', 620, 930, 0.14); n(0.14, 'bandpass', 2400, 4200, 0.07, 1, 0.05); break; case 'uiclose': s(0.13, 'sine', 820, 520, 0.12); break; case 'uibad': s(0.14, 'triangle', 220, 170, 0.28); break; case 'uigood': s(0.3, 'sine', 784, 784, 0.16); s(0.5, 'sine', 1175, 1175, 0.15, 0.08); break;
      case 'ready': s(0.12, 'sine', 1560, 1560, 0.05); break;
    }
  }
  private pluck(f: number, t: number, v: number) { const c = this.ctx!; const key = Math.round(f * 10); let b = this.plucks.get(key); if (!b) { const sr = 24000, L = Math.floor(sr * 2.6), N = Math.max(2, Math.round(sr / f)), a = new Float32Array(L); const r = new Float32Array(N); for (let i = 0; i < N; i++) r[i] = Math.random() * 2 - 1; for (let i = 1; i < N; i++) r[i] = r[i] * 0.55 + r[i - 1] * 0.45; let j = 0; for (let i = 0; i < L; i++) { const n = (j + 1) % N; a[i] = r[j]; r[j] = (r[j] * 0.5 + r[n] * 0.5) * 0.9968; j = n; } b = c.createBuffer(1, L, sr); b.copyToChannel(a, 0); this.plucks.set(key, b); } const s = c.createBufferSource(); s.buffer = b; const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.4); s.connect(g); g.connect(this.mus); const w = c.createGain(); w.gain.value = 0.5; g.connect(w); w.connect(this.rev); s.start(t); }
  private drum(t: number, v: number, f = 78) { this.osc(this.mus, t, 0.5, 'sine', f, 38, v, 0.003); this.nz(this.mus, t, 0.08, 'lowpass', 800, 200, v * 0.5); }
  /** nhạc sinh theo ngũ cung vũ điệu, dồn trống khi giao chiến; k: gần thác, hang */
  update(dt: number, near: { fall: number; cave: number; realm: number }) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime, k = Math.min(1, dt * 2); const to = (g: GainNode, v: number) => { g.gain.value += (v - g.gain.value) * k; }; to(this.fall, near.fall * 0.75); to(this.wind, 0.09 + 0.06 * Math.sin(t * 0.23) + near.realm * 0.18); to(this.cave, near.cave * 0.9);
    if (this.vol.music < 0.01) { this.musT = t + 0.5; return; } const bat = this.battle > 0.5, bt = bat ? 0.2 : 0.42; const sc = near.realm ? [55, 58, 60, 62, 67, 70, 72, 74] : [57, 60, 62, 64, 67, 69, 72, 74, 76, 79];
    while (this.musT < t + 0.35) { const s = this.step++, m = (n: number) => 440 * Math.pow(2, (n - 69) / 12), T = this.musT; const pn = Math.sin(s * 0.37) * 0.5 + Math.sin(s * 0.113 + 1.3) * 0.5; if (!bat) { if (s % 8 === 0) this.pluck(m(sc[0] - 12 + (Math.floor(s / 32) % 2 ? 5 : 0)), T, 0.3); if (Math.random() < (s % 2 === 0 ? 0.56 : 0.2)) { const i = Math.max(0, Math.min(sc.length - 1, Math.round((pn * 0.5 + 0.5) * (sc.length - 1) + (Math.random() - 0.5) * 2))); this.pluck(m(sc[i]), T, 0.2 + Math.random() * 0.1); if (Math.random() < 0.13) for (let q = 1; q < 4; q++) this.pluck(m(sc[Math.min(sc.length - 1, i + q)]), T + q * 0.07, 0.13); } } else { if (s % 8 === 0 || s % 8 === 3 || s % 8 === 6) this.drum(T, s % 8 === 0 ? 0.8 : 0.5, s % 8 === 0 ? 74 : 96); if (s % 16 === 14) this.drum(T + 0.1, 0.35, 140); if (s % 2 === 0) this.pluck(m(sc[[0, 2, 3, 2, 4, 3, 2, 1][(s / 2) % 8]] - (s % 32 < 16 ? 0 : 5)), T, 0.24); if (Math.random() < 0.25) this.pluck(m(sc[4 + Math.floor(Math.random() * (sc.length - 4))]), T, 0.16); } this.musT += bt; }
  }
}
export const sfx = new Sfx();
