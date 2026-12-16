const PIECE_IMGS = {};
const PIECE_CODES = ['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP'];

(function preloadPieces() {
  if (typeof Image === 'undefined') return;
  PIECE_CODES.forEach(code => {
    const img = new Image();
    img.onload = () => { PIECE_IMGS[code] = img; };
    img.src = `pieces/${code}.svg`;
  });
})();

function drawCartoonPiece(ctx, code, x, y, size, opts = {}) {
  if (!code) return;
  const scale = opts.scale || 1;
  const rot = opts.rot || 0;
  const alpha = opts.alpha !== undefined ? opts.alpha : 1;

  if (PIECE_IMGS[code]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 5;
    const drawSize = size * 0.96;
    ctx.drawImage(PIECE_IMGS[code], -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();
    return;
  }

  const isWhite = code[0] === 'w';
  const type = code[1];
  const fill = isWhite ? '#ffffff' : '#26292e';
  const accent = isWhite ? '#e2e8d8' : '#3b4048';
  const stroke = isWhite ? '#1c2019' : '#0f1114';

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const s = (size / 100) * scale;
  ctx.scale(s, s);
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 5.5;
  ctx.strokeStyle = stroke;

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-34, 24, 68, 13, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = fill;
  if (type === 'P') {
    ctx.beginPath();
    ctx.moveTo(-22, 24);
    ctx.quadraticCurveTo(-14, 4, -9, -6);
    ctx.lineTo(9, -6);
    ctx.quadraticCurveTo(14, 4, 22, 24);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -19, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (type === 'R') {
    ctx.beginPath();
    ctx.moveTo(-22, 24); ctx.lineTo(-18, -14); ctx.lineTo(18, -14); ctx.lineTo(22, 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.rect(-24, -29, 48, 15); ctx.fill(); ctx.stroke();
  } else if (type === 'N') {
    ctx.beginPath();
    ctx.moveTo(-22, 24); ctx.lineTo(-18, 4);
    ctx.quadraticCurveTo(-24, -14, -12, -28);
    ctx.quadraticCurveTo(16, -34, 22, -14);
    ctx.quadraticCurveTo(25, -2, 12, 8); ctx.lineTo(20, 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (type === 'B') {
    ctx.beginPath();
    ctx.moveTo(-22, 24); ctx.quadraticCurveTo(-18, 2, 0, -38); ctx.quadraticCurveTo(18, 2, 22, 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -40, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (type === 'Q') {
    ctx.beginPath();
    ctx.moveTo(-24, 24); ctx.lineTo(-30, -18); ctx.lineTo(-15, -4);
    ctx.lineTo(-8, -24); ctx.lineTo(0, -6); ctx.lineTo(8, -24);
    ctx.lineTo(15, -4); ctx.lineTo(30, -18); ctx.lineTo(24, 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (type === 'K') {
    ctx.beginPath();
    ctx.moveTo(-23, 24); ctx.lineTo(-20, -14);
    ctx.quadraticCurveTo(0, -22, 20, -14); ctx.lineTo(23, 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  ctx.restore();
}
