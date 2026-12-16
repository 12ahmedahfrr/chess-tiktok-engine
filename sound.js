class SoundEngine {
  constructor(bpm = 128) {
    this.ctx = null;
    this.dest = null;
    this.muted = false;
    this.bpm = bpm;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.dest = this.ctx.createMediaStreamDestination();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _route(node) {
    if (!this.ctx) return;
    node.connect(this.ctx.destination);
    if (this.dest) node.connect(this.dest);
  }

  playBeatPulse(accent = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 104 : 76, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.12 : 0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    this._route(gain);
    osc.start(now);
    osc.stop(now + 0.16);

    if (accent) {
      const hi = this.ctx.createOscillator();
      const hiGain = this.ctx.createGain();
      hi.type = 'triangle';
      hi.frequency.setValueAtTime(440, now);
      hi.frequency.exponentialRampToValueAtTime(220, now + 0.05);
      hiGain.gain.setValueAtTime(0.025, now);
      hiGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      hi.connect(hiGain);
      this._route(hiGain);
      hi.start(now);
      hi.stop(now + 0.06);
    }
  }

  playWhoosh() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    this._route(gain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playThud(heavy = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = heavy ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(heavy ? 160 : 122, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + (heavy ? 0.23 : 0.12));
    gain.gain.setValueAtTime(heavy ? 0.30 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.25 : 0.13));
    osc.connect(gain);
    this._route(gain);
    osc.start(now);
    osc.stop(now + (heavy ? 0.26 : 0.14));
  }

  playPop() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    this._route(gain);
    osc.start(now);
    osc.stop(now + 0.11);
  }
  attachMusicElement(audioEl, volume = 0.45) {
    if (!audioEl) return;
    this.unlock();
    if (!this.ctx) return;
    if (!this._musicSource && !audioEl._soundEngineConnected) {
      try {
        this._musicSource = this.ctx.createMediaElementSource(audioEl);
        this._musicGain = this.ctx.createGain();
        this._musicGain.gain.value = Math.min(1, Math.max(0, volume));
        this._musicSource.connect(this._musicGain);
        this._route(this._musicGain);
        audioEl._soundEngineConnected = true;
      } catch (e) {}
    } else if (this._musicGain) {
      this._musicGain.gain.value = Math.min(1, Math.max(0, volume));
    }
  }

  setMusicVolume(volume = 0.45) {
    if (this._musicGain && this.ctx) {
      this._musicGain.gain.setValueAtTime(Math.min(1, Math.max(0, volume)), this.ctx.currentTime);
    }
  }
}
