const GROUNDED_MARKER = 'GROUNDED';
const NOT_GROUNDED_MARKER = 'NOT_GROUNDED';

export function matchGroundedMarker(line) {
  const value = String(line ?? '').trim().toUpperCase();
  if (!value) return null;

  if (value === GROUNDED_MARKER || value.startsWith(`${GROUNDED_MARKER}:`) || value.startsWith(`${GROUNDED_MARKER} `)) {
    return 'grounded';
  }
  if (
    value === NOT_GROUNDED_MARKER ||
    value.startsWith(`${NOT_GROUNDED_MARKER}:`) ||
    value.startsWith(`${NOT_GROUNDED_MARKER} `)
  ) {
    return 'not_grounded';
  }
  return null;
}

/**
 * Buffers the first line of a streamed reply so the GROUNDED / NOT_GROUNDED
 * marker never reaches the user, then forwards the remaining text.
 */
export function createGroundedStreamParser(options = {}) {
  const maxBufferedChars = options.maxBufferedChars ?? 200;

  let buffer = '';
  let grounded = true;
  let resolved = false;

  function resolveMarker() {
    if (resolved) return;

    const newlineIndex = buffer.indexOf('\n');
    if (newlineIndex === -1) {
      if (buffer.length < maxBufferedChars) return;

      const markerMatch = /^(NOT_GROUNDED|GROUNDED)\b\s*:?\s*/i.exec(buffer);
      if (markerMatch) {
        grounded = markerMatch[1].toUpperCase() === GROUNDED_MARKER;
        buffer = buffer.slice(markerMatch[0].length);
      }
      resolved = true;
      return;
    }

    const firstLine = buffer.slice(0, newlineIndex);
    const marker = matchGroundedMarker(firstLine);
    if (marker) {
      grounded = marker === 'grounded';
      buffer = buffer.slice(newlineIndex + 1);
    }
    resolved = true;
  }

  return {
    push(chunk) {
      buffer += String(chunk ?? '');
      resolveMarker();

      if (!resolved) {
        return { text: '', grounded };
      }

      const text = buffer;
      buffer = '';
      return { text, grounded };
    },

    flush() {
      resolveMarker();
      const text = buffer;
      buffer = '';
      return { text, grounded };
    },

    get grounded() {
      return grounded;
    },

    get pending() {
      return buffer;
    }
  };
}
