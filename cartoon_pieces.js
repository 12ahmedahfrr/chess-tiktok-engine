const PIECE_CACHE = {};
const PIECE_CODES = ['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP'];

(function preloadCburnettSvg() {
  if (typeof Image === 'undefined') return;
  for (let i = 0; i < PIECE_CODES.length; i++) {
    const code = PIECE_CODES[i];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    // Try local pieces/<code/>.svg first if present, fallback to lichess cburnett SVG
    img.src = 'pieces/' + code + '.svg';
    img.onload = function() {
      PIECE_CACHE[code] = img;
    };
    img.onerror = function() {
      const remote = new Image();
      remote.crossOrigin = 'anonymous';
      remote.src = 'https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett/' + code + '.svg';
      remote.onload = function() {
        PIECE_CACHE[code] = remote;
      };
    };
  }
})();

function drawCburnettFallbackPiece(ctx, code, size) {
  const isWhite = code && code[0] === 'w';
  const type = code && code[1] ? code[1].toUpperCase() : 'P';
  const fillMain = isWhite ? '#ffffff' : '#262421';
  const fillAccent = isWhite ? '#e6e9ef' : '#3d3935';
  const strokeCol = isWhite ? '#18181b' : '#ffffff';
  const s = size * 0.42;

  ctx.lineWidth = Math.max(2.2, size * 0.036);
  ctx.strokeStyle = strokeCol;
  ctx.fillStyle = fillMain;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Common pedestal base for all pieces
  const drawBase = () => {
    ctx.beginPath();
    ctx.moveTo(-s * 0.72, s * 0.78);
    ctx.lineTo(s * 0.72, s * 0.78);
    ctx.lineTo(s * 0.56, s * 0.52);
    ctx.lineTo(-s * 0.56, s * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  if (type === 'P') {
    ctx.beginPath();
    ctx.arc(0, -s * 0.24, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-s * 0.32, s * 0.52);
    ctx.quadraticCurveTo(-s * 0.28, s * 0.12, 0, s * 0.12);
    ctx.quadraticCurveTo(s * 0.28, s * 0.12, s * 0.32, s * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawBase();
    return;
  }

  if (type === 'R') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.46, s * 0.52);
    ctx.lineTo(-s * 0.38, -s * 0.35);
    ctx.lineTo(s * 0.38, -s * 0.35);
    ctx.lineTo(s * 0.46, s * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Battlements at top
    ctx.fillStyle = fillAccent;
    ctx.beginPath();
    ctx.rect(-s * 0.48, -s * 0.65, s * 0.96, s * 0.30);
    ctx.fill();
    ctx.stroke();
    drawBase();
    return;
  }

  if (type === 'N') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.42, s * 0.52);
    ctx.quadraticCurveTo(-s * 0.52, -s * 0.15, -s * 0.12, -s * 0.68);
    ctx.lineTo(s * 0.04, -s * 0.52);
    ctx.lineTo(s * 0.48, -s * 0.32);
    ctx.lineTo(s * 0.34, -s * 0.04);
    ctx.lineTo(s * 0.14, -s * 0.02);
    ctx.quadraticCurveTo(s * 0.36, s * 0.22, s * 0.44, s * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Eye
    ctx.fillStyle = strokeCol;
    ctx.beginPath();
    ctx.arc(s * 0.08, -s * 0.34, Math.max(2, s * 0.07), 0, Math.PI * 2);
    ctx.fill();
    drawBase();
    return;
  }

  if (type === 'B') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.36, s * 0.52);
    ctx.quadraticCurveTo(-s * 0.48, s * 0.05, 0, -s * 0.56);
    ctx.quadraticCurveTo(s * 0.48, s * 0.05, s * 0.36, s * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mitre finial
    ctx.beginPath();
    ctx.arc(0, -s * 0.68, s * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cross slash detail
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, -s * 0.12);
    ctx.lineTo(s * 0.14, s * 0.14);
    ctx.stroke();
    drawBase();
    return;
  }

  if (type === 'Q') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.44, s * 0.52);
    ctx.lineTo(-s * 0.66, -s * 0.38);
    ctx.lineTo(-s * 0.30, -s * 0.04);
    ctx.lineTo(0, -s * 0.56);
    ctx.lineTo(s * 0.30, -s * 0.04);
    ctx.lineTo(s * 0.66, -s * 0.38);
    ctx.lineTo(s * 0.44, s * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown jewels
    const tips = [[-s * 0.66, -s * 0.48], [0, -s * 0.66], [s * 0.66, -s * 0.48]];
    for (let i = 0; i < tips.length; i++) {
      ctx.beginPath();
      ctx.arc(tips[i][0], tips[i][1], s * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    drawBase();
    return;
  }

  // King ('K')
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, s * 0.52);
  ctx.quadraticCurveTo(-s * 0.55, s * 0.02, -s * 0.32, -s * 0.36);
  ctx.lineTo(s * 0.32, -s * 0.36);
  ctx.quadraticCurveTo(s * 0.55, s * 0.02, s * 0.42, s * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cross on king's crown
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.36);
  ctx.lineTo(0, -s * 0.80);
  ctx.moveTo(-s * 0.22, -s * 0.62);
  ctx.lineTo(s * 0.22, -s * 0.62);
  ctx.stroke();
  drawBase();
}

function drawCartoonPiece(ctx, code, x, y, size, opts = {}) {
  if (!ctx || !code) return;
  const scale = opts.scale !== undefined ? opts.scale : 1;
  const rot = opts.rot !== undefined ? opts.rot : 0;
  const alpha = opts.alpha !== undefined ? opts.alpha : 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);

  // Soft contact shadow under piece
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.35, size * 0.30, size * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const img = PIECE_CACHE[code];
  if (img && img.complete && img.naturalWidth > 0) {
    const drawSize = size * 0.88;
    ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();
    return;
  }

  drawCburnettFallbackPiece(ctx, code, size);
  ctx.restore();
}
