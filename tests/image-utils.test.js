import { describe, expect, it } from 'vitest';
import { blobToDataUrl, dataUrlBytes, dataUrlToBlob } from '../src/lib/image-utils.js';

const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('dataUrlBytes', () => {
  it('computes the decoded byte length', () => {
    expect(dataUrlBytes(PNG_1x1)).toBeGreaterThan(0);
    expect(dataUrlBytes(PNG_1x1)).toBeLessThan(PNG_1x1.length);
  });

  it('returns zero for empty input', () => {
    expect(dataUrlBytes('')).toBe(0);
    expect(dataUrlBytes(null)).toBe(0);
  });
});

describe('data url conversion', () => {
  it('round trips a data url through a blob', async () => {
    const blob = dataUrlToBlob(PNG_1x1);
    expect(blob.type).toBe('image/png');

    const restored = await blobToDataUrl(blob);
    expect(restored.startsWith('data:image/png;base64,')).toBe(true);
    expect(dataUrlBytes(restored)).toBe(blob.size);
  });
});
