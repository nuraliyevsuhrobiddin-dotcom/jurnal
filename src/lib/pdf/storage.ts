import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { createServerClient } from '@/lib/supabase/server';
import { journalStore } from '@/lib/data-store';

function filename(id: string) {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error('Invalid article ID');
  return `${id}.pdf`;
}

export async function saveArticlePdf(id: string, bytes: Uint8Array) {
  filename(id);
  const client = createServerClient();
  if (client) {
    const immutableName = `${id}/${randomUUID()}.pdf`;
    const { error } = await client.storage.from('journal-pdfs').upload(immutableName, bytes, { contentType: 'application/pdf', upsert: false });
    if (error) throw new Error(error.message);
    return immutableName;
  }
  const directory = path.join(process.env.JOURNAL_DATA_DIR || path.join(process.cwd(), '.data'), 'articles');
  const relativePath = `${id}/${randomUUID()}.pdf`;
  await mkdir(path.join(directory, id), { recursive: true });
  const destination = path.join(directory, relativePath);
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try { await writeFile(temporary, bytes); await rename(temporary, destination); }
  catch (cause) { await unlink(temporary).catch(() => {}); throw cause; }
  return relativePath;
}

export async function removeArticlePdf(id: string, storedPath?: string) {
  const name = storedPath || filename(id);
  if (!/^(?:[a-zA-Z0-9-]+\/)?[a-zA-Z0-9-]+\.pdf$/.test(name)) throw new Error('Invalid publication PDF path');
  const client = createServerClient();
  if (client) { const { error } = await client.storage.from('journal-pdfs').remove([name]); if (error) throw new Error(error.message); return; }
  try { await unlink(path.join(process.env.JOURNAL_DATA_DIR || path.join(process.cwd(), '.data'), 'articles', name)); }
  catch (cause) { if ((cause as NodeJS.ErrnoException).code !== 'ENOENT') throw cause; }
}

export async function readArticlePdf(id: string): Promise<Uint8Array | null> {
  const name = filename(id);
  const client = createServerClient();
  if (client) {
    const article = await client.from('articles').select('pdf_storage_path').eq('id', id).maybeSingle();
    if (article.error) throw new Error(article.error.message);
    const location = article.data?.pdf_storage_path || name;
    if (!/^(?:[a-zA-Z0-9-]+\/)?[a-zA-Z0-9-]+\.pdf$/.test(location)) throw new Error('Invalid publication PDF path');
    const { data, error } = await client.storage.from('journal-pdfs').download(location);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  }
  try {
    journalStore.refresh();
    const location = journalStore.articles.find(article => article.id === id)?.pdf_storage_path || name;
    if (!/^(?:[a-zA-Z0-9-]+\/)?[a-zA-Z0-9-]+\.pdf$/.test(location)) throw new Error('Invalid publication PDF path');
    return await readFile(path.join(process.env.JOURNAL_DATA_DIR || path.join(process.cwd(), '.data'), 'articles', location));
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw cause;
  }
}

// Delivery copies: PDFs rebuilt on download for older publications, kept so
// every server instance does not typeset the same article again. They are
// derived data, never a version of record, and are left out of backups.
const deliveryPattern = /(?:^|\/)delivery-[a-f0-9]{64}\.pdf$/;
export const isDeliveryPdfPath = (name: string) => deliveryPattern.test(name);
function deliveryName(id: string, key: string) {
  filename(id);
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid delivery cache key');
  return `${id}/delivery-${key}.pdf`;
}

/** Hosted storage only; the local single-process fallback keeps its memory cache. */
export async function readDeliveryPdf(id: string, key: string): Promise<Uint8Array | null> {
  const name = deliveryName(id, key);
  const client = createServerClient();
  if (!client) return null;
  const { data, error } = await client.storage.from('journal-pdfs').download(name);
  return error || !data ? null : new Uint8Array(await data.arrayBuffer());
}

/** Store the current delivery copy and drop the article's outdated ones. */
export async function saveDeliveryPdf(id: string, key: string, bytes: Uint8Array) {
  const name = deliveryName(id, key);
  const client = createServerClient();
  if (!client) return;
  const bucket = client.storage.from('journal-pdfs');
  const { error } = await bucket.upload(name, bytes, { contentType: 'application/pdf', upsert: true });
  if (error) throw new Error(error.message);
  const { data: entries, error: listError } = await bucket.list(id, { limit: 100, search: 'delivery-' });
  if (listError || !entries) return;
  const outdated = entries.map(entry => `${id}/${entry.name}`).filter(object => object !== name && isDeliveryPdfPath(object));
  if (outdated.length) await bucket.remove(outdated);
}
