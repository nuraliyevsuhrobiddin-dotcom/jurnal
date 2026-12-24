import { MAX_UPLOAD_BYTES, MAX_UPLOAD_BODY_BYTES } from '@/lib/upload-limits';
import { after, NextRequest, NextResponse } from 'next/server';
import { deliverNotification, queueNotification } from '@/lib/notifications';
import { BodyLimitError } from '@/lib/bounded-body';
import { readUploadForm, UploadFormError } from '@/lib/upload-form';
import { protectRequest } from '@/lib/request-limit';
import { PDFDocument } from 'pdf-lib';
import { createArticle } from '@/lib/db';
import { manuscriptSubmissionSchema } from '@/lib/submission-validation';
import { removeManuscript, saveManuscript } from '@/lib/manuscript-storage';
import { POLICY_VERSION } from '@/types/policies';
import { isDocxArchive } from '@/lib/docx-validation';
import { orcidProofCookie, readOrcidProof } from '@/lib/orcid-auth';
import mammoth from 'mammoth';
import { submissionTranslator } from '@/lib/submission-copy';
import { trackingUrl } from '@/lib/submission-tracking';
import { manuscriptStandard } from '@/lib/manuscript-standard';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  const limited = await protectRequest(request, 'submission-upload', 10);
  if (limited) return limited;
  const size = Number(request.headers.get('content-length') || 0);
  if (size > MAX_UPLOAD_BODY_BYTES) return NextResponse.json({ error: 'File exceeds 4 MB limit' }, { status: 413 });
  try {
    const form = await readUploadForm(request);
    let coauthors: unknown = [];
    try { coauthors = JSON.parse(String(form.get('coauthors') || '[]')); }
    catch { return NextResponse.json({ error: 'Invalid coauthor details.' }, { status: 400 }); }
    const result = manuscriptSubmissionSchema.safeParse({ ...Object.fromEntries(form.entries()), coauthors });
    if (!result.success) return NextResponse.json({ error: 'Please complete the required metadata and declarations.', details: result.error.flatten() }, { status: 400 });
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: 'Upload a PDF or DOCX manuscript up to 4 MB.' }, { status: 400 });
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (extension !== 'pdf' && extension !== 'docx') return NextResponse.json({ error: 'Only PDF and DOCX files are accepted.' }, { status: 400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (extension === 'pdf') {
      if (Buffer.from(bytes.slice(0, 5)).toString() !== '%PDF-') return NextResponse.json({ error: 'The file is not a PDF.' }, { status: 400 });
      try { await PDFDocument.load(bytes); } catch { return NextResponse.json({ error: 'Upload a readable PDF without password protection.' }, { status: 400 }); }
    } else if (!isDocxArchive(bytes)) return NextResponse.json({ error: 'The DOCX file is not a valid unencrypted Word document within the size limits.' }, { status: 400 });
    if (extension === 'docx') {
      try {
        const text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
        if (/\{\{[A-Z_]+\}\}/.test(text)) return NextResponse.json({ error: 'Replace all template placeholders with your manuscript details before submitting.' }, { status: 400 });
      }
      catch { return NextResponse.json({ error: 'The Word document could not be read. Upload a readable DOCX or PDF.' }, { status: 400 }); }
    }
    const now = Date.now();
    const emailLimit = await protectRequest(request, 'submission-email', 5, 900, result.data.email.toLowerCase());
    if (emailLimit) return emailLimit;
    const stored = await saveManuscript(file, bytes, extension);
    try {
      const data = result.data;
      const uuid = stored.id;
      const reference = `AGM-SUB-${uuid.slice(0, 8).toUpperCase()}`;
      const orcid = readOrcidProof(request.cookies.get(orcidProofCookie)?.value);
      const keywords = data.keywords.split(/[,;]/).map(word => word.trim()).filter(Boolean);
      const article = await createArticle({
        slug: `submitted-${uuid}`,
        // Required legacy fields also serve as the original-language fallback.
        // Never label Uzbek/Russian content as an English translation.
        title_uz: data.title, abstract_uz: data.abstract, keywords_uz: keywords,
        ...(data.lang === 'en' ? { title_en: data.title, abstract_en: data.abstract, keywords_en: keywords } : {}),
        ...(data.lang === 'ru' ? { title_ru: data.title, abstract_ru: data.abstract, keywords_ru: keywords } : {}),
        original_language: data.lang, article_type: 'original_research', status: 'draft', license: 'CC BY 4.0', references_list: [],
        manuscript_file_url: `/api/admin/manuscripts/${uuid}`,
        submission_notes: `Public author submission; Submission reference: ${reference}; policy version ${POLICY_VERSION}; manuscript standard ${manuscriptStandard.version}; author confirms template compliance, originality, all-author consent, no simultaneous submission and reviewed metadata. Editorial format and scientific assessment required. Declared manuscript language: ${data.lang}; editorial language verification required. ${extension === 'pdf' ? 'PDF requires manual editorial language review.' : 'Word document readability verified.'} Received ${new Date(now).toISOString()}.`,
        authors: [
          { id: uuid, article_id: '', full_name: data.author_name, email: data.email, affiliation: data.affiliation, country: data.country, ...(orcid?.environment === 'production' ? { orcid: orcid.id } : data.author_orcid ? { orcid: data.author_orcid.replace(/^https?:\/\/orcid\.org\//i, '') } : {}), is_corresponding: true, order_index: 1 },
          ...data.coauthors.map((author, index) => ({ ...author, email: author.email || undefined, orcid: author.orcid ? author.orcid.replace(/^https?:\/\/orcid\.org\//i, '') : undefined, id: crypto.randomUUID(), article_id: '', is_corresponding: false, order_index: index + 2 })),
        ],
      });
      let receiptQueued = false;
      let receiptTrackingUrl = '';
      try {
        receiptTrackingUrl = trackingUrl(article.id);
        const t = submissionTranslator(data.lang);
        const notification = await queueNotification({ recipient: data.email, subject: `AGM Journal — ${reference}`, body: `${t('Your manuscript has been received. Receipt does not constitute acceptance for publication.')}\n\n${t('Submission reference')}: ${reference}\n${t('Article title')}: ${data.title}\n\n${t('Track your manuscript')}:\n${receiptTrackingUrl}\n\n${t('The editorial office will contact you after review.')}` });
        receiptQueued = true;
        after(async () => { await deliverNotification(notification); });
      } catch (error) { console.error('Submission receipt queue failed:', error); }
      return NextResponse.json({ success: true, submission_id: article.id, reference,
        tracking_url: receiptTrackingUrl ? new URL(receiptTrackingUrl).pathname : null, receipt_queued: receiptQueued,
      }, { status: 201, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
    } catch (cause) {
      await removeManuscript(stored);
      throw cause;
    }
  } catch (cause) {
    if (cause instanceof UploadFormError) return NextResponse.json({ error: 'Upload a valid multipart form with a manuscript file.' }, { status: 400 });
    if (cause instanceof BodyLimitError) return NextResponse.json({ error: 'File exceeds 4 MB limit' }, { status: 413 });
    console.error('Manuscript submission failed:', cause);
    return NextResponse.json({ error: 'The submission could not be saved. Please try again or contact the editorial office.' }, { status: 500 });
  }
}
