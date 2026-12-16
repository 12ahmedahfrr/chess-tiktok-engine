
function pickSupportedVideoMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/webm',
    'video/mp4'
  ];
  for (const t of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t)) {
      return t;
    }
  }
  return '';
}

function boardFromChess(game) {
  return game.board().map(row =>
    row.map(cell => (cell ? cell.color + cell.type.toUpperCase() : null))
  );
}

function sqToRC(sq) {
  return [sq.charCodeAt(0) - 97, 8 - parseInt(sq[1], 10)];
}

function detectExplicitBadge(token) {
  if (/!!/.test(token)) return '!!';
  if (/\?!|\?\?/.test(token)) return '?!';
  if (/★/.test(token)) return '★';
  if (/(^|[^!])!(?!!)/.test(token)) return '!';
  return null;
}

function buildMontage(inputText, customGlow, overrides = {}) {
  const raw = (inputText || '').trim();
  const fallback = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Bxf7+!! Kxf7 5. Nxe5+ Nxe5 6. Qh5+';
  const source = raw || fallback;

  const game = new Chess();
  let startFen = null;
  let tokens = [];

  // 1) Check if input starts with a FEN line
  const lines = source.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length && /^[rnbqkRNBQK1-8]+\/[rnbqkRNBQK1-8]+/.test(lines[0])) {
    startFen = lines[0];
    game.load(startFen);
    const rest = lines.slice(1).join(' ');
    tokens = rest.replace(/\d+\.+/g, ' ').split(/[\s,]+/).filter(Boolean);
  } else {
    // 2) Extract clean move tokens (preserving user annotations like !! or ?!)
    const cleaned = source
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\d+\.+/g, ' ')
      .replace(/(1-0|0-1|1\/2-1\/2|\*)/g, ' ');
    tokens = cleaned.split(/[\s,]+/).filter(Boolean);
  }

  // If no moves provided (FEN only), return static snapshot step
  if (!tokens.length) {
    return [{
      index: 0,
      label: 'Position',
      board: boardFromChess(game),
      from: [4, 6],
      to: [4, 6],
      piece: null,
      captured: null,
      badge: overrides[0] || null,
      glow: customGlow || '#81b64c',
      dur: (() => {
        const isClimax = Boolean(item.inMate || badge === '!!' || badge === '!');
        const isAction = Boolean(item.inCheck || captured || badge === '?!');
        const mult = isClimax ? 1.5 : (isAction ? 1.15 : 0.9);
        return Math.max(420, Math.min(1850, Math.round(beatMs * mult)));
      })()
        ? Math.round(beatMs * 2)
        : (item.inCheck || captured || badge === '!' || badge === '?!')
          ? Math.round(beatMs * 1.5)
          : Math.round(beatMs * 1)
    }];
  }

  // Play all moves legally, keeping the last 6 climax moves if PGN is long
  const played = [];
  for (let i = 0; i < tokens.length; i++) {
    const rawTok = tokens[i];
    const cleanSan = rawTok
      .replace(/^\d+\.+/, '')
      .replace(/0-0-0/g, 'O-O-O')
      .replace(/0-0/g, 'O-O')
      .replace(/[!?★]+$/g, '');
    const snapshotBefore = boardFromChess(game);
    let mv = game.move(cleanSan, { sloppy: true });
    if (!mv) continue;

    played.push({
      rawTok,
      mv,
      snapshotBefore,
      inCheck: game.in_check(),
      inMate: game.in_checkmate()
    });
  }

  const slice = played;
  const totalBudget = 13500;
  const bpm = Math.min(220, Math.max(60, Number(overrides.bpm) || 128));
  const beatMs = 60000 / bpm;
  const baseBeatDur = Math.max(650, Math.min(1600, Math.round(beatMs)));

  return slice.map((item, idx) => {
    const from = sqToRC(item.mv.from);
    const to = sqToRC(item.mv.to);
    const piece = item.mv.color + item.mv.piece.toUpperCase();
    const capturedColor = item.mv.color === 'w' ? 'b' : 'w';
    const captured = item.mv.captured ? capturedColor + item.mv.captured.toUpperCase() : null;
    const explicitBadge = detectExplicitBadge(item.rawTok);
    const badge = overrides[idx] !== undefined ? (overrides[idx] || null) : explicitBadge;
    const glow = customGlow || (item.inMate || item.inCheck ? '#e02828' : (captured ? '#f6f669' : '#81b64c'));

    return {
      index: idx,
      label: item.rawTok,
      board: item.snapshotBefore,
      from,
      to,
      piece,
      captured,
      isCheck: item.inCheck,
      isMate: item.inMate,
      badge,
      glow,
      dur: (item.inMate || badge === '!!')
        ? Math.round(baseBeatDur * 1.5)
        : (item.inCheck || captured || badge === '!' || badge === '?!')
          ? Math.round(baseBeatDur * 1.15)
          : baseBeatDur
    };
  });

