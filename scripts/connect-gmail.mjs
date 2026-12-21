import http from 'node:http';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

// Run locally with `node scripts/connect-gmail.mjs`. No secrets are printed.
// `--auto-reply` turns on the Gmail auto-reply (vacation responder) with the text
// from scripts/gmail-auto-reply.txt. It asks for a one-hour token only and stores nothing.
const root = process.cwd();
const envPath = path.join(root, '.env.local');
const credentials = JSON.parse(await readFile(path.join(root, '.data/gmail-client.json'), 'utf8')).web;
const searchConsole = process.argv.includes('--search-console');
const autoReply = process.argv.includes('--auto-reply');
const journalAccount = 'agmjoural.editorial@gmail.com';
const service = searchConsole ? 'Google Search Console' : autoReply ? 'Gmail avtojavob' : 'Gmail';
const authorizationScope = searchConsole ? 'https://www.googleapis.com/auth/webmasters'
  : autoReply ? 'https://www.googleapis.com/auth/gmail.settings.basic' : 'https://www.googleapis.com/auth/gmail.send';
if (!credentials?.client_id || !credentials?.client_secret) throw new Error('Web OAuth client fayli kerak.');
const redirectUri = 'http://localhost:53682/oauth2callback';
const state = randomBytes(32).toString('base64url');
const verifier = randomBytes(32).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');
let exchanging = false;
let completed = false;

function page(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  });
  response.end(`<!doctype html><html lang="uz"><meta charset="utf-8"><title>AGM Journal ${service}</title><style>body{font:18px system-ui;max-width:720px;margin:80px auto;padding:20px;line-height:1.7}a{color:#087f75}</style>${body}</html>`);
}

async function saveSettings(token) {
  let contents = await readFile(envPath, 'utf8');
  for (const [key, value] of Object.entries(searchConsole ? {
    SEARCH_CONSOLE_CLIENT_ID: credentials.client_id, SEARCH_CONSOLE_CLIENT_SECRET: credentials.client_secret,
    SEARCH_CONSOLE_REFRESH_TOKEN: token,
  } : {
    MAIL_PROVIDER: 'gmail', GMAIL_CLIENT_ID: credentials.client_id,
    GMAIL_CLIENT_SECRET: credentials.client_secret, GMAIL_REFRESH_TOKEN: token,
    GMAIL_SENDER: journalAccount,
  })) {
    if (typeof value !== 'string' || /[\r\n]/.test(value)) throw new Error('Invalid setting');
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    contents = pattern.test(contents) ? contents.replace(pattern, () => `${key}=${value}`) : `${contents.trimEnd()}\n${key}=${value}\n`;
  }
  const temporary = `${envPath}.${randomBytes(8).toString('hex')}.tmp`;
  await writeFile(temporary, contents, { mode: 0o600 });
  await rename(temporary, envPath);
}

async function gmailSettings(token, pathname, init = {}) {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/settings/${pathname}`, {
    ...init, signal: AbortSignal.timeout(15000), redirect: 'error',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error(`Gmail settings request failed (${response.status})`);
  return response.json();
}

async function enableAutoReply(token) {
  const { sendAs = [] } = await gmailSettings(token, 'sendAs');
  const primary = sendAs.find(item => item.isPrimary)?.sendAsEmail?.toLowerCase();
  if (primary !== journalAccount) return { wrongAccount: true };
  const text = (await readFile(path.join(root, 'scripts/gmail-auto-reply.txt'), 'utf8')).replace(/\r\n/g, '\n');
  const match = /^Subject: (.+)\n\n([\s\S]+)$/.exec(text);
  if (!match) throw new Error('scripts/gmail-auto-reply.txt must start with "Subject: ..." and a blank line');
  const previous = await gmailSettings(token, 'vacation');
  await gmailSettings(token, 'vacation', {
    method: 'PUT',
    body: JSON.stringify({ enableAutoReply: true, responseSubject: match[1].trim(), responseBodyPlainText: match[2].trim(), restrictToContacts: false, restrictToDomain: false }),
  });
  const current = await gmailSettings(token, 'vacation');
  if (!current.enableAutoReply) throw new Error('Gmail auto-reply was not confirmed');
  const state = item => JSON.stringify({ enabled: Boolean(item.enableAutoReply), contactsOnly: Boolean(item.restrictToContacts), domainOnly: Boolean(item.restrictToDomain), start: item.startTime ? new Date(Number(item.startTime)).toISOString() : null, end: item.endTime ? new Date(Number(item.endTime)).toISOString() : null });
  console.log(`Auto-reply before: ${state(previous)}; after: ${state(current)}`);
  return { replacedPrevious: Boolean(previous.enableAutoReply) };
}

const server = http.createServer(async (request, response) => {
  try {
    if (!['localhost:53682', '127.0.0.1:53682'].includes(request.headers.host)) return page(response, 403, '<p>Invalid host.</p>');
    if (request.method !== 'GET') return page(response, 405, '<p>Method not allowed.</p>');
    const url = new URL(request.url, 'http://localhost:53682');
    if (url.pathname === '/' && autoReply) return page(response, 200, `<h1>AGM Journal: Gmail avtojavobini yoqish</h1><p>Quyidagi havolani bosing, <b>${journalAccount}</b> hisobini tanlang va ruxsat bering. Google “tasdiqlanmagan ilova” deb ogohlantirsa: <b>Advanced</b> → <b>Go to …</b>.</p><p>Bu ruxsat faqat Gmail avtojavobini yoqish uchun bir soatga beriladi va hech qayerga saqlanmaydi. Sayt xat yuborishda foydalanadigan ulanish o‘zgarmaydi.</p><p><a href="/start">Google hisobini tanlash</a></p>`);
    if (url.pathname === '/') return page(response, 200, `<h1>AGM Journal ${service} ulanishi</h1><p>Google Cloud OAuth client sozlamasidagi <b>Authorized redirect URIs</b> ro‘yxatiga quyidagini qo‘shing:</p><pre>http://localhost:53682/oauth2callback</pre><p>Testing rejimida <b>Audience → Test users</b> bo‘limiga <b>${journalAccount}</b> ni qo‘shing.</p>${searchConsole ? '<p>Google Cloud loyihasida Search Console API yoqilgan bo‘lsin. Bu ulanish sitemap yuborish va indeks holatini o‘qish uchun; Gmail sozlamalari saqlanadi.</p>' : ''}<p>So‘ng <a href="/start">Google hisobini ulash</a> havolasini bosing va jurnal hisobini tanlang.</p>`);
    if (url.pathname === '/start') {
      if (completed || exchanging) return page(response, 409, '<p>Ulanish allaqachon bajarilmoqda yoki tugagan.</p>');
      const authorization = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authorization.search = new URLSearchParams({
        client_id: credentials.client_id, redirect_uri: redirectUri, response_type: 'code',
        scope: authorizationScope, access_type: autoReply ? 'online' : 'offline',
        prompt: 'consent', login_hint: journalAccount, state,
        code_challenge: challenge, code_challenge_method: 'S256',
      }).toString();
      response.writeHead(302, { Location: authorization.toString(), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
      return response.end();
    }
    if (url.pathname !== '/oauth2callback') return page(response, 404, '<p>Not found.</p>');
    const received = Buffer.from(url.searchParams.get('state') || '');
    const expected = Buffer.from(state);
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) return page(response, 400, '<p>Ulanish sessiyasi mos emas. Bosh sahifadan qayta boshlang.</p>');
    if (url.searchParams.has('error')) return page(response, 400, '<p>Google ruxsat bermadi. Google Cloud Audience va test foydalanuvchisini tekshiring.</p>');
    const code = url.searchParams.get('code');
    if (!code || exchanging || completed) return page(response, 409, '<p>Bu ulanish so‘rovi ishlatilgan yoki kod yetishmayapti.</p>');
    exchanging = true;
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(15000), redirect: 'error',
      body: new URLSearchParams({ client_id: credentials.client_id, client_secret: credentials.client_secret, code, code_verifier: verifier, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
    });
    if (!tokenResponse.ok) throw new Error('Google token exchange failed');
    const payload = await tokenResponse.json();
    if (!String(payload.scope || '').split(' ').includes(authorizationScope)) throw new Error('Required Google permission missing');
    if (autoReply) {
      if (typeof payload.access_token !== 'string' || !payload.access_token) throw new Error('Access token missing');
      const result = await enableAutoReply(payload.access_token);
      if (result.wrongAccount) {
        exchanging = false;
        console.log(`Another Google account was chosen; nothing was changed. Choose ${journalAccount}.`);
        return page(response, 400, `<p>Boshqa Google hisobi tanlandi, hech narsa o‘zgartirilmadi. <a href="/start">Qayta urinib</a>, <b>${journalAccount}</b> ni tanlang.</p>`);
      }
      completed = true;
      page(response, 200, `<h1>Gmail avtojavobi yoqildi</h1><p><b>${journalAccount}</b> ga yozgan har bir odamga inglizcha javob avtomatik boradi (Gmail bir odamga ko‘pi bilan 4 kunda bir marta javob beradi). O‘chirish: Gmail → Settings → General → Vacation responder → off.</p><p>Bu oynani yopishingiz mumkin.</p>`);
      console.log(`Gmail auto-reply enabled for ${journalAccount}${result.replacedPrevious ? ' (an earlier auto-reply text was replaced)' : ''}. No token was stored.`);
      server.close();
      clearTimeout(expiry);
      return;
    }
    if (typeof payload.refresh_token !== 'string' || !payload.refresh_token) throw new Error('Refresh token missing');
    await saveSettings(payload.refresh_token);
    completed = true;
    page(response, 200, `<h1>${service} ulandi</h1><p>Kalitlar .env.local fayliga saqlandi. Bu oynani yopishingiz mumkin.</p><p>Sayt ishlayotgan bo‘lsa, yangi sozlamalar uchun uni qayta ishga tushiring.</p>`);
    console.log(`${service} connected. Credentials saved to .env.local; no email was sent and no sitemap was submitted.`);
    server.close();
    clearTimeout(expiry);
  } catch (error) {
    exchanging = false;
    // Auto-reply errors carry only HTTP status codes, never tokens.
    console.error(`${service} setup failed${autoReply && error instanceof Error ? ` (${error.message})` : ''}. No credentials or authorization codes were logged.`);
    page(response, 502, '<p>Google ulanishini yakunlab bo‘lmadi. Bosh sahifadan qayta boshlang.</p>');
  }
});
server.on('error', () => { console.error('Local setup server could not start on port 53682.'); process.exitCode = 1; });
const expiry = setTimeout(() => { console.log(`${service} setup session expired. Run the script again to continue.`); server.close(); }, 30 * 60 * 1000);
expiry.unref();
server.listen(53682, '127.0.0.1', () => console.log(`${service} setup: http://localhost:53682 (expires in 30 minutes)`));
