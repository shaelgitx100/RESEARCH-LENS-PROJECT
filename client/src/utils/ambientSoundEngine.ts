import type { SeasonId } from '../config/seasons.config';

export type AmbientSoundId =
  | 'rain'
  | 'thunderstorm'
  | 'winter_wind'
  | 'ocean_waves'
  | 'campfire'
  | 'night_crickets'
  | 'forest_moody'
  | 'spring_meadow';

export const AMBIENT_STORAGE_KEYS = {
  enabled: 'researchlens-ambient-enabled',
  active: 'researchlens-ambient-active',
  volume: 'researchlens-ambient-volume',
} as const;

export const AMBIENT_SOUND_LIST: AmbientSoundId[] = [
  'forest_moody',
  'thunderstorm',
  'rain',
  'ocean_waves',
  'campfire',
  'night_crickets',
  'winter_wind',
  'spring_meadow',
];

export const AMBIENT_SOUND_META: Record<
  AmbientSoundId,
  { label: string; emoji: string; hint: string }
> = {
  forest_moody: { label: 'Wild Forest', emoji: '🌲', hint: 'Birds, owls & wildlife' },
  thunderstorm: { label: 'Thunderstorm', emoji: '⛈️', hint: 'Rain & rolling thunder' },
  rain: { label: 'Rain & Patter', emoji: '🌧️', hint: 'Soft rainfall' },
  ocean_waves: { label: 'Ocean Waves', emoji: '🌊', hint: 'Rolling surf' },
  campfire: { label: 'Campfire', emoji: '🔥', hint: 'Warm crackle' },
  night_crickets: { label: 'Night Crickets', emoji: '🦗', hint: 'Evening chorus' },
  winter_wind: { label: 'Soft Wind', emoji: '🌬️', hint: 'Howling breeze' },
  spring_meadow: { label: 'Spring Breeze', emoji: '🐦', hint: 'Air & birdsong' },
};

export const SEASON_DEFAULT_SOUND: Record<SeasonId, AmbientSoundId> = {
  winter: 'winter_wind',
  spring: 'spring_meadow',
  summer: 'ocean_waves',
  rainy: 'thunderstorm',
  autumn: 'forest_moody',
};

export function readStoredAmbientEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AMBIENT_STORAGE_KEYS.enabled) === 'true';
  } catch {
    return false;
  }
}

export function readStoredAmbientActive(fallbackSeason: SeasonId): AmbientSoundId[] {
  if (typeof window === 'undefined') return [SEASON_DEFAULT_SOUND[fallbackSeason]];
  try {
    const raw = window.localStorage.getItem(AMBIENT_STORAGE_KEYS.active);
    if (!raw) return [SEASON_DEFAULT_SOUND[fallbackSeason]];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter((id): id is AmbientSoundId =>
        AMBIENT_SOUND_LIST.includes(id as AmbientSoundId),
      );
      if (valid.length > 0) return [...new Set(valid)];
    }
    return [SEASON_DEFAULT_SOUND[fallbackSeason]];
  } catch {
    return [SEASON_DEFAULT_SOUND[fallbackSeason]];
  }
}

export function readStoredAmbientVolume(): number {
  if (typeof window === 'undefined') return 0.4;
  try {
    const val = Number(window.localStorage.getItem(AMBIENT_STORAGE_KEYS.volume));
    if (Number.isFinite(val) && val >= 0 && val <= 1) return val;
    return 0.4;
  } catch {
    return 0.4;
  }
}

function createNoiseBuffer(
  ctx: AudioContext,
  seconds = 3.5,
  type: 'white' | 'pink' | 'brown' = 'pink',
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'white') {
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
  } else if (type === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
      b6 = white * 0.115926;
    }
  } else {
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.4;
    }
  }
  return buffer;
}

interface TrackHandle {
  bus: GainNode;
  cleanup: () => void;
}

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tracks = new Map<AmbientSoundId, TrackHandle>();
  private volume = 0.4;
  private enabled = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(next: number) {
    this.volume = Math.max(0, Math.min(1, next));
    if (this.ctx && this.masterGain && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
    }
  }

  private startTrack(ctx: AudioContext, master: GainNode, soundId: AmbientSoundId): TrackHandle {
    const cleanups: Array<() => void> = [];
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.connect(master);
    cleanups.push(() => bus.disconnect());

    const addLoop = (type: 'white' | 'pink' | 'brown', seconds = 3.5) => {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, seconds, type);
      src.loop = true;
      src.start();
      cleanups.push(() => {
        src.stop();
        src.disconnect();
      });
      return src;
    };

    const addLfo = (freq: number, depth: number, target: AudioParam) => {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = freq;
      lfoGain.gain.value = depth;
      lfo.connect(lfoGain);
      lfoGain.connect(target);
      lfo.start();
      cleanups.push(() => {
        lfo.stop();
        lfo.disconnect();
        lfoGain.disconnect();
      });
    };

    const scheduleBirdChirp = (baseFreq: number, style: 'chirp' | 'trill' | 'warble', gainLevel = 0.055) => {
      const now = ctx.currentTime;
      const notes = style === 'trill' ? 4 : style === 'warble' ? 3 : 2;
      for (let n = 0; n < notes; n += 1) {
        const osc = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        const g = ctx.createGain();
        const start = now + n * (style === 'trill' ? 0.075 : 0.14);
        const dur = style === 'trill' ? 0.06 : 0.11;
        const pitch = baseFreq * (n % 2 === 0 ? 1 : 1.18 + Math.random() * 0.12);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitch * 0.92, start);
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.24, start + dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(pitch * 0.88, start + dur);

        mod.type = 'sine';
        mod.frequency.value = style === 'trill' ? 38 : 22;
        modGain.gain.value = pitch * 0.05;
        mod.connect(modGain).connect(osc.frequency);

        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(gainLevel, start + dur * 0.22);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(g).connect(bus);
        osc.start(start);
        mod.start(start);
        osc.stop(start + dur + 0.02);
        mod.stop(start + dur + 0.02);
      }
    };

    const scheduleThunderclap = (isHeavy = false) => {
      const now = ctx.currentTime;
      const dur = isHeavy ? 3.8 + Math.random() * 2.2 : 2.6 + Math.random() * 1.6;
      const bufLen = Math.floor(ctx.sampleRate * dur);
      const thunderBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const d = thunderBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufLen; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.03 * white) / 1.03;
        d[i] = last * 3.2;
      }

      const src = ctx.createBufferSource();
      src.buffer = thunderBuf;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isHeavy ? 420 : 210, now);
      lp.frequency.exponentialRampToValueAtTime(75, now + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(isHeavy ? 0.92 : 0.48, now + (isHeavy ? 0.08 : 0.35));
      g.gain.exponentialRampToValueAtTime(isHeavy ? 0.32 : 0.18, now + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(lp).connect(g).connect(bus);
      src.start(now);
      src.stop(now + dur + 0.05);
    };

    if (soundId === 'rain') {
      const rainSrc = addLoop('pink', 3.5);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 340;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2800;
      const g = ctx.createGain();
      g.gain.value = 0.68;
      rainSrc.connect(hp).connect(lp).connect(g).connect(bus);
    } else if (soundId === 'thunderstorm') {
      // Heavy storm rain layer
      const rainSrc = addLoop('pink', 4);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 260;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.72;
      rainSrc.connect(hp).connect(lp).connect(rainGain).connect(bus);

      // Storm wind bed
      const stormWind = addLoop('brown', 4.5);
      const windLp = ctx.createBiquadFilter();
      windLp.type = 'lowpass';
      windLp.frequency.value = 180;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.28;
      addLfo(0.11, 0.12, windGain.gain);
      stormWind.connect(windLp).connect(windGain).connect(bus);

      // Trigger an initial distant rumble shortly after enabling so the user hears it right away
      const introTimer = window.setTimeout(() => {
        if (this.ctx && this.ctx.state === 'running') scheduleThunderclap(false);
      }, 650);
      cleanups.push(() => window.clearTimeout(introTimer));

      // Periodic rolling thunderclaps (mix of close & distant)
      const thunderTimer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        if (Math.random() > 0.52) return;
        scheduleThunderclap(Math.random() < 0.38);
      }, 5200);
      cleanups.push(() => window.clearInterval(thunderTimer));
    } else if (soundId === 'winter_wind') {
      const windSrc = addLoop('pink', 4);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 350;
      bp.Q.value = 2.6;
      const g = ctx.createGain();
      g.gain.value = 0.54;
      addLfo(0.11, 200, bp.frequency);
      addLfo(0.07, 0.22, g.gain);
      windSrc.connect(bp).connect(g).connect(bus);
    } else if (soundId === 'ocean_waves') {
      const waveSrc = addLoop('brown', 5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;
      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.5;
      addLfo(0.12, 310, lp.frequency);
      addLfo(0.12, 0.34, waveGain.gain);
      waveSrc.connect(lp).connect(waveGain).connect(bus);

      const foamSrc = addLoop('pink', 4);
      const foamBp = ctx.createBiquadFilter();
      foamBp.type = 'bandpass';
      foamBp.frequency.value = 1200;
      foamBp.Q.value = 0.7;
      const foamGain = ctx.createGain();
      foamGain.gain.value = 0.16;
      addLfo(0.12, 0.12, foamGain.gain);
      foamSrc.connect(foamBp).connect(foamGain).connect(bus);
    } else if (soundId === 'campfire') {
      const fireSrc = addLoop('brown', 3.5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      const fireGain = ctx.createGain();
      fireGain.gain.value = 0.44;
      addLfo(0.45, 0.08, fireGain.gain);
      fireSrc.connect(lp).connect(fireGain).connect(bus);

      const timer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || Math.random() > 0.58) return;
        const now = this.ctx.currentTime;
        const popBuf = this.ctx.createBuffer(1, 512, this.ctx.sampleRate);
        const d = popBuf.getChannelData(0);
        for (let i = 0; i < d.length; i += 1) {
          d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (60 + Math.random() * 90));
        }
        const pop = this.ctx.createBufferSource();
        pop.buffer = popBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + Math.random() * 2600;
        const g = this.ctx.createGain();
        g.gain.value = 0.12 + Math.random() * 0.22;
        pop.connect(bp).connect(g).connect(bus);
        pop.start(now);
      }, 170);
      cleanups.push(() => window.clearInterval(timer));
    } else if (soundId === 'night_crickets') {
      const bedSrc = addLoop('brown', 4);
      const bedLp = ctx.createBiquadFilter();
      bedLp.type = 'lowpass';
      bedLp.frequency.value = 180;
      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.16;
      bedSrc.connect(bedLp).connect(bedGain).connect(bus);

      const timer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        const baseFreq = 3700 + Math.random() * 650;
        const now = this.ctx.currentTime;
        const pulses = 2 + Math.floor(Math.random() * 2);
        for (let p = 0; p < pulses; p += 1) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = baseFreq;
          const start = now + p * 0.085;
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(0.06, start + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 0.065);
          osc.connect(g).connect(bus);
          osc.start(start);
          osc.stop(start + 0.075);
        }
      }, 720);
      cleanups.push(() => window.clearInterval(timer));
    } else if (soundId === 'forest_moody') {
      // Rustling forest canopy breeze
      const canopySrc = addLoop('pink', 4);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 0.85;
      const canopyGain = ctx.createGain();
      canopyGain.gain.value = 0.3;
      addLfo(0.09, 210, bp.frequency);
      canopySrc.connect(bp).connect(canopyGain).connect(bus);

      // Play an immediate welcoming chirp so users hear wildlife right away
      const introBird = window.setTimeout(() => {
        if (this.ctx && this.ctx.state === 'running') {
          scheduleBirdChirp(2350, 'warble', 0.065);
        }
      }, 300);
      cleanups.push(() => window.clearTimeout(introBird));

      // Multi-species realistic FM bird chirping & trills
      const birdTimer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || Math.random() > 0.72) return;
        const styles: Array<'chirp' | 'trill' | 'warble'> = ['chirp', 'trill', 'warble'];
        const style = styles[Math.floor(Math.random() * styles.length)];
        const freq = 1900 + Math.random() * 1450;
        scheduleBirdChirp(freq, style, 0.042 + Math.random() * 0.032);
      }, 1550);
      cleanups.push(() => window.clearInterval(birdTimer));

      // Woodland animal calls: owl hoots, distant dove coos & frog croaks
      const animalTimer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || Math.random() > 0.52) return;
        const now = ctx.currentTime;
        const roll = Math.random();
        if (roll < 0.42) {
          // Distant owl double-hoot
          [0, 0.55].forEach((offset, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            const f = i === 0 ? 350 : 320;
            osc.frequency.setValueAtTime(f, now + offset);
            osc.frequency.exponentialRampToValueAtTime(f * 0.86, now + offset + 0.42);
            g.gain.setValueAtTime(0.0001, now + offset);
            g.gain.linearRampToValueAtTime(0.055, now + offset + 0.08);
            g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.46);
            osc.connect(g).connect(bus);
            osc.start(now + offset);
            osc.stop(now + offset + 0.5);
          });
        } else if (roll < 0.72) {
          // Soft woodland dove coo
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(480, now);
          osc.frequency.exponentialRampToValueAtTime(410, now + 0.38);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 900;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.04, now + 0.09);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
          osc.connect(lp).connect(g).connect(bus);
          osc.start(now);
          osc.stop(now + 0.45);
        } else {
          // Subtle forest frog croak
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          const lp = ctx.createBiquadFilter();
          lp.type = 'bandpass';
          lp.frequency.value = 260;
          lp.Q.value = 3.2;
          osc.frequency.setValueAtTime(95, now);
          osc.frequency.linearRampToValueAtTime(72, now + 0.22);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.045, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
          osc.connect(lp).connect(g).connect(bus);
          osc.start(now);
          osc.stop(now + 0.28);
        }
      }, 3600);
      cleanups.push(() => window.clearInterval(animalTimer));

      // Occasional soft foliage rustle (small woodland creature moving)
      const rustleTimer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || Math.random() > 0.38) return;
        const now = this.ctx.currentTime;
        const len = Math.floor(this.ctx.sampleRate * 0.45);
        const rBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = rBuf.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = rBuf;
        const bp2 = this.ctx.createBiquadFilter();
        bp2.type = 'bandpass';
        bp2.frequency.value = 2100 + Math.random() * 900;
        bp2.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.06, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        src.connect(bp2).connect(g).connect(bus);
        src.start(now);
      }, 4200);
      cleanups.push(() => window.clearInterval(rustleTimer));
    } else if (soundId === 'spring_meadow') {
      const breezeSrc = addLoop('pink', 4);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 650;
      bp.Q.value = 0.8;
      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.24;
      addLfo(0.14, 240, bp.frequency);
      breezeSrc.connect(bp).connect(breezeGain).connect(bus);

      const timer = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || Math.random() > 0.7) return;
        scheduleBirdChirp(2100 + Math.random() * 1100, Math.random() < 0.5 ? 'chirp' : 'warble', 0.05);
      }, 1500);
      cleanups.push(() => window.clearInterval(timer));
    }

    bus.gain.setTargetAtTime(1, ctx.currentTime, 0.25);

    return {
      bus,
      cleanup: () => {
        cleanups.forEach((fn) => {
          try {
            fn();
          } catch {
            // Safe cleanup
          }
        });
      },
    };
  }

  /**
   * Synchronize the live layered audio tracks with the requested enabled state,
   * list of active sound IDs, and master volume.
   */
  public sync(enabled: boolean, activeSounds: AmbientSoundId[], volume: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));

    if (!enabled || activeSounds.length === 0) {
      this.stopAll();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(this.volume, ctx.currentTime, 0.18);

    const desired = new Set(activeSounds);

    // Fade out & stop tracks that are no longer selected
    for (const [id, handle] of this.tracks.entries()) {
      if (!desired.has(id)) {
        this.tracks.delete(id);
        try {
          handle.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.14);
        } catch {
          // Ignore stopped context
        }
        window.setTimeout(() => handle.cleanup(), 260);
      }
    }

    // Start any newly selected tracks
    for (const id of desired) {
      if (!this.tracks.has(id)) {
        this.tracks.set(id, this.startTrack(ctx, this.masterGain, id));
      }
    }
  }

  public stopAll() {
    if (this.ctx && this.masterGain) {
      try {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.16);
      } catch {
        // Ignore stopped context
      }
    }
    const handles = [...this.tracks.values()];
    this.tracks.clear();
    window.setTimeout(() => {
      handles.forEach((h) => h.cleanup());
    }, 280);
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();
