import type { BgmPresetId, BgmTrackConfig, SfxPreset, Shot } from '../types/studio';

export const BGM_PRESET_INFO: Record<
  BgmPresetId,
  { label: string; mood: string; bpm: number }
> = {
  none: { label: 'No Background Music', mood: 'Silent', bpm: 0 },
  'noir-synth': { label: 'Midnight Analog Pad', mood: 'Neo-Noir / Sci-Fi', bpm: 78 },
  'lofi-ugc': { label: 'Warm Lo-Fi Rhodes', mood: 'UGC Lifestyle / Chill', bpm: 86 },
  'upbeat-affiliate': { label: 'Crisp Viral Pulse', mood: 'TikTok Shop / Energetic', bpm: 118 },
  'cinema-piano': { label: 'Minimal Cinema Piano', mood: 'Drama / Documentary', bpm: 72 },
  'tension-pulse': { label: 'Dark Sub Thriller', mood: 'Suspense / Trailer', bpm: 104 },
  custom: { label: 'Custom Uploaded Track', mood: 'User Audio', bpm: 0 },
};

export const SFX_PRESET_LABELS: Record<SfxPreset, string> = {
  none: 'None (Silent)',
  'rain-night': 'Heavy Night Rain & Wet Concrete',
  'subway-rumble': 'Approaching Express Train Rumble',
  'footsteps-wet': 'Slow Footsteps on Wet Platform',
  'clock-tick': 'Brass Chronometer Escapement Tick',
  'city-wind': 'Nocturnal High-Altitude Wind',
  'tension-drone': 'Sub-Bass Cinema Tension Drone',
  'camera-shutter': 'Mechanical Shutter / Relay Click',
  'door-chime': 'Station Transit Chime',
  custom: 'Custom / AI Generated Audio',
};

/**
 * Built-in Web Audio API Cinema Foley & Voice Engine.
 * Provides live audible SFX and synchronized voice auditioning out of the box,
 * plus plays uploaded/API-generated MP3/WAV blobs when connected to ElevenLabs / OpenAI.
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private meterBufL: Float32Array<ArrayBuffer> | null = null;
  private meterBufR: Float32Array<ArrayBuffer> | null = null;
  private activeNodes: AudioNode[] = [];
  private bgmNodes: AudioNode[] = [];
  private activeAudioEl: HTMLAudioElement | null = null;
  private activeSfxEl: HTMLAudioElement | null = null;
  private activeBgmEl: HTMLAudioElement | null = null;
  private bgmMasterGain: GainNode | null = null;
  private bgmBaseVolume = 0.25;
  private bgmIsDucked = false;
  private currentShotId: string | null = null;
  private bgmPlayingKey: string | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.masterBus) {
      const master = this.ctx.createGain();
      master.gain.value = 1;
      master.connect(this.ctx.destination);

      const splitter = this.ctx.createChannelSplitter(2);
      const aL = this.ctx.createAnalyser();
      const aR = this.ctx.createAnalyser();
      aL.fftSize = 256;
      aR.fftSize = 256;
      aL.smoothingTimeConstant = 0.55;
      aR.smoothingTimeConstant = 0.55;

      master.connect(splitter);
      splitter.connect(aL, 0);
      splitter.connect(aR, 1);

      this.masterBus = master;
      this.analyserL = aL;
      this.analyserR = aR;
      this.meterBufL = new Float32Array(new ArrayBuffer(aL.fftSize * 4));
      this.meterBufR = new Float32Array(new ArrayBuffer(aR.fftSize * 4));
    }
    return this.ctx;
  }

  private getMasterOutput(): AudioNode {
    const ctx = this.ensureContext();
    return this.masterBus ?? ctx.destination;
  }

  private connectMediaElementToBus(audio: HTMLAudioElement, volume: number): void {
    try {
      const url = audio.src || '';
      const isLocalOrInline =
        url.startsWith('blob:') ||
        url.startsWith('data:') ||
        (typeof window !== 'undefined' && url.startsWith(window.location.origin));
      if (!isLocalOrInline) {
        audio.volume = volume;
        return;
      }
      const ctx = this.ensureContext();
      const src = ctx.createMediaElementSource(audio);
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.getMasterOutput());
      audio.volume = 1;
      this.activeNodes.push(src, gain);
    } catch {
      audio.volume = volume;
    }
  }

  /**
   * Real-time stereo RMS metering from the Web Audio master bus AnalyserNodes.
   * Returns calibrated 0-100 percentages mapped from -54 dBFS to -2 dBFS.
   */
  public getStereoLevels(): { left: number; right: number; peakDb: number } {
    const computePct = (analyser: AnalyserNode | null, buf: Float32Array<ArrayBuffer> | null) => {
      if (!analyser || !buf) return { pct: 0, db: -96 };
      analyser.getFloatTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const s = buf[i];
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      if (rms <= 1e-5) return { pct: 0, db: -96 };
      const db = 20 * Math.log10(rms);
      // Map -54 dBFS..0 dBFS onto 0..100%
      const pct = Math.max(0, Math.min(100, ((db + 54) / 52) * 100));
      return { pct, db };
    };

    const l = computePct(this.analyserL, this.meterBufL);
    const r = computePct(this.analyserR, this.meterBufR);

    // Browser speechSynthesis renders outside Web Audio by spec; surface mild activity only when speaking
    if (
      l.pct < 1 &&
      r.pct < 1 &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis.speaking
    ) {
      const t = performance.now() * 0.012;
      const speechL = 28 + Math.abs(Math.sin(t)) * 34;
      const speechR = 26 + Math.abs(Math.cos(t * 0.87)) * 32;
      return { left: speechL, right: speechR, peakDb: -18 };
    }

    return {
      left: l.pct,
      right: r.pct,
      peakDb: Math.max(l.db, r.db),
    };
  }

  public stopShotAudio(): void {
    this.activeNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          (n as OscillatorNode).stop();
        }
        n.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeNodes = [];

    if (this.activeAudioEl) {
      this.activeAudioEl.pause();
      this.activeAudioEl = null;
    }
    if (this.activeSfxEl) {
      this.activeSfxEl.pause();
      this.activeSfxEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.currentShotId = null;
  }

  public stopAll(): void {
    this.stopShotAudio();
    this.stopBgm();
  }

  public stopBgm(): void {
    this.bgmNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          (n as OscillatorNode).stop();
        }
        n.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.bgmNodes = [];
    if (this.activeBgmEl) {
      this.activeBgmEl.pause();
      this.activeBgmEl = null;
    }
    this.bgmMasterGain = null;
    this.bgmIsDucked = false;
    this.bgmPlayingKey = null;
  }

  public isBgmDucked(): boolean {
    return this.bgmIsDucked;
  }

  public setBgmDucked(ducked: boolean, duckRatio = 0.32): void {
    const ratio = Math.max(0.12, Math.min(0.85, duckRatio));
    const targetFactor = ducked ? ratio : 1;
    this.bgmIsDucked = ducked;

    if (this.activeBgmEl) {
      this.activeBgmEl.volume = Math.max(0, Math.min(1, this.bgmBaseVolume * targetFactor));
    }
    if (this.bgmMasterGain && this.ctx) {
      const now = this.ctx.currentTime;
      const targetGain = Math.max(0.001, this.bgmBaseVolume * 0.24 * targetFactor);
      try {
        this.bgmMasterGain.gain.cancelScheduledValues(now);
        this.bgmMasterGain.gain.setValueAtTime(
          Math.max(0.001, this.bgmMasterGain.gain.value),
          now
        );
        this.bgmMasterGain.gain.linearRampToValueAtTime(targetGain, now + 0.22);
      } catch {
        // Ignore ramp conflicts
      }
    }
  }

  public startBgm(
    bgm: BgmTrackConfig | undefined,
    masterVolume = 0.85,
    durationSec = 45,
    startDucked = false
  ): void {
    if (!bgm || bgm.muted || (bgm.preset === 'none' && !bgm.audioUrl)) {
      this.stopBgm();
      return;
    }
    const vol = Math.max(0, Math.min(1, bgm.volume * masterVolume));
    this.bgmBaseVolume = vol;
    const duckRatio = bgm.duckLevel ?? 0.32;
    const shouldDuck = Boolean(bgm.autoDucking ?? true) && startDucked;

    const key = `${bgm.preset}:${bgm.audioUrl || ''}`;
    if (this.bgmPlayingKey === key) {
      this.setBgmDucked(shouldDuck, duckRatio);
      return;
    }
    this.stopBgm();
    this.bgmPlayingKey = key;
    this.bgmBaseVolume = vol;
    this.bgmIsDucked = shouldDuck;

    if (vol <= 0.01) return;

    const initialFactor = shouldDuck ? duckRatio : 1;
    if (bgm.audioUrl) {
      const audio = new Audio(bgm.audioUrl);
      audio.loop = true;
      const initVol = Math.max(0, Math.min(1, vol * initialFactor));
      audio.volume = initVol;
      try {
        if (bgm.audioUrl.startsWith('blob:') || bgm.audioUrl.startsWith('data:')) {
          const ctx = this.ensureContext();
          const src = ctx.createMediaElementSource(audio);
          const gain = ctx.createGain();
          gain.gain.value = initVol;
          src.connect(gain);
          gain.connect(this.getMasterOutput());
          audio.volume = 1;
          this.bgmMasterGain = gain;
          this.bgmNodes.push(src, gain);
        }
      } catch {
        audio.volume = initVol;
      }
      void audio.play().catch(() => {});
      this.activeBgmEl = audio;
      return;
    }

    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const dur = Math.max(6, Math.min(180, durationSec));
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.exponentialRampToValueAtTime(
      Math.max(0.002, vol * 0.24 * initialFactor),
      now + 0.5
    );
    master.connect(this.getMasterOutput());
    this.bgmMasterGain = master;
    this.bgmNodes.push(master);

    // Musical chord palettes per cinema/UGC mood
    const chordsByPreset: Record<string, number[][]> = {
      'noir-synth': [
        [110, 164.81, 220, 261.63],
        [98, 146.83, 196, 246.94],
        [87.31, 130.81, 174.61, 220],
        [82.41, 123.47, 164.81, 196],
      ],
      'lofi-ugc': [
        [174.61, 220, 261.63, 329.63],
        [164.81, 196, 246.94, 293.66],
        [146.83, 174.61, 220, 261.63],
        [130.81, 164.81, 196, 246.94],
      ],
      'upbeat-affiliate': [
        [261.63, 329.63, 392.0],
        [196.0, 246.94, 293.66],
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
      ],
      'cinema-piano': [
        [130.81, 196.0, 246.94, 329.63],
        [110.0, 164.81, 220.0, 261.63],
        [87.31, 130.81, 174.61, 220.0],
        [98.0, 146.83, 196.0, 246.94],
      ],
      'tension-pulse': [
        [65.41, 98.0, 130.81],
        [61.74, 92.5, 123.47],
      ],
    };

    const chords = chordsByPreset[bgm.preset] || chordsByPreset['noir-synth'];
    const barDur = bgm.preset === 'upbeat-affiliate' ? 1.8 : bgm.preset === 'tension-pulse' ? 2.4 : 3.6;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(bgm.preset === 'upbeat-affiliate' ? 1600 : 760, now);
    lpf.connect(master);
    this.bgmNodes.push(lpf);

    for (let t = 0; t < dur; t += barDur) {
      const chord = chords[Math.floor(t / barDur) % chords.length];
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type =
          bgm.preset === 'noir-synth' || bgm.preset === 'tension-pulse'
            ? 'sawtooth'
            : bgm.preset === 'upbeat-affiliate'
              ? 'triangle'
              : 'sine';
        osc.frequency.setValueAtTime(freq, now + t);
        g.gain.setValueAtTime(0.001, now + t);
        g.gain.linearRampToValueAtTime(0.28 / chord.length, now + t + 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, now + Math.min(dur, t + barDur));
        osc.connect(g);
        g.connect(lpf);
        osc.start(now + t);
        osc.stop(now + Math.min(dur, t + barDur) + 0.04);
        this.bgmNodes.push(osc, g);
      });
    }
  }

  public playSfxPreset(
    preset: SfxPreset,
    durationSec: number,
    volume = 0.6,
    customAudioUrl?: string
  ): void {
    if (preset === 'none' && !customAudioUrl) return;
    const vol = Math.max(0, Math.min(1, volume));
    if (vol <= 0.01) return;

    if (customAudioUrl) {
      const audio = new Audio(customAudioUrl);
      this.connectMediaElementToBus(audio, vol);
      void audio.play().catch(() => {});
      this.activeSfxEl = audio;
      return;
    }

    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const dur = Math.max(0.8, Math.min(15, durationSec));
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0008, now);
    master.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.22), now + 0.35);
    master.gain.setValueAtTime(Math.max(0.001, vol * 0.22), Math.max(now + 0.4, now + dur - 0.4));
    master.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    master.connect(this.getMasterOutput());
    this.activeNodes.push(master);

    if (preset === 'rain-night' || preset === 'city-wind') {
      const bufferSize = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.14) * 0.28;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = preset === 'rain-night' ? 'bandpass' : 'lowpass';
      filter.frequency.setValueAtTime(preset === 'rain-night' ? 1400 : 380, now);
      if (preset === 'city-wind') {
        filter.frequency.linearRampToValueAtTime(620, now + dur * 0.5);
        filter.frequency.linearRampToValueAtTime(300, now + dur);
      }
      filter.Q.value = preset === 'rain-night' ? 0.65 : 1.4;

      src.connect(filter);
      filter.connect(master);
      src.start(now);
      src.stop(now + dur);
      this.activeNodes.push(src, filter);
    } else if (preset === 'subway-rumble' || preset === 'tension-drone') {
      // Soft cinema sub-atmospheric brown-noise bed (zero harsh electrical oscillator buzz!)
      const bufferSize = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.018 * white) / 1.018;
        data[i] = lastOut * 1.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(preset === 'subway-rumble' ? 115 : 145, now);
      lpf.frequency.linearRampToValueAtTime(preset === 'subway-rumble' ? 165 : 195, now + dur * 0.55);
      lpf.frequency.linearRampToValueAtTime(95, now + dur);
      lpf.Q.value = 0.8;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.55;

      src.connect(lpf);
      lpf.connect(bedGain);
      bedGain.connect(master);
      src.start(now);
      src.stop(now + dur);
      this.activeNodes.push(src, lpf, bedGain);
    } else if (preset === 'clock-tick' || preset === 'footsteps-wet') {
      const stepInterval = preset === 'clock-tick' ? 0.5 : 0.68;
      for (let t = 0.08; t < dur - 0.1; t += stepInterval) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = preset === 'clock-tick' ? 'triangle' : 'sine';
        const baseFreq = preset === 'clock-tick' ? (Math.round(t * 2) % 2 === 0 ? 1820 : 1460) : 115;
        osc.frequency.setValueAtTime(baseFreq, now + t);
        osc.frequency.exponentialRampToValueAtTime(preset === 'clock-tick' ? 420 : 42, now + t + 0.06);

        g.gain.setValueAtTime(0.001, now + t);
        g.gain.linearRampToValueAtTime(0.9, now + t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + (preset === 'clock-tick' ? 0.045 : 0.14));

        osc.connect(g);
        g.connect(master);
        osc.start(now + t);
        osc.stop(now + t + 0.16);
        this.activeNodes.push(osc, g);
      }
    } else if (preset === 'door-chime' || preset === 'camera-shutter') {
      const freqs = preset === 'door-chime' ? [523.25, 659.25] : [980, 320];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = preset === 'door-chime' ? 'sine' : 'square';
        const start = now + 0.1 + idx * (preset === 'door-chime' ? 0.28 : 0.05);
        const tail = preset === 'door-chime' ? 0.85 : 0.05;
        osc.frequency.setValueAtTime(f, start);
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.55, start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, start + tail);
        osc.connect(g);
        g.connect(master);
        osc.start(start);
        osc.stop(start + tail + 0.02);
        this.activeNodes.push(osc, g);
      });
    }
  }

  public playVoice(shot: Shot, masterVolume = 0.85): void {
    const vol = Math.max(0, Math.min(1, shot.voice.volume * masterVolume));
    if (vol <= 0.01) return;

    if (shot.voice.audioUrl) {
      const audio = new Audio(shot.voice.audioUrl);
      this.connectMediaElementToBus(audio, vol);
      void audio.play().catch(() => {});
      this.activeAudioEl = audio;
      return;
    }

    if (!shot.voice.text.trim()) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(shot.voice.text);
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const looksIndonesian = /\b(yang|tidak|dengan|untuk|dari|ini|itu|kita|kami|mereka|akan|sudah|bisa|harus|kamu|aku)\b/i.test(
          shot.voice.text
        );
        const langPrefix = looksIndonesian ? 'id' : 'en';
        const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
        const pool = langVoices.length > 0 ? langVoices : voices;
        const preferFemale = shot.voice.pitch >= 1.0;
        const ranked = [...pool].sort((a, b) => {
          const score = (v: SpeechSynthesisVoice) => {
            const n = v.name.toLowerCase();
            let s = 0;
            if (n.includes('natural') || n.includes('neural') || n.includes('online')) s += 40;
            if (n.includes('google')) s += 30;
            if (n.includes('aria') || n.includes('jenny') || n.includes('samantha') || n.includes('gadis')) {
              s += preferFemale ? 20 : 0;
            }
            if (n.includes('guy') || n.includes('andrew') || n.includes('christopher') || n.includes('ardi') || n.includes('daniel')) {
              s += preferFemale ? 0 : 20;
            }
            if (n.includes('desktop') && !n.includes('natural')) s -= 15;
            return s;
          };
          return score(b) - score(a);
        });
        if (ranked[0]) utter.voice = ranked[0];
      }
      utter.pitch = Math.max(0.82, Math.min(1.18, shot.voice.pitch));
      utter.rate = Math.max(0.88, Math.min(1.12, shot.voice.rate));
      utter.volume = vol;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on headless browsers
    }
  }

  public triggerShotAudio(
    shot: Shot,
    options: { voiceEnabled: boolean; sfxEnabled: boolean; masterVolume: number }
  ): void {
    if (this.currentShotId === shot.id) return;
    this.stopShotAudio();
    this.currentShotId = shot.id;

    if (options.sfxEnabled) {
      this.playSfxPreset(
        shot.sfx.preset,
        shot.duration,
        shot.sfx.volume * options.masterVolume,
        shot.sfx.audioUrl
      );
    }
    if (options.voiceEnabled) {
      this.playVoice(shot, options.masterVolume);
    }
  }
}

export const studioAudio = new StudioAudioEngine();
