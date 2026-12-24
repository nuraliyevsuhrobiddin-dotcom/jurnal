'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Certificate } from '@/types/journal';
import { Download, ExternalLink, XCircle, Search, Trash2 } from 'lucide-react';

export default function AdminCertificatesPage() {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'valid' | 'revoked' | 'all'>('valid');
  const [articleFilter, setArticleFilter] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('article') || '';
  });
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);

  async function downloadCertificate(cert: Certificate) {
    setError(''); setDownloading(cert.id);
    try {
      const response = await fetch(`/api/certificates/${encodeURIComponent(cert.certificate_number)}/pdf`, { cache: 'no-store' });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) {
        throw new Error(response.status === 410 ? 'Bu sertifikat bekor qilingan.' : 'Sertifikatni yuklab bo‘lmadi. Qayta urinib ko‘ring.');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = `${cert.certificate_number}.pdf`;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Sertifikat yuklanmadi.'); }
    finally { setDownloading(null); }
  }

  const loadCerts = () => {
    return fetch('/api/admin/certificates')
      .then(res => { if (!res.ok) throw new Error('Sertifikatlar ro‘yxatini yuklab bo‘lmadi.'); return res.json(); })
      .then(data => {
        if (Array.isArray(data)) setCerts(data);
      })
      .catch(cause => setError(cause.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCerts();
  }, []);

  const handleRevoke = async (cert: Certificate) => {
    const reason = prompt(`"${cert.certificate_number}" raqamli sertifikatni bekor qilish sababini kiriting:`);
    if (!reason || !reason.trim()) return;

    try {
      const res = await fetch('/api/admin/certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke', id: cert.id, reason }),
      });
      if (res.ok) {
        await loadCerts();
      } else {
        alert('Sertifikatni bekor qilishda xatolik yuz berdi');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteCert = async (cert: Certificate) => {
    if (!window.confirm(`"${cert.certificate_number}" sertifikatini butunlay o‘chirmoqchimisiz?`)) return;
    try {
      const res = await fetch(`/api/admin/certificates?id=${cert.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await loadCerts();
      } else {
        alert('Sertifikatni o‘chirishda xatolik yuz berdi');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const validCount = certs.filter(c => c.status === 'valid').length;
  const revokedCount = certs.filter(c => c.status === 'revoked').length;

  const filtered = certs.filter(c => {
    if (articleFilter && c.article_id !== articleFilter) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    return !search ||
      c.certificate_number.toLowerCase().includes(search.toLowerCase()) ||
      c.author_name.toLowerCase().includes(search.toLowerCase()) ||
      c.article_title.toLowerCase().includes(search.toLowerCase());
  });

  // Group certificates by article so co-authors' certificates appear together cleanly
  const grouped = Object.values(
    filtered.reduce<Record<string, { articleId: string; title: string; issue: string; items: Certificate[] }>>((acc, cert) => {
      if (!acc[cert.article_id]) {
        acc[cert.article_id] = {
          articleId: cert.article_id,
          title: cert.article_title,
          issue: `Vol. ${cert.issue_volume}, No. ${cert.issue_number} (${cert.issue_year})`,
          items: [],
        };
      }
      acc[cert.article_id].items.push(cert);
      return acc;
    }, {})
  );

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {downloading && <p role="status" className="text-sm text-slate-600">Sertifikat PDF’i tayyorlanmoqda…</p>}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-2xl academic-border academic-shadow">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Mualliflik sertifikatlari reestri
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Jami sertifikatlar: <strong>{certs.length} ta</strong> • QR-kod bilan himoyalangan rasmiy hujjatlar
          </p>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sertifikat holati bo‘yicha filtrlash">
          {([
            { value: 'valid', label: `Haqiqiy (${validCount})` },
            { value: 'revoked', label: `Bekor qilingan (${revokedCount})` },
            { value: 'all', label: `Barchasi (${certs.length})` },
          ] as const).map(tab => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.value}
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                statusFilter === tab.value
                  ? 'bg-navy-900 text-white border-navy-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {articleFilter && (
          <button
            type="button"
            onClick={() => { setArticleFilter(''); window.history.replaceState(null, '', '/admin/certificates'); }}
            className="text-xs font-semibold text-teal-800 underline"
          >
            Filtrni tozalash (barcha maqolalar)
          </button>
        )}
      </div>

      {/* Search Input */}
      <div className="bg-white p-3 rounded-xl academic-border academic-shadow">
        <div className="relative flex items-center bg-slate-50 rounded-lg px-3">
          <Search className="w-4 h-4 text-slate-500 mr-2 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Sertifikat raqami, muallif yoki maqola nomi bo‘yicha qidirish..."
            className="w-full py-2 bg-transparent text-xs sm:text-sm text-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Certificates Grouped by Article */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white rounded-2xl academic-border academic-shadow p-12 text-center text-slate-500 text-sm">
            Sertifikatlar yuklanmoqda...
          </div>
        ) : grouped.length === 0 ? (
          <div className="bg-white rounded-2xl academic-border academic-shadow p-12 text-center text-slate-500 text-sm">
            Mos keluvchi sertifikatlar topilmadi.
          </div>
        ) : (
          grouped.map(group => (
            <section key={group.articleId} className="bg-white rounded-2xl academic-border academic-shadow overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-navy-900 leading-snug">&ldquo;{group.title}&rdquo;</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">{group.issue}</p>
                </div>
                <span className="shrink-0 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold">
                  {group.items.length} ta sertifikat
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                  <thead className="bg-slate-100/70 text-slate-600 text-[10px] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Muallif & Tashkilot</th>
                      <th className="py-2.5 px-4 font-semibold">Sertifikat Nomeri</th>
                      <th className="py-2.5 px-4 font-semibold">Sana</th>
                      <th className="py-2.5 px-4 font-semibold">Holati</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Yuklab olish / Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.map(cert => (
                      <tr key={cert.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 text-xs">
                          <div className="font-bold text-slate-900">{cert.author_name}</div>
                          <div className="text-slate-500 text-[11px] line-clamp-1">{cert.author_affiliation}</div>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-xs font-bold text-navy-900 whitespace-nowrap">
                          {cert.certificate_number}
                          <span className="block text-[10px] text-slate-500 font-sans font-normal">{cert.verification_code}</span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-500">
                          {cert.issue_date}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {cert.status === 'valid' ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                              Haqiqiy (Valid)
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold uppercase">
                              Bekor qilingan
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            {cert.status === 'valid' && (
                              <button
                                type="button"
                                onClick={() => void downloadCertificate(cert)}
                                disabled={Boolean(downloading)}
                                aria-label={`${cert.author_name} — ${cert.certificate_number} PDF yuklab olish`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-40"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>PDF</span>
                              </button>
                            )}

                            <Link
                              href={`/certificate/${cert.certificate_number}`}
                              target="_blank"
                              title="Tekshirish sahifasini ochish"
                              className="p-1.5 rounded text-slate-500 hover:text-navy-900 hover:bg-slate-100"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </Link>

                            {cert.status === 'valid' && (
                              <button
                                onClick={() => handleRevoke(cert)}
                                title="Sertifikatni bekor qilish"
                                className="p-1.5 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              onClick={() => handleDeleteCert(cert)}
                              title="Sertifikatni butunlay o‘chirish"
                              className="p-1.5 rounded text-red-500 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
