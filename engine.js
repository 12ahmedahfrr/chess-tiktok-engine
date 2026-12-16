class TikTokChessEngine {
  constructor(canvas, soundEngine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sound = soundEngine;
    this.w = 1080;
    this.h = 1920;

    // Automatic director settings
    this.tracks = {
      timeScale: 1.05,
      phases: {
        setup: 0.18,
        strike: 0.34,
        impact: 0.22,
        payoff: 0.26
      },
      cameraZoomPeak: 1.19,
      shakeIntensity: 0.95,
      arcHeight: 0.68,
      showArrow: true,
      showBadge: true,
      showPhaseHud: true
    };

    this.palettes = [
      { bgTop: '#35542b', bgBot: '#1b2e16', light: '#ecefd2', dark: '#769656', frame: '#162412' },
      { bgTop: '#245852', bgBot: '#13312e', light: '#e3f4f1', dark: '#47948c', frame: '#0f2624' },
      { bgTop: '#3b4046', bgBot: '#1f2327', light: '#e5e7eb', dark: '#7b828a', frame: '#15181b' },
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
    this.camX = this.w / 2;
    this.camY = this.h / 2 - 40;

    this.onProgress = null;
    this.bpm = 128;
    this.beatCounter = 0;
    this.beatTimer = 0;
  }

  getMoveIntensity(mv) {
    if (!mv) return 1;
    if (mv.isMate || mv.badge === '!!') return 3;
    if (mv.isCheck || mv.captured) return 2;
    return 1;
  }

  getBeatSyncedDur(mv) {
    const beatMs = 60000 / Math.max(60, this.bpm);
    const intensity = this.getMoveIntensity(mv);
    const beatsPerMove = intensity >= 2 ? 4 : 2;
    return (beatMs * beatsPerMove) / Math.max(0.25, this.tracks.timeScale);
  }

  setMoves(moves) {
    this.moves = Array.isArray(moves) ? moves : [];
    this.currentIdx = 0;
    this.moveElapsed = 0;
    this.resetMoveFlags();
    this.particles = [];
    this.shockwaves = [];
    this.impactFrames = [];
    this.capturedFlyer = null;
    this.ribbonPoints = [];
    this.softFlashAlpha = 0;
    this.camZoom = 1.0;
    this.camRot = 0;
    this.camX = this.w / 2;
    this.camY = (this.h - 880) / 2 - 20 + 440;
  }

  resetMoveFlags() {
    this.lastPhase = null;
    this.triggeredImpact = false;
    this.triggeredBadge = false;
    this.ribbonPoints = [];
  }

  play() {
    if (!this.moves.length) return;
    this.playing = true;
  }

  pause() {
    this.playing = false;
    this.camZoom = 1.0;
    this.camRot = 0;
    this.camX = this.w / 2;
    this.camY = (this.h - 880) / 2 - 20 + 440;
  }

  restart() {
    this.currentIdx = 0;
    this.moveElapsed = 0;
    this.resetMoveFlags();
    this.particles = [];
    this.shockwaves = [];
    this.impactFrames = [];
    this.capturedFlyer = null;
    this.softFlashAlpha = 0;
    this.camZoom = 1.0;
    this.camRot = 0;
    this.camX = this.w / 2;
    this.camY = (this.h - 880) / 2 - 20 + 440;
    this.beatCounter = 0;
    this.beatTimer = 0;
    this.playing = true;
  }

  getPhaseInfo(progress, dur) {
    const p = this.tracks.phases;
    const sum = p.setup + p.strike + p.impact + p.payoff || 1;
    const s1 = p.setup / sum;
    const s2 = s1 + p.strike / sum;
    const s3 = s2 + p.impact / sum;

    if (progress < s1) {
      return { phase: 'setup', localT: progress / Math.max(0.001, s1), durMs: dur * (p.setup / sum) };
    }
    if (progress < s2) {
      return { phase: 'strike', localT: (progress - s1) / Math.max(0.001, s2 - s1), durMs: dur * (p.strike / sum) };
    }
    if (progress < s3) {
      return { phase: 'impact', localT: (progress - s2) / Math.max(0.001, s3 - s2), durMs: dur * (p.impact / sum) };
    }
    return { phase: 'payoff', localT: (progress - s3) / Math.max(0.001, 1 - s3), durMs: dur * (p.payoff / sum) };
  }

  lerp(a, b, t) {
    return a + (b - a) * t;
  }

  easeOutQuint(t) {
    return 1 - Math.pow(1 - t, 5);
  }

  easeInOutQuart(t) {
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  }

  easeOutBackSoft(t) {
    const c1 = 1.25;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  update(dtMs) {
    const dtSec = Math.min(0.05, dtMs / 1000);

    if (this.softFlashAlpha > 0) {
      this.softFlashAlpha = Math.max(0, this.softFlashAlpha - dtSec * 1.45);
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dtMs);
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dtMs);
    }

    if (this.capturedFlyer) {
      const f = this.capturedFlyer;
      f.t += dtSec;
      f.x += f.vx * dtSec;
      f.y += f.vy * dtSec;
      f.vy += 1420 * dtSec;
      f.rot += f.vRot * dtSec;
      f.alpha = Math.max(0, 1 - f.t / 0.68);
      if (f.alpha <= 0) this.capturedFlyer = null;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dtMs;
      const k = Math.min(1, sw.age / sw.life);
      sw.radius = this.lerp(sw.startR, sw.maxR, this.easeOutQuint(k));
      if (sw.age >= sw.life) this.shockwaves.splice(i, 1);
    }

    for (let i = this.impactFrames.length - 1; i >= 0; i--) {
      const ifr = this.impactFrames[i];
      ifr.age += dtMs;
      if (ifr.age >= ifr.life) this.impactFrames.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dtMs;
      pt.x += pt.vx * dtSec;
      pt.y += pt.vy * dtSec;
      pt.vx *= Math.pow(0.22, dtSec);
      pt.vy += 680 * dtSec;
      if (pt.age >= pt.life) this.particles.splice(i, 1);
    }

    if (!this.playing || !this.moves.length) return;

    const beatMs = 60000 / Math.max(60, this.bpm);
    this.beatTimer += dtMs;
    if (this.beatTimer >= beatMs) {
      this.beatTimer -= beatMs;
      this.beatCounter++;
      if (this.sound && this.sound.playBeatPulse) {
        this.sound.playBeatPulse(this.beatCounter % 4 === 1);
      }
    }

    const mv = this.moves[this.currentIdx];
    const scaledDur = this.getBeatSyncedDur(mv);

    this.moveElapsed += dtMs;
    const rawProgress = Math.min(1, this.moveElapsed / scaledDur);
    const { phase } = this.getPhaseInfo(rawProgress, scaledDur);

    if (phase === 'strike' && this.lastPhase !== 'strike') {
      if (this.sound && this.sound.playWhoosh) this.sound.playWhoosh();
    }
    this.lastPhase = phase;

    if ((phase === 'impact' || phase === 'payoff') && !this.triggeredImpact) {
      this.triggeredImpact = true;
      this.onImpact(mv);
    }

    if (phase === 'payoff' && !this.triggeredBadge && mv.badge && this.tracks.showBadge) {
      this.triggeredBadge = true;
      if (this.sound && this.sound.playPop) this.sound.playPop();
    }

    if (this.onProgress) {
      this.onProgress({
        moveIndex: this.currentIdx,
        totalMoves: this.moves.length,
        phase,
        progress: rawProgress,
        moveElapsed: this.moveElapsed,
        scaledDur
      });
    }

    if (this.moveElapsed >= scaledDur) {
      this.moveElapsed = 0;
      this.resetMoveFlags();
      if (this.currentIdx + 1 < this.moves.length) {
        this.currentIdx++;
      } else {
        this.playing = false;
        this.camZoom = 1.0;
        this.camRot = 0;
        this.softFlashAlpha = 0;
      }
    }
  }

  onImpact(mv) {
    const boardSize = 880;
    const boardX = (this.w - boardSize) / 2;
    const boardY = (this.h - boardSize) / 2 - 20;
    const sq = boardSize / 8;
    const tx = boardX + (mv.to[0] + 0.5) * sq;
    const ty = boardY + (mv.to[1] + 0.5) * sq;

    const intensity = this.getMoveIntensity(mv);
    const isBig = intensity >= 2;
    if (this.sound && this.sound.playThud) this.sound.playThud(isBig);

    if (isBig) {
      this.shakeTimer = intensity === 3 ? 240 : 150;
      this.shakeMag = (intensity === 3 ? 11 : 7) * this.tracks.shakeIntensity;
      if (intensity === 3) {
        this.hitStopTimer = 55;
        this.softFlashAlpha = 0.14;
      } else if (isBig) {
        this.hitStopTimer = 22;
        this.softFlashAlpha = 0.06;
      }
    }

    const accent = mv.badge === '!!' ? '#38bdf8' : ((mv.isCheck || mv.isMate) ? '#fb7185' : '#4ade80');

    this.shockwaves.push({
      x: tx,
      y: ty,
      startR: sq * 0.15,
      maxR: sq * (intensity === 3 ? 2.35 : (isBig ? 1.85 : 1.45)),
      age: 0,
      life: 450,
      color: accent
    });

    this.impactFrames.push({
      x: tx,
      y: ty,
      size: sq * 1.15,
      age: 0,
      life: 360,
      color: '#ffffff'
    });

    if (mv.captured) {
      const dir = mv.to[0] >= 4 ? 1 : -1;
      this.capturedFlyer = {
        code: mv.captured,
        x: tx,
        y: ty,
        vx: dir * (330 + Math.random() * 140),
        vy: -480 - Math.random() * 120,
        rot: 0,
        vRot: dir * 8.0,
        t: 0,
        alpha: 1,
        size: sq
      };
    }

    const count = intensity === 3 ? 24 : (isBig ? 14 : 7);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 130 + Math.random() * 260;
      this.particles.push({
        x: tx,
        y: ty,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 95,
        r: 3.5 + Math.random() * 4.5,
        color: i % 2 === 0 ? accent : '#ffffff',
        age: 0,
        life: 400 + Math.random() * 220
      });
    }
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
    this.ensureRoundRect(ctx);
    ctx.save();
    try {

    const pal = this.palettes[this.currentIdx % this.palettes.length];

    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.h);
    bgGrad.addColorStop(0, pal.bgTop);
    bgGrad.addColorStop(1, pal.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.w, this.h);

    const mv = this.moves[this.currentIdx] || null;
    const intensity = this.getMoveIntensity(mv);
    const isBig = intensity >= 2;
    const scaledDur = mv ? this.getBeatSyncedDur(mv) : 1400;
    const progress = mv ? Math.min(1, this.moveElapsed / scaledDur) : 0;
    const stage = mv ? this.getPhaseInfo(progress, scaledDur) : { phase: 'setup', localT: 0 };

    const boardSize = 880;
    const boardX = (this.w - boardSize) / 2;
    const boardY = (this.h - boardSize) / 2 - 20;
    const sq = boardSize / 8;

    const zoomBoost = intensity === 3 ? 1.0 : (intensity === 2 ? 0.75 : 0.45);
    const peakZoom = 1.0 + (this.tracks.cameraZoomPeak - 1.0) * zoomBoost;
    let targetZoom = 1.0;
    let targetRot = 0;
    const tiltDir = (this.currentIdx % 2 === 0 ? 1 : -1) * (intensity === 3 ? 0.036 : 0.022);

    const isLastMoveEnd = mv && (this.currentIdx === this.moves.length - 1) && (!this.playing || stage.phase === 'payoff');
    if (!this.playing) {
      targetZoom = 1.0;
      targetRot = 0;
    } else if (stage.phase === 'strike') {
      const e = this.easeInOutQuart(stage.localT);
      targetZoom = this.lerp(1.0, peakZoom, e);
      targetRot = tiltDir * Math.sin(stage.localT * Math.PI);
    } else if (stage.phase === 'impact') {
      targetZoom = this.lerp(peakZoom, peakZoom * 0.98, stage.localT);
      targetRot = tiltDir * 0.3 * (1 - stage.localT);
    } else if (stage.phase === 'payoff') {
      const pullBack = isLastMoveEnd ? Math.min(1, stage.localT * 1.45) : this.easeOutQuint(stage.localT);
      targetZoom = this.lerp(peakZoom * 0.98, 1.0, pullBack);
      targetRot = 0;
    }

    const zoomFactor = Math.max(0, (targetZoom - 1) * 2.0);
    const targetX = (mv && this.playing && !isLastMoveEnd)
      ? this.lerp(this.w / 2, boardX + (mv.to[0] + 0.5) * sq, zoomFactor)
      : this.w / 2;
    const targetY = (mv && this.playing && !isLastMoveEnd)
      ? this.lerp(boardY + boardSize / 2, boardY + (mv.to[1] + 0.5) * sq, zoomFactor)
      : boardY + boardSize / 2;

    const camEase = !this.playing || isLastMoveEnd ? 0.28 : 0.17;
    this.camZoom = this.lerp(this.camZoom, targetZoom, camEase);
    this.camRot = this.lerp(this.camRot, targetRot, camEase);
    this.camX = this.lerp(this.camX, targetX, camEase);
    this.camY = this.lerp(this.camY, targetY, camEase);
    if (!this.playing && Math.abs(this.camZoom - 1.0) < 0.008) {
      this.camZoom = 1.0;
      this.camX = this.w / 2;
      this.camY = boardY + boardSize / 2;
    }

    let sx = 0, sy = 0;
    if (this.shakeTimer > 0) {
      const decay = this.easeOutQuint(this.shakeTimer / 290);
      sx = (Math.random() * 2 - 1) * this.shakeMag * decay;
      sy = (Math.random() * 2 - 1) * this.shakeMag * decay;
    }

    ctx.translate(this.w / 2 + sx, this.h / 2 + sy);
    ctx.rotate(this.camRot);
    ctx.scale(this.camZoom, this.camZoom);
    if (!this.playing) {
      this.camZoom = 1.0;
      this.camRot = 0;
      this.camX = this.w / 2;
      this.camY = boardY + boardSize / 2;
    }
    ctx.translate(-this.camX, -this.camY);

    ctx.fillStyle = pal.frame;
    ctx.beginPath();
    ctx.roundRect(boardX - 18, boardY - 18, boardSize + 36, boardSize + 36, 22);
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

      if (stage.phase === 'strike' || stage.phase === 'impact' || stage.phase === 'payoff') {
        ctx.save();
        ctx.fillStyle = accent;
        ctx.globalAlpha = stage.phase === 'strike' ? 0.28 * stage.localT : 0.42;
        ctx.fillRect(boardX + mv.from[0] * sq, boardY + mv.from[1] * sq, sq, sq);
        ctx.fillRect(boardX + mv.to[0] * sq, boardY + mv.to[1] * sq, sq, sq);

      if ((mv.isCheck || mv.isMate) && (stage.phase === 'impact' || stage.phase === 'payoff')) {
        ctx.save();
        const rad = ctx.createRadialGradient(tx, ty, 8, tx, ty, sq * 1.15);
        rad.addColorStop(0, 'rgba(244, 63, 94, 0.85)');
        rad.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = rad;
        ctx.fillRect(boardX + mv.to[0] * sq - sq * 0.4, boardY + mv.to[1] * sq - sq * 0.4, sq * 1.8, sq * 1.8);
        ctx.restore();
      }

      if (this.tracks.showArrow && mv.piece && (stage.phase === 'strike' || stage.phase === 'impact' || stage.phase === 'payoff')) {
        const drawT = stage.phase === 'strike' ? this.easeInOutQuart(stage.localT) : 1.0;
        if (drawT > 0.02) {
          const curX = this.lerp(fx, tx, drawT);
          const curY = this.lerp(fy, ty, drawT);
          const alpha = stage.phase === 'payoff' ? Math.max(0, 0.85 * (1 - stage.localT * 0.8)) : 0.92;
          const beamColor = (mv.isCheck || mv.isMate) ? '#fb7185' : (mv.badge === '!!' ? '#38bdf8' : '#f8fafc');

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.shadowColor = beamColor;
          ctx.shadowBlur = 22;
          ctx.strokeStyle = beamColor;
          ctx.lineWidth = 14;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(curX, curY);
          ctx.stroke();

          if (drawT > 0.2) {
            const ang = Math.atan2(ty - fy, tx - fx);
            const headLen = 30;
            ctx.fillStyle = beamColor;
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
          if (typeof drawCartoonPiece === 'function') drawCartoonPiece(ctx, code, boardX + (c + 0.5) * sq, boardY + (r + 0.5) * sq, sq);
        }
      }

      if (mv.piece) {
        let px = fx, py = fy, lift = 0, scale = 1, rot = 0;
        if (stage.phase === 'setup') {
          px = fx; py = fy;
          scale = 1 + 0.04 * Math.sin(stage.localT * Math.PI);
        } else if (stage.phase === 'strike') {
          const e = this.easeInOutQuart(stage.localT);
          px = this.lerp(fx, tx, e);
          py = this.lerp(fy, ty, e);
          lift = Math.sin(stage.localT * Math.PI) * sq * 0.48 * this.tracks.arcHeight;
          scale = 1 + Math.sin(stage.localT * Math.PI) * 0.16;
          rot = Math.sin(stage.localT * Math.PI) * 0.24 * (tx >= fx ? 1 : -1);
          this.ribbonPoints.push({ x: px, y: py - lift, age: 0, life: 200 });
        } else if (stage.phase === 'impact') {
          px = tx; py = ty;
          scale = this.lerp(1.14, 1.0, this.easeOutBackSoft(Math.min(1, stage.localT * 1.15)));
        } else {
          px = tx; py = ty;
          scale = 1 + 0.015 * Math.sin(stage.localT * Math.PI);
        }

        for (let i = this.ribbonPoints.length - 1; i >= 0; i--) {
          const rp = this.ribbonPoints[i];
          rp.age += 16;
          const k = 1 - rp.age / rp.life;
          if (k <= 0) {
            this.ribbonPoints.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = k * 0.26;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, sq * 0.18 * k, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath();
        ctx.ellipse(px, py + sq * 0.28, sq * 0.26, sq * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (typeof drawCartoonPiece === 'function') drawCartoonPiece(ctx, mv.piece, px, py - lift, sq, { scale, rot });
      }

      for (const ifr of this.impactFrames) {
        const k = Math.min(1, ifr.age / ifr.life);
        const s = this.lerp(1.45, 0.95, this.easeOutQuint(k));
        ctx.save();
        ctx.translate(ifr.x, ifr.y);
        ctx.rotate(k * 0.45);
        ctx.scale(s, s);
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = ifr.color;
        ctx.lineWidth = 6;
        ctx.strokeRect(-ifr.size / 2, -ifr.size / 2, ifr.size, ifr.size);
        ctx.restore();
      }

      if (this.capturedFlyer) {
        const f = this.capturedFlyer;
        if (typeof drawCartoonPiece === 'function') drawCartoonPiece(ctx, f.code, f.x, f.y, f.size, { rot: f.rot, alpha: f.alpha });
      }

      for (const sw of this.shockwaves) {
        const k = Math.min(1, sw.age / sw.life);
        const alpha = (1 - k) * 0.65;
        ctx.save();
        ctx.globalAlpha = alpha;
        const radGrad = ctx.createRadialGradient(sw.x, sw.y, sw.radius * 0.1, sw.x, sw.y, sw.radius);
        radGrad.addColorStop(0, sw.color);
        radGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = radGrad;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const pt of this.particles) {
        const k = Math.min(1, pt.age / pt.life);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (1 - k * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (this.tracks.showBadge && mv.badge && (stage.phase === 'impact' || stage.phase === 'payoff')) {
        const bx = boardX + (mv.to[0] + 0.84) * sq;
        const by = boardY + (mv.to[1] + 0.16) * sq;
        const popScale = stage.phase === 'impact'
          ? this.lerp(0.45, 1.08, this.easeOutBackSoft(stage.localT))
          : 1.0 + 0.04 * Math.sin(stage.localT * Math.PI * 2);

        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(popScale, popScale);
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 12;

        const badgeBg = mv.badge === '!!' ? '#0ea5e9' : (mv.badge === '★' ? '#22c55e' : (mv.badge === '?!' ? '#f59e0b' : '#16a34a'));
        ctx.fillStyle = badgeBg;
        ctx.beginPath();
        ctx.arc(0, 0, 40, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mv.badge, 0, 2);
        ctx.restore();
      }
    }

    ctx.restore();

    // Soft vignette & subtle impact flash in screen space
    const vig = ctx.createRadialGradient(this.w / 2, this.h / 2, 520, this.w / 2, this.h / 2, 1180);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.w, this.h);

    if (this.softFlashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.softFlashAlpha;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.restore();
    }

    if (this.tracks.showPhaseHud && mv) {
      ctx.save();
      ctx.fillStyle = 'rgba(12, 18, 13, 0.72)';
      ctx.beginPath();
      ctx.roundRect(70, 95, this.w - 140, 82, 22);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${this.currentIdx + 1}/${this.moves.length} · ${mv.label}`, 102, 136);

      const beatNum = Math.floor((this.moveElapsed / Math.max(1, scaledDur)) * (isBig ? 4 : 2)) + 1;
      ctx.fillStyle = '#7dd3fc';
      ctx.textAlign = 'right';
      ctx.fillText(`${this.bpm} BPM · BEAT ${beatNum}`, this.w - 102, 136);
      ctx.restore();
    }
  }
}


    } catch (err) {
      try { ctx.restore(); } catch (e) {}
      this.camZoom = 1.0;
      this.camRot = 0;
      this.camX = this.w / 2;
      this.camY = (this.h - 880) / 2 - 20 + 440;
      return;
    }
}
