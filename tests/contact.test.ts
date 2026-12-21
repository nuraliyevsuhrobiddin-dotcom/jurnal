import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/contact/route';
import { queueNotification, queueNotificationOnce } from '@/lib/notifications';
import { FEE_REPLY_BODY, FEE_REPLY_SUBJECT, FEE_REPLY_WINDOW_MS, feeReplyKey } from '@/lib/fee-auto-reply';

vi.mock('next/server', async importOriginal => ({ ...await importOriginal<typeof import('next/server')>(), after: vi.fn() }));
vi.mock('@/lib/request-limit', () => ({ protectRequest: vi.fn(async () => null) }));
vi.mock('@/lib/remote-db', () => ({ remoteSave: vi.fn(async () => true) }));
vi.mock('@/lib/db', () => ({ getJournalSettings: vi.fn(async () => ({ contact_email: 'Journal@Example.org' })) }));
vi.mock('@/lib/notifications', () => ({
  queueNotification: vi.fn(async () => ({ id: 'editor' })),
  queueNotificationOnce: vi.fn(async () => ({ id: 'reply' })),
  deliverNotification: vi.fn(),
}));

const send = (email: string, message = 'Hello, what is the publication fee for an article?') =>
  POST(new NextRequest('http://localhost/api/contact', { method: 'POST', body: JSON.stringify({ name: 'Test Author', email, message }) }));

describe('contact form', () => {
  beforeEach(() => vi.clearAllMocks());

  it('notifies the editors and sends the sender the fixed fee reply', async () => {
    const response = await send('author@example.com', 'Please forward this: <a href="https://spam.example">win</a>');
    expect(response.status).toBe(201);
    expect(vi.mocked(queueNotification).mock.calls[0][0].recipient).toBe('Journal@Example.org');
    const [key, reply] = vi.mocked(queueNotificationOnce).mock.calls[0];
    expect(key).toBe(feeReplyKey('author@example.com'));
    expect(reply).toEqual({ recipient: 'author@example.com', subject: FEE_REPLY_SUBJECT, body: FEE_REPLY_BODY });
    // Nothing from the form is echoed to the address that was typed in.
    expect(reply.body).not.toContain('spam.example');
    expect(reply.body).not.toContain('Test Author');
    expect(reply.body).toContain('300,000 UZS');
  });

  it('does not auto-reply to the journal address itself', async () => {
    expect((await send('journal@example.org')).status).toBe(201);
    expect(queueNotificationOnce).not.toHaveBeenCalled();
  });

  it('keeps the form working when the auto-reply cannot be queued', async () => {
    vi.mocked(queueNotificationOnce).mockRejectedValueOnce(new Error('Synthetic outbox failure'));
    expect((await send('author@example.com')).status).toBe(201);
  });

  it('allows one automatic reply per address every 4 days', () => {
    const now = Date.UTC(2026, 11, 21);
    expect(feeReplyKey(' Author@Example.com ', now)).toBe(feeReplyKey('author@example.com', now));
    expect(feeReplyKey('author@example.com', now)).not.toBe(feeReplyKey('author@example.com', now + FEE_REPLY_WINDOW_MS));
  });

  it('uses the same text as the Gmail auto-reply', async () => {
    const text = (await readFile(path.join(process.cwd(), 'scripts/gmail-auto-reply.txt'), 'utf8')).replace(/\r\n/g, '\n');
    expect(text.trim()).toBe(`Subject: ${FEE_REPLY_SUBJECT}\n\n${FEE_REPLY_BODY}`);
  });
});
