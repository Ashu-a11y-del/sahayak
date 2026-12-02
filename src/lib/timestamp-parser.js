const TIMESTAMP_PATTERN = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/;
const BRACKET_TIMESTAMP_PATTERN = /\[(\d{1,2}:(?:\d{1,2}:)?\d{2})\]/g;

export function parseTimestamp(text) {
  if (typeof text === 'number' && Number.isFinite(text)) {
    return Math.max(0, Math.floor(text));
  }

  const value = String(text ?? '').trim();
  if (!value) return null;

  if (/^\d+$/.test(value)) {
    return parseInt(value, 10);
  }

  const match = value.match(TIMESTAMP_PATTERN);
  if (!match) return null;

  const [, hours, minutes, seconds] = match;
  if (hours === undefined) {
    return parseInt(minutes, 10) * 60 + parseInt(seconds, 10);
  }
  return parseInt(hours, 10) * 3600 + parseInt(minutes, 10) * 60 + parseInt(seconds, 10);
}

export function formatTimestamp(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function buildYouTubeChapterUrl(videoId, totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  return `https://www.youtube.com/watch?v=${videoId}&t=${seconds}`;
}

export function parseChaptersFromText(text) {
  const chapters = [];
  const source = String(text ?? '');
  let match;

  BRACKET_TIMESTAMP_PATTERN.lastIndex = 0;
  while ((match = BRACKET_TIMESTAMP_PATTERN.exec(source)) !== null) {
    const seconds = parseTimestamp(match[1]);
    if (seconds === null) continue;

    const rest = source.slice(match.index + match[0].length);
    const titleMatch = rest.match(/^\s*[-:|]?\s*([^\n[]+)/);
    chapters.push({
      timestamp: seconds,
      label: formatTimestamp(seconds),
      title: titleMatch ? titleMatch[1].trim().slice(0, 120) : ''
    });
  }

  return chapters;
}
