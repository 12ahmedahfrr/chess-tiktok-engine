function pickSupportedVideoMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  var candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/webm',
    'video/mp4'
  ];
  for (var i = 0; i < candidates.length; i++) {
    var t = candidates[i];
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t)) {
      return t;
    }
  }
  return '';
}

function boardFromChess(game) {
  return game.board().map(function(row) {
    return row.map(function(cell) {
      return cell ? (cell.color + cell.type.toUpperCase()) : null;
    });
  });
}

function sqToRC(sq) {
  if (!sq || sq.length < 2) return [4, 6];
  return [sq.charCodeAt(0) - 97, 8 - parseInt(sq[1], 10)];
}

function detectExplicitBadge(token) {
  if (!token) return null;
  if (/!!/.test(token)) return '!!';
  if (/\?!|\?\?/.test(token)) return '?!';
  if (/★/.test(token)) return '★';
  if (/(^|[^!])!(?!!)/.test(token)) return '!';
  return null;
}

function buildMontage(inputText, customGlow, overrides) {
  var opts = overrides || {};
  var raw = String(inputText || '').trim();
  var fallback = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Bxf7+!! Kxf7 5. Nxe5+ Nxe5 6. Qh5+';
  var source = raw || fallback;

  var game = typeof Chess !== 'undefined' ? new Chess() : null;
  if (!game) return [];

  var lines = source.split(/\r?\n/).map(function(l) { return l.trim(); }).filter(Boolean);
  var tokens = [];

  if (lines.length && /^[rnbqkRNBQK1-8]+\/[rnbqkRNBQK1-8]+/.test(lines[0])) {
    game.load(lines[0]);
    var rest = lines.slice(1).join(' ');
    tokens = rest.replace(/\d+\.+/g, ' ').split(/[\s,]+/).filter(Boolean);
  } else {
    var cleaned = source
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\d+\.+/g, ' ')
      .replace(/(1-0|0-1|1\/2-1\/2|\*)/g, ' ');
    tokens = cleaned.split(/[\s,]+/).filter(Boolean);
  }

  var bpm = Math.min(220, Math.max(60, Number(opts.bpm) || 128));
  var beatMs = 60000 / bpm;

  var played = [];
  for (var i = 0; i < tokens.length; i++) {
    var rawTok = tokens[i];
    var cleanSan = rawTok
      .replace(/^\d+\.+/, '')
      .replace(/0-0-0/g, 'O-O-O')
      .replace(/0-0/g, 'O-O')
      .replace(/[!?★]+$/g, '');
    var snapshotBefore = boardFromChess(game);
    var mv = game.move(cleanSan, { sloppy: true });
    if (!mv) continue;

    played.push({
      rawTok: rawTok,
      mv: mv,
      snapshotBefore: snapshotBefore,
      inCheck: game.in_check(),
      inMate: game.in_checkmate()
    });
  }

  if (!played.length) {
    return [{
      index: 0,
      label: 'Start',
      board: boardFromChess(game),
      from: [4, 6],
      to: [4, 4],
      piece: 'wP',
      captured: null,
      isCheck: false,
      isMate: false,
      badge: opts[0] || null,
      glow: customGlow || '#81b64c',
      dur: Math.round(beatMs)
    }];
  }

  return played.map(function(item, idx) {
    var from = sqToRC(item.mv.from);
    var to = sqToRC(item.mv.to);
    var piece = item.mv.color + item.mv.piece.toUpperCase();
    var capturedColor = item.mv.color === 'w' ? 'b' : 'w';
    var captured = item.mv.captured ? (capturedColor + item.mv.captured.toUpperCase()) : null;
    var explicitBadge = detectExplicitBadge(item.rawTok);
    var badge = opts[idx] !== undefined ? (opts[idx] || null) : explicitBadge;
    var glow = customGlow || (item.inMate || item.inCheck ? '#e02828' : (captured ? '#f6f669' : '#81b64c'));

    var isClimax = Boolean(item.inMate || badge === '!!' || badge === '!');
    var isAction = Boolean(item.inCheck || captured || badge === '?!');
    var mult = isClimax ? 1.5 : (isAction ? 1.15 : 0.92);
    var dur = Math.max(420, Math.min(1850, Math.round(beatMs * mult)));

    return {
      index: idx,
      label: item.rawTok,
      board: item.snapshotBefore,
      from: from,
      to: to,
      piece: piece,
      captured: captured,
      isCheck: item.inCheck,
      isMate: item.inMate,
      badge: badge,
      glow: glow,
      dur: dur
    };
  });
}
