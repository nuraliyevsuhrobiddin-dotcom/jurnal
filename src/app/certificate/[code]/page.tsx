import Link from 'next/link';
import Image from 'next/image';
import { headers } from 'next/headers';
import { generateQrDataUrl } from '@/lib/pdf/qr';
import { notFound } from 'next/navigation';
import { getArticleById, getCertificateByCode, getJournalSettings } from '@/lib/db';
import { certificatePublicationState } from '@/lib/publication-state';
import { isValidIssn } from '@/lib/identifiers';
import { CheckCircle2, XCircle, Download, ArrowLeft } from 'lucide-react';
import styles from './certificate.module.css';
import { certificateServices, certificateServicesNote } from '@/lib/pdf/certificate-services';
import { certificateDate } from '@/lib/pdf/certificate';

export default async function DedicatedCertificatePage({ params }: { params: Promise<{ code: string }> }) {
 const { code } = await params;
 const [cert, settings] = await Promise.all([getCertificateByCode(code), getJournalSettings()]);
 if (!cert) notFound();
 const publicationState = certificatePublicationState(cert, await getArticleById(cert.article_id), 'en');
 const isValid = publicationState.valid;
 const unavailableLabel = cert.status === 'revoked' ? 'REVOKED' : 'VERIFICATION SUSPENDED';
 const requestHeaders = await headers();
 const host = requestHeaders.get('host') || 'localhost:3000';
 const protocol = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https';
 const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || `${protocol}://${host}`;
 const verificationUrl = new URL(`/certificate/${encodeURIComponent(cert.certificate_number)}`, baseUrl).toString();
 const qrCode = await generateQrDataUrl(verificationUrl);
 return <main className={styles.page}>
  <div className={styles.wrap}>
   <nav className={styles.actions} aria-label="Certificate actions"><Link href="/en"><ArrowLeft size={16} />Back to the journal</Link>{isValid && <a href={`/api/certificates/${encodeURIComponent(cert.certificate_number)}/pdf`} target="_blank" rel="noopener noreferrer"><Download size={17} />Download PDF</a>}</nav>
   <div className={`${styles.status} ${!isValid ? styles.revoked : ''}`} role="status">{isValid ? <CheckCircle2 size={20} /> : <XCircle size={20} />}<div><strong>{isValid ? 'Verified in the journal registry' : cert.status === 'revoked' ? 'Certificate revoked' : 'Publication not verified'}</strong><p>{isValid ? 'This page shows the current status of the certificate.' : publicationState.reason}</p></div></div>
   <article className={styles.paper}>
    {!isValid && <div className={styles.paperRevoked}><strong>{unavailableLabel}</strong><p>{publicationState.reason}</p></div>}
    <header className={styles.header}><div><p className={styles.kicker}>PUBLICATION RECORD</p><p className={styles.brand}>{cert.journal_name || settings.journal_name}</p>{isValidIssn(settings.issn_online) && <p className={styles.small}>ISSN Online {settings.issn_online}</p>}</div><span className={styles.monogram}>AGM<span>JOURNAL</span></span></header>
    <div className={styles.title}><h1>Certificate</h1><p className={styles.kicker}>OF PUBLICATION</p></div>
    <section className={styles.recipient}><p className={styles.lead}>This is to certify that</p><h2>{cert.author_name}</h2>{cert.author_affiliation && <p>{cert.author_affiliation}</p>}</section>
    <section className={styles.article}><p className={styles.lead}>is an author of the scientific article</p><h3>“{cert.article_title}”</h3></section>
    <dl className={styles.metadata}>{[['Volume', cert.issue_volume], ['Issue', cert.issue_number], ['Year', cert.issue_year], ['Published', certificateDate(cert.issue_date)]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section className={styles.services} aria-labelledby="certificate-services-heading">
     <div className={styles.servicesHeading}><p className={styles.kicker} id="certificate-services-heading">SUPPORTED SERVICES</p><span>Scholarly publishing workflows</span></div>
     <ul className={styles.serviceList}>{certificateServices.map(service => <li key={service.name} data-service={service.name}><div className={styles.serviceLogo}><Image src={service.asset} width={service.width} height={service.height} alt={service.name === 'ORCID' || service.name === 'Open Access' ? '' : service.name} unoptimized />{(service.name === 'ORCID' || service.name === 'Open Access') && <strong>{service.name}</strong>}</div><p>{service.caption}</p></li>)}</ul>
     <p className={styles.serviceNote}>{certificateServicesNote}</p>
    </section>
    <footer className={styles.registry}><div><p className={styles.kicker}>CERTIFICATE REGISTRY</p><strong>{cert.certificate_number}</strong><p>Verification code: <span>{cert.verification_code}</span></p><p>Date of issue: <span>{certificateDate(cert.created_at)}</span></p><p className={styles.small}>Publisher: {settings.publisher || settings.journal_name}</p></div><a className={styles.qr} href={verificationUrl} aria-label="Open the certificate registry record"><Image src={qrCode} unoptimized width={96} height={96} alt="QR code for the certificate verification page" /><span>SCAN TO VERIFY</span></a><div className={styles.editorial}><strong>Editorial office</strong><span>{isValid ? 'Publication record verified' : unavailableLabel}</span><a href={verificationUrl}>Verify this certificate →</a></div></footer>
   </article>
   <p className={styles.note}>The certificate confirms a publication record. Its current status is checked against the journal registry.</p>
  </div>
 </main>;
}
