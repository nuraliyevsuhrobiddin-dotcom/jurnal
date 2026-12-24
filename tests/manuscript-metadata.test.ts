import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { readFile } from 'node:fs/promises';
import { NextRequest } from 'next/server';
import { extractManuscriptMetadata } from '@/lib/manuscript-metadata';
import { manuscriptSubmissionSchema } from '@/lib/submission-validation';
import { POST } from '@/app/api/submissions/metadata/route';
import { POST as parseAdminDocx } from '@/app/api/admin/docx/parse/route';

vi.mock('@/lib/request-limit', () => ({ protectRequest: vi.fn(async () => null) }));
vi.mock('@/lib/admin-access', () => ({ adminAccess: vi.fn(async () => null) }));

describe('Multilingual manuscript metadata', () => {
  it('does not use a UDC code as the title and detects an unlabeled corresponding author', () => {
    const metadata = extractManuscriptMetadata(`UDC: 372.851:37:02
Teaching methods in modern education
Nasirullayevaf Arzonaxon
nasirullayevafarzonaxon@gmail.com
Abstract
This study examines teaching methods and their outcomes.
Keywords: education; teaching
1. Introduction
Main text`);
    expect(metadata.title).toBe('Teaching methods in modern education');
    expect(metadata.author_name).toBe('Nasirullayevaf Arzonaxon');
    expect(metadata.email).toBe('nasirullayevafarzonaxon@gmail.com');
  });

  it('extracts every listed author with affiliation, email and ORCID from Word metadata lines', () => {
    const metadata = extractManuscriptMetadata(`Title: A study of education
Corresponding author: Jane Smith
Email: jane@example.org
Affiliation: Example University
Country: Uzbekistan
ORCID: 0000-0002-1825-0097
Coauthors and affiliations: John Doe | Research Institute | United Kingdom | john@example.org | 0000-0003-1415-9265
Abstract
This study reports methods and findings in sufficient detail for review.
Keywords: education; research
Introduction
Main text`);

    expect(metadata.authors).toEqual([
      { full_name: 'Jane Smith', email: 'jane@example.org', affiliation: 'Example University', country: 'Uzbekistan', orcid: '0000-0002-1825-0097', is_corresponding: true },
      { full_name: 'John Doe', email: 'john@example.org', affiliation: 'Research Institute', country: 'United Kingdom', orcid: '0000-0003-1415-9265', is_corresponding: false },
    ]);
  });

  it('matches individually numbered author and ORCID lines in publication order', () => {
    const metadata = extractManuscriptMetadata(`Title: Research in higher education
Author 1: Jane Smith
ORCID 1: 0000-0002-1825-0097
Author 2: John Doe
ORCID 2: https://orcid.org/0000-0003-1415-9265
Abstract
This study reports methods and findings in sufficient detail for review.
Keywords: education; research
Introduction
Main text`);

    expect(metadata.authors.map(author => [author.full_name, author.orcid, author.is_corresponding])).toEqual([
      ['Jane Smith', '0000-0002-1825-0097', true],
      ['John Doe', '0000-0003-1415-9265', false],
    ]);
  });

  it('recognizes a comma-separated author byline with numeric affiliation markers', () => {
    const metadata = extractManuscriptMetadata(`Title: Research in higher education
Jane Smith1, John Doe2
1 Example University
2 Research Institute
ORCID 1: 0000-0002-1825-0097
ORCID 2: 0000-0003-1415-9265
Abstract
This study reports methods and findings in sufficient detail for review.
Keywords: education; research
Introduction
Main text`);

    expect(metadata.authors.map(author => [author.full_name, author.orcid])).toEqual([
      ['Jane Smith', '0000-0002-1825-0097'],
      ['John Doe', '0000-0003-1415-9265'],
    ]);
  });

  it('extracts multiline abstracts, explicit author details, keywords and references', () => {
    const metadata = extractManuscriptMetadata(`Title: Climate and agriculture
Corresponding author: Jane Smith
Email: jane@example.org
Affiliation: Research University
Country: United Kingdom
Abstract
First paragraph explains the research question and methods.
Second paragraph explains the findings.
Keywords:
climate; agriculture; modelling
1. Introduction
Body text must not enter the abstract.
References
Smith, J. (2025). Climate research.`);
    expect(metadata).toMatchObject({ title: 'Climate and agriculture', author_name: 'Jane Smith', email: 'jane@example.org', affiliation: 'Research University', country: 'United Kingdom', keywords: 'climate, agriculture, modelling', references: ['Smith, J. (2025). Climate research.'] });
    expect(metadata.abstract).toContain('Second paragraph');
    expect(metadata.abstract).not.toContain('Introduction');
  });

  it('does not mistake ordinary mentions of abstract or keywords for headings', () => {
    const metadata = extractManuscriptMetadata('An abstract approach to mathematics\nWe discuss keywords in information retrieval.\nIntroduction\nFull text.');
    expect(metadata.title).toBe('An abstract approach to mathematics');
    expect(metadata.abstract).toBeUndefined();
    expect(metadata.keywords).toBeUndefined();
    expect(metadata.author_name).toBeUndefined();
  });

  it.each(['uz', 'en', 'ru'])('accepts %s submissions', lang => {
    const result = manuscriptSubmissionSchema.safeParse({ title: 'Research article', abstract: 'A sufficiently long abstract describing research methods and findings.', keywords: 'research', author_name: 'Jane Smith', email: 'jane@example.org', affiliation: 'University', country: 'UK', lang, consent: 'true', original: 'true', reviewed: 'true', template_confirmed: 'true', template_version: '1.0' });
    expect(result.success).toBe(true);
  });

  it('reads a genuine DOCX and returns metadata without document HTML or raw text', async () => {
    const archive = await JSZip.loadAsync(await readFile('tests/fixtures/manuscript.docx'));
    archive.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Title: Climate and agriculture</w:t></w:r></w:p><w:p><w:r><w:t>Abstract: Research findings from a scientific study.</w:t></w:r></w:p><w:p><w:r><w:t>Keywords: climate; agriculture</w:t></w:r></w:p></w:body></w:document>');
    const form = new FormData();
    form.set('file', new File([new Uint8Array(await archive.generateAsync({ type: 'nodebuffer' }))], 'study.docx'));
    const response = await POST(new NextRequest('http://localhost/api/submissions/metadata', { method: 'POST', body: form }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, metadata: { title: 'Climate and agriculture', abstract: 'Research findings from a scientific study.', keywords: 'climate, agriculture' } });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('imports both marked authors and ORCIDs through the admin Word upload API', async () => {
    const archive = await JSZip.loadAsync(await readFile('tests/fixtures/manuscript.docx'));
    archive.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Title: Research in higher education</w:t></w:r></w:p><w:p><w:r><w:t>Jane Smith1, John Doe2</w:t></w:r></w:p><w:p><w:r><w:t>ORCID 1: 0000-0002-1825-0097</w:t></w:r></w:p><w:p><w:r><w:t>ORCID 2: 0000-0003-1415-9265</w:t></w:r></w:p><w:p><w:r><w:t>Abstract</w:t></w:r></w:p><w:p><w:r><w:t>This study reports methods and findings in sufficient detail for review.</w:t></w:r></w:p><w:p><w:r><w:t>Keywords: education; research</w:t></w:r></w:p><w:p><w:r><w:t>Introduction</w:t></w:r></w:p></w:body></w:document>');
    const form = new FormData();
    form.set('file', new File([new Uint8Array(await archive.generateAsync({ type: 'nodebuffer' }))], 'authors.docx'));
    const response = await parseAdminDocx(new NextRequest('http://localhost/api/admin/docx/parse', { method: 'POST', body: form }));
    expect(response.status).toBe(200);
    expect((await response.json()).metadata.authors).toMatchObject([
      { full_name: 'Jane Smith', orcid: '0000-0002-1825-0097', is_corresponding: true },
      { full_name: 'John Doe', orcid: '0000-0003-1415-9265', is_corresponding: false },
    ]);
  });

  it('rejects renamed ZIP files and cross-origin requests', async () => {
    const form = new FormData();
    form.set('file', new File([await readFile('tests/fixtures/ordinary.zip')], 'fake.docx'));
    expect((await POST(new NextRequest('http://localhost/api/submissions/metadata', { method: 'POST', body: form }))).status).toBe(400);
    expect((await POST(new NextRequest('http://localhost/api/submissions/metadata', { method: 'POST', headers: { origin: 'http://other.example' } }))).status).toBe(403);
  });
});
