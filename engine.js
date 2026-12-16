class TikTokChessEngine {
  constructor(canvas, sound) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.sound = sound || null;
    this.w = (canvas && canvas.width) || 720;
    this.h = (canvas && canvas.height) || 720;

    this.palettes = [
      { bgTop: '#1f2d1d', bgBot: '#101810', light: '#ebecd0', dark: '#779556', frame: '#1b2618' },
      { bgTop: '#1c2836', bgBot: '#0d131a', light: '#e8edf2', dark: '#5b82a6', frame: '#14202e' },
      { bgTop: '#2e241d', bgBot: '#17110d', light: '#f0d9b5', dark: '#b58863', frame: '#261b14' },
      { bgTop: '#2e5936', bgBot: '#162e1a', light: '#eaf2d7', dark: '#5e9654', frame: '#112414' }
    ];

    this.moves = [];
    this.currentIdx = 0;
    this.moveElapsed = 0;
    this.playing = false;
    this.lastPhase = null;
    this.triggeredImpact = false;
    this.triggeredBadge = false;

    this.particles = [];
    this.shockwaves = [];
    this.impactFrames = [];
    this.capturedFlyer = null;
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.hitStopTimer = 0;
    this.softFlashAlpha = 0;
    this.ribbonPoints = [];

    this.camZoom = 1.0;
    this.camRot = 0;
    this.camX = this.w / 2;
    this.camY = (this.h - 880) / 2 - 20 + 440;

    this.onProgress = null;
    this.bpm = 128;
    this.playbackSpeed = 1.0;
    this.beatCounter = 0;
    this.beatTimer = 0;

    this.tracks = {
      themeIndex: 0,
      cameraZoom: 1.24,
      shakeIntensity: 1.0,
      showArrow: true,
      showBadge: true,
      showPhaseHud: true,
      perspective: 'white'
    };
  }

  setPlaybackSpeed(spd) {
    const val = Number(spd) || 1.0;
    this.playbackSpeed = Math.max(0.5, Math.min(2.0, val));
  }

  jumpToMove(index) {
    if (!Array.isArray(this.moves) || !this.moves.length) return;
    this.playing = false;
    this.currentIdx = Math.max(0, Math.min(this.moves.length - 1, Number(index) || 0));
    this.moveElapsed = 0;
    this.resetCameraInstant();
    if (typeof this.render === 'function') this.render();
  }

  setBoardTheme(themeName) {
    const themes = {
      green: { light: '#eeeed2', dark: '#769656' },
      wood:  { light: '#f0d9b5', dark: '#b58863' },
      slate: { light: '#e2e8f0', dark: '#475569' }
    };
    const chosen = themes[themeName] || themes.green;
    if (!this.palette) this.palette = {};
    this.palette.light = chosen.light;
    this.palette.dark = chosen.dark;
    if (typeof this.render === 'function') this.render();
  }

  stepMove(delta) {
    if (!Array.isArray(this.moves) || !this.moves.length) return;
    this.playing = false;
    const nextIdx = Math.max(0, Math.min(this.moves.length - 1, (this.currentIdx || 0) + delta));
    this.currentIdx = nextIdx;
    this.moveElapsed = 0;
    this.resetCameraInstant();
    if (typeof this.render === 'function') this.render();
  }

  setPerspective(side) {
    this.tracks.perspective = side === 'black' ? 'black' : 'white';
  }

  toViewRC(col, row) {
    if (this.tracks.perspective === 'black') {
      return [7 - col, 7 - row];
    }
    return [col, row];
  }

  getBoardRect() {
    const w = this.w || 720;
    const h = this.h || 720;
    const boardSize = Math.round(Math.min(w, h) * 0.76);
    const boardX = Math.round((w - boardSize) / 2);
    const boardY = Math.round((h - boardSize) / 2);
    const sq = boardSize / 8;
    return { boardSize, boardX, boardY, sq };
  }

  resetCameraInstant() {
    const { boardSize, boardX, boardY } = this.getBoardRect();
    this.camZoom = 1.0;
    this.camRot = 0;
    this.camX = boardX + boardSize / 2;
    this.camY = boardY + boardSize / 2;
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.hitStopTimer = 0;
    this.softFlashAlpha = 0;
  }

  setTracks(partial) {
    this.tracks = Object.assign({}, this.tracks, partial || {});
  }

  setBpm(bpm) {
    this.bpm = Math.min(220, Math.max(60, Number(bpm) || 128));
  }

  setMoves(moves) {
    this.moves = Array.isArray(moves) ? moves : [];
    this.currentIdx = 0;
    this.moveElapsed = 0;
    this.playing = false;
    this.resetMoveFlags();
    this.clearEffects();
    this.resetCameraInstant();
  }

  play() {
    if (!this.moves.length) return;
    if (this.currentIdx >= this.moves.length - 1 && this.moveElapsed >= this.getMoveDuration(this.moves[this.currentIdx])) {
      this.restart();
    }
    this.playing = true;
  }

  pause() {
    this.playing = false;
    this.resetCameraInstant();
  }

  restart() {
    this.currentIdx = 0;
    this.moveElapsed = 0;
    this.playing = true;
    this.resetMoveFlags();
    this.clearEffects();
    this.resetCameraInstant();
  }

  clearEffects() {
    this.particles = [];
    this.shockwaves = [];
    this.impactFrames = [];
    this.capturedFlyer = null;
    this.ribbonPoints = [];
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.hitStopTimer = 0;
    this.softFlashAlpha = 0;
  }

  resetMoveFlags() {
    this.lastPhase = null;
    this.triggeredImpact = false;
    this.triggeredBadge = false;
    this.ribbonPoints = [];
  }

  getMoveIntensity(mv) {
    if (!mv) return 1;
    if (mv.isMate || mv.badge === '!!' || mv.badge === '★') return 3;
    if (mv.isCheck || mv.captured || mv.badge === '!' || mv.badge === '?!') return 2;
    return 1;
  }

  getMoveDuration(mv) {
    const base = (mv && mv.dur) || 800;
    const scale = 128 / Math.max(60, Math.min(220, this.bpm || 128));
    return Math.max(360, Math.min(1800, Math.round(base * scale)));
  }

  getStageInfo(mv, elapsed) {
    const dur = this.getMoveDuration(mv);
    const t = Math.max(0, Math.min(1, elapsed / Math.max(1, dur)));
    if (t < 0.22) {
      return { phase: 'setup', localT: t / 0.22, dur, t };
    }
    if (t < 0.56) {
      return { phase: 'strike', localT: (t - 0.22) / 0.34, dur, t };
    }
    if (t < 0.78) {
      return { phase: 'impact', localT: (t - 0.56) / 0.22, dur, t };
    }
    return { phase: 'payoff', localT: (t - 0.78) / 0.22, dur, t };
  }

  lerp(a, b, t) {
    return a + (b - a) * t;
  }

  easeInOutQuart(x) {
    const t = Math.max(0, Math.min(1, x));
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  }

  easeOutQuint(x) {
    const t = Math.max(0, Math.min(1, x));
    return 1 - Math.pow(1 - t, 5);
  }

  update(dt) {
    const ms = Math.min(100, Math.max(0, dt || 0));

    if (this.softFlashAlpha > 0) {
      this.softFlashAlpha = Math.max(0, this.softFlashAlpha - ms * 0.0006);
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - ms);
    }
    if (this.shakeMag > 6) {
      this.shakeMag = 6;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - ms);
      if (this.shakeTimer === 0) this.shakeMag = 0;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].age += ms;
      if (this.shockwaves[i].age >= this.shockwaves[i].life) this.shockwaves.splice(i, 1);
    }

    for (let i = this.impactFrames.length - 1; i >= 0; i--) {
      this.impactFrames[i].age += ms;
      if (this.impactFrames[i].age >= this.impactFrames[i].life) this.impactFrames.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += ms;
      p.x += p.vx * (ms / 1000);
      p.y += p.vy * (ms / 1000);
      p.vy += 680 * (ms / 1000);
      if (p.age >= p.life) this.particles.splice(i, 1);
    }

    if (this.capturedFlyer) {
      const f = this.capturedFlyer;
      f.t += ms / 1000;
      f.x += f.vx * (ms / 1000);
      f.y += f.vy * (ms / 1000);
      f.vy += 1250 * (ms / 1000);
      f.rot += f.vRot * (ms / 1000);
      f.alpha = Math.max(0, 1 - f.t * 1.35);
      if (f.t >= 0.85 || f.alpha <= 0) this.capturedFlyer = null;
    }

    if (!this.playing || !this.moves.length) {
      this.resetCameraInstant();
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - ms);
      return;
    }

    const mv = this.moves[this.currentIdx];
    if (!mv) {
      this.playing = false;
      this.resetCameraInstant();
      return;
    }

    this.moveElapsed += ms * (this.playbackSpeed || 1.0);
    const stage = this.getStageInfo(mv, this.moveElapsed);

    if (stage.phase !== this.lastPhase) {
      this.lastPhase = stage.phase;
      if (stage.phase === 'strike' && this.sound && typeof this.sound.playWhoosh === 'function') {
        this.sound.playWhoosh();
      }
    }

    if (!this.triggeredImpact && (stage.phase === 'impact' || stage.phase === 'payoff')) {
      this.triggeredImpact = true;
      this.onImpact(mv);
    }

    if (!this.triggeredBadge && stage.phase === 'impact') {
      this.triggeredBadge = true;
      if (mv.badge && this.sound && typeof this.sound.playBadge === 'function') {
        this.sound.playBadge(mv.badge);
      }
    }

    if (typeof this.onProgress === 'function') {
      const overall = (this.currentIdx + stage.t) / Math.max(1, this.moves.length);
      this.onProgress(Math.max(0, Math.min(1, overall)));
    }

    if (this.moveElapsed >= stage.dur) {
      this.moveElapsed = 0;
      this.resetMoveFlags();
      if (this.currentIdx + 1 < this.moves.length) {
        this.currentIdx++;
      } else {
        this.playing = false;
        this.resetCameraInstant();
        if (typeof this.onProgress === 'function') this.onProgress(1);
      }
    }
  }

  onImpact(mv) {
    const { sq, boardX, boardY } = this.getBoardRect();
    const tx = boardX + (mv.to[0] + 0.5) * sq;
    const ty = boardY + (mv.to[1] + 0.5) * sq;

    const intensity = this.getMoveIntensity(mv);
    const isBig = intensity >= 2;

    if (this.sound && typeof this.sound.playThud === 'function') {
      this.sound.playThud(isBig);
    }

    if (isBig) {
      this.shakeTimer = intensity === 3 ? 220 : 140;
      this.shakeMag = (intensity === 3 ? 10 : 6.5) * (this.tracks.shakeIntensity || 1.0);
      if (intensity === 3) {
        this.hitStopTimer = 45;
        this.softFlashAlpha = 0.12;
      }
    }

    const accent = mv.badge === '!!' ? '#38bdf8' : ((mv.isCheck || mv.isMate) ? '#fb7185' : '#4ade80');

    this.shockwaves.push({
      x: tx,
      y: ty,
      startR: sq * 0.15,
      maxR: sq * (intensity === 3 ? 2.2 : (isBig ? 1.75 : 1.35)),
      age: 0,
      life: 420,
      color: accent
    });

    this.impactFrames.push({
      x: tx,
      y: ty,
      size: sq * 1.12,
      age: 0,
      life: 340,
      color: '#ffffff'
    });

    if (mv.captured) {
      const dir = mv.to[0] >= 4 ? 1 : -1;
      this.capturedFlyer = {
        code: mv.captured,
        x: tx,
        y: ty,
        vx: dir * (320 + Math.random() * 120),
        vy: -460 - Math.random() * 100,
        rot: 0,
        vRot: dir * 7.5,
        t: 0,
        alpha: 1,
        size: sq
      };
    }

    const count = intensity === 3 ? 20 : (isBig ? 12 : 6);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const spd = 120 + Math.random() * 230;
      this.particles.push({
        x: tx,
        y: ty,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        r: 3 + Math.random() * 4,
        color: i % 2 === 0 ? accent : '#ffffff',
        age: 0,
        life: 380 + Math.random() * 180
      });
    }
  }

  drawPieceSafe(ctx, code, x, y, size, opts = {}) {
    const scale = opts.scale || 1;
    const rot = opts.rot || 0;
    const alpha = opts.alpha !== undefined ? opts.alpha : 1;
    if (typeof drawCartoonPiece === 'function') {
      try {
        drawCartoonPiece(ctx, code, x, y, size, opts);
        return;
      } catch (e) {}
    }
    const isWhite = code && code[0] === 'w';
    const type = code && code[1] ? code[1].toUpperCase() : 'P';
    const glyphs = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = isWhite ? '#f8fafc' : '#1e293b';
    ctx.fill();
    ctx.lineWidth = Math.max(2, size * 0.04);
    ctx.strokeStyle = isWhite ? '#0f172a' : '#f8fafc';
    ctx.stroke();
    ctx.fillStyle = isWhite ? '#0f172a' : '#f8fafc';
    ctx.font = `bold ${Math.round(size * 0.52)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyphs[type] || '♟', 0, size * 0.03);
    ctx.restore();
  }

  ensureRoundRect(ctx) {
    if (typeof ctx.roundRect === 'function') return;
    ctx.roundRect = function(x, y, w, h, r) {
      const rad = Math.min(Number(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.beginPath();
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
    };
  }

  render() {
    const ctx = this.ctx;
    if (!ctx) return;

    try {
      this.ensureRoundRect(ctx);
      const { boardSize, boardX, boardY, sq } = this.getBoardRect();
    const centerY = boardY + boardSize / 2;
    const centerX = this.w / 2;
    if (!this.playing || (typeof stage !== 'undefined' && stage && stage.phase === 'payoff')) {
      this.camZoom += (1.0 - this.camZoom) * 0.18;
      this.camRot += (0 - this.camRot) * 0.18;
      this.camX += (centerX - this.camX) * 0.18;
      this.camY += (centerY - this.camY) * 0.18;
      if (Math.abs(this.camZoom - 1.0) < 0.003) this.camZoom = 1.0;
      if (Math.abs(this.camRot) < 0.002) this.camRot = 0;
    }
      const pal = this.palettes[this.tracks.themeIndex % this.palettes.length] || this.palettes[0];
      const mv = this.moves[this.currentIdx] || null;
      const intensity = this.getMoveIntensity(mv);
      const isBig = intensity >= 2;
      const stage = mv ? this.getStageInfo(mv, this.moveElapsed) : { phase: 'payoff', localT: 1, dur: 800, t: 1 };
      const isLastMove = Boolean(mv && this.currentIdx >= this.moves.length - 1);
      const isFinishedOrPaused = !this.playing || !mv || (isLastMove && stage.phase === 'payoff' && stage.localT > 0.65);

      ctx.save();
      const bgGrad = ctx.createLinearGradient(0, 0, 0, this.h);
      bgGrad.addColorStop(0, pal.bgTop);
      bgGrad.addColorStop(1, pal.bgBot);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, this.w, this.h);

      let sx = 0;
      let sy = 0;
      if (this.shakeTimer > 0 && this.shakeMag > 0) {
        sx = (Math.random() - 0.5) * 2 * this.shakeMag;
        sy = (Math.random() - 0.5) * 2 * this.shakeMag;
      }

      const peakZoom = Math.max(1.0, Math.min(1.45, Number(this.tracks.cameraZoom) || 1.24));
      const stakeScale = intensity === 3 ? 1.0 : (intensity === 2 ? 0.72 : 0.42);
      const effPeakZoom = 1.0 + (peakZoom - 1.0) * stakeScale;
      const tiltDir = (this.currentIdx % 2 === 0 ? 1 : -1) * 0.018 * stakeScale;

      let targetZoom = 1.0;
      let targetRot = 0;

      if (!isFinishedOrPaused) {
        if (stage.phase === 'setup') {
          targetZoom = this.lerp(1.0, 1.0 + (effPeakZoom - 1.0) * 0.15, this.easeInOutQuart(stage.localT));
          targetRot = tiltDir * 0.2 * Math.sin(stage.localT * Math.PI);
        } else if (stage.phase === 'strike') {
          const e = this.easeInOutQuart(stage.localT);
          targetZoom = this.lerp(1.0 + (effPeakZoom - 1.0) * 0.15, effPeakZoom, e);
          targetRot = tiltDir * Math.sin(stage.localT * Math.PI);
        } else if (stage.phase === 'impact') {
          targetZoom = this.lerp(effPeakZoom, effPeakZoom * 0.985, stage.localT);
          targetRot = tiltDir * 0.2 * (1 - stage.localT);
        } else {
          const pullBack = isLastMove ? Math.min(1, stage.localT * 1.6) : this.easeOutQuint(stage.localT);
          targetZoom = this.lerp(effPeakZoom * 0.985, 1.0, pullBack);
          targetRot = 0;
        }
      }

      const focusBlend = isFinishedOrPaused ? 0 : Math.max(0, (targetZoom - 1.0) * 1.65);
      const targetX = (!isFinishedOrPaused && mv)
        ? this.lerp(this.w / 2, boardX + (mv.to[0] + 0.5) * sq, focusBlend)
        : this.w / 2;
      const targetY = (!isFinishedOrPaused && mv)
        ? this.lerp(boardY + boardSize / 2, boardY + (mv.to[1] + 0.5) * sq, focusBlend)
        : boardY + boardSize / 2;

      const ease = isFinishedOrPaused ? 0.32 : 0.15;
      this.camZoom = this.lerp(this.camZoom, targetZoom, ease);
      this.camRot = this.lerp(this.camRot, targetRot, ease);
      this.camX = this.lerp(this.camX, targetX, ease);
      this.camY = this.lerp(this.camY, targetY, ease);

      if (isFinishedOrPaused && Math.abs(this.camZoom - 1.0) < 0.012) {
        this.camZoom = 1.0;
        this.camRot = 0;
        this.camX = this.w / 2;
        this.camY = boardY + boardSize / 2;
      }

      ctx.save();
      ctx.translate(this.w / 2 + sx, this.h / 2 + sy);
      ctx.rotate(this.camRot);
      ctx.scale(this.camZoom, this.camZoom);
      ctx.translate(-this.camX, -this.camY);

      ctx.fillStyle = pal.frame;
      ctx.beginPath();
      ctx.roundRect(boardX - 24, boardY - 24, boardSize + 48, boardSize + 48, 28);
      ctx.fill();

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const isLight = (r + c) % 2 === 0;
          ctx.fillStyle = isLight ? pal.light : pal.dark;
          ctx.fillRect(boardX + c * sq, boardY + r * sq, sq + 0.6, sq + 0.6);
        }
      }

      if (mv) {
        const fx = boardX + (mv.from[0] + 0.5) * sq;
        const fy = boardY + (mv.from[1] + 0.5) * sq;
        const tx = boardX + (mv.to[0] + 0.5) * sq;
        const ty = boardY + (mv.to[1] + 0.5) * sq;
        const accent = mv.badge === '!!' ? '#38bdf8' : ((mv.isCheck || mv.isMate) ? '#f43f5e' : '#4ade80');

        if (mv.isCheck || mv.isMate) {
          const board = mv.board || [];
          const targetColor = mv.label && mv.label.includes('#') ? null : null;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const cell = board[r] ? board[r][c] : null;
              if (cell && cell[1] === 'K' && cell[0] !== (mv.piece ? mv.piece[0] : '')) {
                ctx.save();
                const pulse = 0.55 + 0.35 * Math.sin(Date.now() * 0.012);
                ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(boardX + (c + 0.5) * sq, boardY + (r + 0.5) * sq, sq * 0.44, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              }
            }
          }
        }

        if (stage.phase === 'strike' || stage.phase === 'impact' || stage.phase === 'payoff') {
          ctx.save();
          ctx.fillStyle = accent;
          ctx.globalAlpha = stage.phase === 'strike' ? 0.25 * stage.localT : 0.38;
          ctx.fillRect(boardX + mv.from[0] * sq, boardY + mv.from[1] * sq, sq, sq);
          ctx.fillRect(boardX + mv.to[0] * sq, boardY + mv.to[1] * sq, sq, sq);
          ctx.restore();
        }

        if (this.tracks.showArrow && mv.piece && (stage.phase === 'strike' || stage.phase === 'impact' || stage.phase === 'payoff')) {
          const drawT = stage.phase === 'strike' ? this.easeInOutQuart(stage.localT) : 1.0;
          if (drawT > 0.02) {
            const curX = this.lerp(fx, tx, drawT);
            const curY = this.lerp(fy, ty, drawT);
            const alpha = stage.phase === 'payoff' ? Math.max(0, 0.85 * (1 - stage.localT * 0.85)) : 0.9;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = accent;
            ctx.lineWidth = 12;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(curX, curY);
            ctx.stroke();

            if (drawT > 0.25) {
              const ang = Math.atan2(ty - fy, tx - fx);
              const headLen = 28;
              ctx.fillStyle = accent;
              ctx.beginPath();
              ctx.moveTo(curX, curY);
              ctx.lineTo(curX - headLen * Math.cos(ang - 0.45), curY - headLen * Math.sin(ang - 0.45));
              ctx.lineTo(curX - headLen * Math.cos(ang + 0.45), curY - headLen * Math.sin(ang + 0.45));
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }
        }

        const board = mv.board || [];
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const code = board[r] ? board[r][c] : null;
            if (!code) continue;
            const isFrom = c === mv.from[0] && r === mv.from[1];
            const isTo = c === mv.to[0] && r === mv.to[1];
            if (isFrom && mv.piece) continue;
            if (isTo && mv.captured && (stage.phase === 'impact' || stage.phase === 'payoff')) continue;
            this.drawPieceSafe(ctx, code, boardX + (c + 0.5) * sq, boardY + (r + 0.5) * sq, sq);
          }
        }

        if (mv.piece) {
          let px = fx;
          let py = fy;
          let lift = 0;
          let scale = 1;
          let rot = 0;

          if (stage.phase === 'setup') {
            scale = 1 + 0.04 * Math.sin(stage.localT * Math.PI);
          } else if (stage.phase === 'strike') {
            const e = this.easeInOutQuart(stage.localT);
            px = this.lerp(fx, tx, e);
            py = this.lerp(fy, ty, e);
            lift = Math.sin(stage.localT * Math.PI) * (isBig ? 28 : 16);
            scale = 1 + 0.1 * Math.sin(stage.localT * Math.PI);
            rot = (tx >= fx ? 1 : -1) * 0.08 * Math.sin(stage.localT * Math.PI);
          } else if (stage.phase === 'impact') {
            px = tx;
            py = ty;
            scale = 1 + 0.14 * Math.sin(stage.localT * Math.PI);
          } else {
            px = tx;
            py = ty;
            scale = this.lerp(1.06, 1.0, stage.localT);
          }

          this.drawPieceSafe(ctx, mv.piece, px, py - lift, sq, { scale, rot });

          if (this.tracks.showBadge && mv.badge && (stage.phase === 'impact' || stage.phase === 'payoff')) {
            ctx.save();
            const bx = tx + sq * 0.34;
            const by = ty - sq * 0.34;
            ctx.fillStyle = mv.badge === '!!' ? '#0284c7' : (mv.badge === '?!' ? '#d97706' : '#16a34a');
            ctx.beginPath();
            ctx.arc(bx, by, 26, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 24px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(mv.badge, bx, by + 1);
            ctx.restore();
          }
        }
      }

      if (this.capturedFlyer) {
        const f = this.capturedFlyer;
        this.drawPieceSafe(ctx, f.code, f.x, f.y, f.size, { rot: f.rot, alpha: f.alpha });
      }

      for (const sw of this.shockwaves) {
        const p = Math.min(1, sw.age / Math.max(1, sw.life));
        const r = this.lerp(sw.startR, sw.maxR, this.easeOutQuint(p));
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.65;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 6 * (1 - p * 0.6);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const fr of this.impactFrames) {
        const p = Math.min(1, fr.age / Math.max(1, fr.life));
        const s = fr.size * (1 + p * 0.25);
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.55;
        ctx.strokeStyle = fr.color;
        ctx.lineWidth = 4;
        ctx.strokeRect(fr.x - s / 2, fr.y - s / 2, s, s);
        ctx.restore();
      }

      for (const pt of this.particles) {
        const p = Math.min(1, pt.age / Math.max(1, pt.life));
        ctx.save();
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (1 - p * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();

      if (this.softFlashAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = this.softFlashAlpha;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, this.w, this.h);
        ctx.restore();
      }

      if (false && this.moves.length > 0) {
        const overallProg = Math.max(0, Math.min(1, (this.currentIdx + stage.t) / this.moves.length));
        const barW = this.w - 140;
        const barH = 10;
        const barX = 70;
        const barY = this.h - 120;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 5);
        ctx.fill();

        ctx.fillStyle = mv.isMate || mv.badge === '!!' ? '#38bdf8' : '#4ade80';
        ctx.beginPath();
        ctx.roundRect(barX, barY, Math.max(12, barW * overallProg), barH, 5);
        ctx.fill();
        ctx.restore();
      }

      if (false && this.tracks.showPhaseHud && mv) {
        ctx.save();
        ctx.fillStyle = 'rgba(12, 18, 13, 0.78)';
        ctx.beginPath();
        ctx.roundRect(70, 95, this.w - 140, 82, 22);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${this.currentIdx + 1}/${this.moves.length} · ${mv.label}`, 102, 136);

        const beatNum = Math.floor(stage.t * (isBig ? 4 : 2)) + 1;
        ctx.fillStyle = '#7dd3fc';
        ctx.textAlign = 'right';
        ctx.fillText(`${this.bpm} BPM · BEAT ${beatNum}`, this.w - 102, 136);
        ctx.restore();
      }
    } catch (err) {
      try { ctx.restore(); } catch (e) {}
      this.resetCameraInstant();
    }
  }
}
