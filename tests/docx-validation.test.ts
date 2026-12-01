import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { isDocxArchive } from '@/lib/docx-validation';

async function wordArchive(document: string) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file('word/document.xml', document);
  return Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}

/** Understate an entry's size in both ZIP headers, as a decompression bomb does. */
function forgeSize(archive: Buffer, name: string, size: number) {
  const forged = Buffer.from(archive);
  for (let at = 0; at < forged.length - 46; at++) {
    if (forged.readUInt32LE(at) !== 0x02014b50) continue;
    const nameSize = forged.readUInt16LE(at + 28);
    if (forged.subarray(at + 46, at + 46 + nameSize).toString('utf8') !== name) continue;
    forged.writeUInt32LE(size, at + 24);
    forged.writeUInt32LE(size, forged.readUInt32LE(at + 42) + 22);
  }
  return forged;
}

describe('Word archive inspection', () => {
  it('accepts an ordinary document', async () => {
    expect(isDocxArchive(await wordArchive('<w:document>Research</w:document>'))).toBe(true);
  });

  it('rejects an entry that inflates beyond its declared size', async () => {
    const archive = await wordArchive(`<w:document>${'0'.repeat(4 * 1024 * 1024)}</w:document>`);
    expect(isDocxArchive(archive)).toBe(true);
    expect(isDocxArchive(forgeSize(archive, 'word/document.xml', 1024))).toBe(false);
  });

  it('rejects an entry whose declared size overstates its data', async () => {
    const archive = await wordArchive('<w:document>Research</w:document>');
    expect(isDocxArchive(forgeSize(archive, 'word/document.xml', 4096))).toBe(false);
  });
});
