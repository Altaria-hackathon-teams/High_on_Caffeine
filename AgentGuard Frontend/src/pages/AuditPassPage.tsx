import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
import { PHANTOMAUDIT_API } from '../config/api';

const CERT_FIELDS = [
  { key: 'title', delay: 0 },
  { key: 'status', delay: 200 },
  { key: 'contract', delay: 400 },
  { key: 'timestamp', delay: 600 },
  { key: 'tools', delay: 800 },
  { key: 'findings', delay: 1000 },
  { key: 'onchain', delay: 1300 },
  { key: 'actions', delay: 1600 },
];

export const AuditPassPage: React.FC = () => {
  const navigate = useNavigate();
  const { auditReport, agentData, rawScanResult, certResult: savedCertResult, setCertResult } = useApp();
  const [flashDone, setFlashDone] = useState(false);
  const [visibleFields, setVisibleFields] = useState<Set<string>>(new Set());
  const [certifying, setCertifying] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setFlashDone(true), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!flashDone) return;
    CERT_FIELDS.forEach(({ key, delay }) => {
      setTimeout(() => setVisibleFields(s => new Set([...s, key])), delay);
    });
  }, [flashDone]);

  const cert = auditReport;
  const contractAddr = agentData?.contractAddress ?? '0x1234...abcd';
  const shortAddr = contractAddr.length > 20
    ? contractAddr.slice(0, 10) + '...' + contractAddr.slice(-8)
    : contractAddr;

  const onchainTxHash = (savedCertResult?.tx_hash as string) ?? cert?.txHash;
  const onchainEtherscan = (savedCertResult?.sepolia_url as string)
    ?? (savedCertResult?.etherscan_url as string)
    ?? (onchainTxHash ? `https://sepolia.etherscan.io/tx/${onchainTxHash}` : undefined);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const isCached = !!(rawScanResult as any)?.cached;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cachedTxHash = (rawScanResult as any)?.tx_hash as string | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cachedEtherscan = (rawScanResult as any)?.sepolia_url as string | undefined
    ?? (cachedTxHash ? `https://sepolia.etherscan.io/tx/${cachedTxHash}` : undefined);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scanVulns: any[] = (rawScanResult as any)?.scan_results?.vulnerabilities
    ?? (rawScanResult as any)?.vulnerabilities
    ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const countBySev = (sev: string) => scanVulns.filter((v: any) => (v.category ?? '').toUpperCase() === sev).length;

  const findingsCounts: { count: string; label: string; color: string; bg: string }[] = [
    { count: String(countBySev('CRITICAL')), label: 'CRITICAL', color: '#EF4444', bg: 'rgba(239,68,68,0.08)' },
    { count: String(countBySev('HIGH')), label: 'HIGH', color: '#F59E0B', bg: 'rgba(245,158,11,0.08)' },
    { count: String(countBySev('MEDIUM')), label: 'MEDIUM', color: '#FBBF24', bg: 'rgba(251,191,36,0.06)' },
    { count: String(countBySev('LOW')), label: 'LOW', color: 'rgba(255,255,255,0.45)', bg: 'rgba(255,255,255,0.04)' },
  ];

  const handleCertify = async () => {
    if (!rawScanResult) { setCertError('No scan data available.'); return; }
    setCertifying(true);
    setCertError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const scanResults = (rawScanResult as any).scan_results;
      const res = await fetch(`${PHANTOMAUDIT_API}/certify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contract_code: scanResults?.contract_code ?? '// contract code',
          scan_results: scanResults ?? rawScanResult,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success === false) {
        setCertError(data.error ?? 'Certification failed.');
      } else {
        setCertResult(data as Record<string, unknown>);
      }
    } catch {
      setCertError('PhantomAudit backend offline or certification failed.');
    } finally {
      setCertifying(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!rawScanResult) return;
    setDownloadingPdf(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw = rawScanResult as any;
      const res = await fetch(`${PHANTOMAUDIT_API}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contract_code: raw.contract_code ?? '// contract code',
          scan_results: raw.scan_results ?? {},
          exploit_stories: raw.exploit_stories ?? [],
          cert_result: savedCertResult ?? null,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'phantom_audit_report.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch { /* optional */ } finally {
      setDownloadingPdf(false);
    }
  };

  const show = (key: string) => visibleFields.has(key);
  const fadeStyle = (key: string): React.CSSProperties => ({
    opacity: show(key) ? 1 : 0,
    transform: show(key) ? 'none' : 'translateY(8px)',
    transition: 'opacity 0.45s ease, transform 0.45s ease',
  });

  return (
    <PageTransition>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&family=Bebas+Neue&display=swap');
 
        .audit-pass-root {
          min-height: 100vh;
          background: #080A0E;
          color: #E2E8F0;
          position: relative;
          overflow: hidden;
        }
 
        .audit-pass-root::before {
          content: '';
          position: fixed; inset: 0;
          background-image:
            linear-gradient(rgba(245,158,11,0.025) 1px, transparent 1px),
            linear-gradient(90deg, rgba(245,158,11,0.025) 1px, transparent 1px);
          background-size: 60px 60px;
          pointer-events: none; z-index: 0;
        }
 
        @keyframes pulse-dot {
          0%,100% { opacity:1; box-shadow: 0 0 6px rgba(16,185,129,0.9); }
          50%      { opacity:0.5; box-shadow: 0 0 2px rgba(16,185,129,0.3); }
        }
 
        @keyframes pass-stamp {
          0%   { opacity:0; transform: scale(1.4) rotate(-3deg); }
          60%  { opacity:1; transform: scale(0.96) rotate(0.5deg); }
          100% { opacity:1; transform: scale(1) rotate(0deg); }
        }
 
        @keyframes shimmer-line {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(200%); }
        }
 
        .cert-card {
          position: relative;
          width: 100%;
          max-width: 560px;
          border-radius: 14px;
          background: rgba(255,255,255,0.015);
          border: 1px solid rgba(245,158,11,0.25);
          box-shadow:
            0 0 0 1px rgba(245,158,11,0.06),
            0 0 60px rgba(245,158,11,0.06),
            0 24px 48px rgba(0,0,0,0.5);
          overflow: hidden;
        }
 
        .cert-card::before {
          content: '';
          position: absolute; top: 0; left: 0; right: 0; height: 2px;
          background: linear-gradient(90deg, #F59E0B, #EF4444);
        }
 
        .cert-card-shimmer {
          position: absolute; inset: 0; pointer-events: none; z-index: 2;
          background: linear-gradient(105deg, transparent 40%, rgba(245,158,11,0.04) 50%, transparent 60%);
          animation: shimmer-line 3s ease-in-out 1.8s infinite;
        }
 
        .finding-chip {
          flex: 1;
          display: flex; flex-direction: column; align-items: center;
          padding: 12px 8px;
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,0.06);
          gap: 4px;
        }
 
        .action-btn-primary {
          display: flex; align-items: center; justify-content: center; gap: 10px;
          width: 100%; padding: 16px 24px;
          background: linear-gradient(135deg, #F59E0B, #EF4444);
          color: #000; border: none; border-radius: 10px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px; font-weight: 800; letter-spacing: 0.12em;
          cursor: pointer; transition: all 0.3s ease;
          box-shadow: 0 0 28px rgba(245,158,11,0.25), 0 4px 16px rgba(0,0,0,0.4);
          position: relative; overflow: hidden;
        }
        .action-btn-primary::before {
          content: ''; position: absolute; inset: 0;
          background: linear-gradient(135deg, #FBBF24, #F87171);
          opacity: 0; transition: opacity 0.3s;
        }
        .action-btn-primary:hover::before { opacity: 1; }
        .action-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 0 44px rgba(245,158,11,0.38), 0 8px 24px rgba(0,0,0,0.5); }
        .action-btn-primary span { position: relative; z-index: 1; }
 
        .action-btn-chain {
          display: flex; align-items: center; justify-content: center; gap: 10px;
          width: 100%; padding: 14px 24px;
          background: rgba(255,255,255,0.03);
          color: rgba(255,255,255,0.75);
          border: 1px solid rgba(255,255,255,0.12); border-radius: 10px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; font-weight: 700; letter-spacing: 0.1em;
          cursor: pointer; transition: all 0.25s ease;
        }
        .action-btn-chain:hover {
          background: rgba(245,158,11,0.06);
          border-color: rgba(245,158,11,0.35);
          color: #F59E0B;
          box-shadow: 0 0 16px rgba(245,158,11,0.08);
        }
        .action-btn-chain:disabled { opacity: 0.4; cursor: wait; }
 
        .action-btn-pdf {
          display: flex; align-items: center; justify-content: center; gap: 10px;
          width: 100%; padding: 14px 24px;
          background: rgba(255,255,255,0.02);
          color: rgba(255,255,255,0.4);
          border: 1px solid rgba(255,255,255,0.07); border-radius: 10px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; font-weight: 600; letter-spacing: 0.1em;
          cursor: pointer; transition: all 0.25s ease;
        }
        .action-btn-pdf:hover {
          background: rgba(255,255,255,0.04);
          border-color: rgba(255,255,255,0.15);
          color: rgba(255,255,255,0.75);
        }
        .action-btn-pdf:disabled { opacity: 0.4; cursor: wait; }
 
        .row-divider {
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(245,158,11,0.1), rgba(239,68,68,0.08), transparent);
          margin: 20px 0;
        }
      `}</style>

      {/* Flash overlay — amber instead of green to match theme */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 200, pointerEvents: 'none',
        background: 'linear-gradient(135deg, #F59E0B, #EF4444)',
        opacity: flashDone ? 0 : 0.85,
        transition: 'opacity 0.85s ease',
      }} />

      <div className="audit-pass-root">

        {/* Ambient orbs */}
        <div style={{
          position: 'fixed', top: '20%', left: '50%', transform: 'translateX(-50%)',
          width: 600, height: 600, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(245,158,11,0.05) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0,
        }} />
        <div style={{
          position: 'fixed', bottom: '10%', right: '10%',
          width: 400, height: 400, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(239,68,68,0.04) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0,
        }} />

        {/* Navbar */}
        <nav style={{
          position: 'sticky', top: 0, zIndex: 100,
          height: 60, display: 'flex', alignItems: 'center',
          padding: '0 40px', justifyContent: 'space-between',
          background: 'rgba(8,10,14,0.88)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          backdropFilter: 'blur(12px)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L4 5.5V12c0 4.5 3.2 8.5 8 9.8C16.8 20.5 20 16.5 20 12V5.5L12 2z"
                stroke="url(#auditNavShield)" strokeWidth="1.5" fill="none" />
              <path d="M9 12l2 2 4-4" stroke="url(#auditNavShield)" strokeWidth="1.5" strokeLinecap="round" />
              <defs>
                <linearGradient id="auditNavShield" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#F59E0B" /><stop offset="1" stopColor="#EF4444" />
                </linearGradient>
              </defs>
            </svg>
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, letterSpacing: '0.06em', color: '#E2E8F0' }}>AgentGuard</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {['UPLOAD', 'AUDIT', 'REVIEW', 'DEPLOY'].map((s, i) => (
              <React.Fragment key={s}>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  letterSpacing: '0.12em',
                  color: i === 1 ? '#F59E0B' : i < 1 ? 'rgba(245,158,11,0.4)' : 'rgba(255,255,255,0.2)',
                  fontWeight: i === 1 ? 700 : 400,
                }}>{s}</span>
                {i < 3 && <span style={{ color: 'rgba(255,255,255,0.1)', fontSize: 10 }}>›</span>}
              </React.Fragment>
            ))}
          </div>

          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '5px 12px',
            border: '1px solid rgba(16,185,129,0.3)',
            borderRadius: 4, background: 'rgba(16,185,129,0.06)',
            fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
            color: '#10B981', letterSpacing: '0.15em',
          }}>
            <div style={{
              width: 6, height: 6, borderRadius: '50%', background: '#10B981',
              animation: 'pulse-dot 2s ease-in-out infinite',
            }} />
            AUDIT PASSED
          </div>
        </nav>

        {/* ── Page body ─────────────────────────── */}
        <div style={{
          position: 'relative', zIndex: 1,
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          padding: '52px 24px 80px',
        }}>

          {/* Page headline */}
          <div style={{ textAlign: 'center', marginBottom: 40, ...fadeStyle('title') }}>
            <div style={{
              display: 'inline-block',
              fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
              letterSpacing: '0.2em', color: '#10B981',
              padding: '5px 12px', marginBottom: 14,
              border: '1px solid rgba(16,185,129,0.25)',
              borderRadius: 4, background: 'rgba(16,185,129,0.06)',
            }}>PHANTOMAUDIT CERTIFICATE</div>
            <h1 style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 'clamp(40px, 5vw, 64px)',
              lineHeight: 0.95, letterSpacing: '0.02em',
              margin: 0, marginBottom: 12,
              background: 'linear-gradient(135deg, #F1F5F9 0%, rgba(241,245,249,0.55) 100%)',
              backgroundClip: 'text', WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>SECURITY AUDIT COMPLETE</h1>
            <p style={{
              fontFamily: "'Space Grotesk', sans-serif", fontSize: 14,
              color: 'rgba(255,255,255,0.35)', margin: 0,
              letterSpacing: '0.02em',
            }}>Your contract passed all checks. Review the findings before proceeding.</p>
            <div style={{ margin: '16px auto 0', height: 2, width: 60, background: 'linear-gradient(90deg, #F59E0B, #EF4444)', borderRadius: 1 }} />
          </div>

          {/* Cert card */}
          <div className="cert-card">
            <div className="cert-card-shimmer" />

            {/* Corner accents */}
            {[
              { top: 10, left: 10, borderTop: '2px solid', borderLeft: '2px solid' },
              { top: 10, right: 10, borderTop: '2px solid', borderRight: '2px solid' },
              { bottom: 10, left: 10, borderBottom: '2px solid', borderLeft: '2px solid' },
              { bottom: 10, right: 10, borderBottom: '2px solid', borderRight: '2px solid' },
            ].map((s, i) => (
              <div key={i} style={{
                position: 'absolute', width: 14, height: 14,
                borderColor: 'rgba(245,158,11,0.35)',
                transition: 'border-color 0.3s', ...s,
              }} />
            ))}

            <div style={{ padding: '36px 36px 32px' }}>

              {/* Cache notice */}
              {isCached && (
                <div style={{
                  background: 'rgba(245,158,11,0.06)',
                  border: '1px solid rgba(245,158,11,0.2)',
                  borderRadius: 8, padding: '12px 16px', marginBottom: 24,
                }}>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                    color: '#F59E0B', fontWeight: 700, letterSpacing: '0.08em', marginBottom: 4,
                  }}>⚡ AUDIT RECORD ALREADY EXISTS FOR THIS CONTRACT</div>
                  {cachedEtherscan ? (
                    <a href={cachedEtherscan} target="_blank" rel="noopener noreferrer"
                      style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, color: '#F59E0B', textDecoration: 'underline', wordBreak: 'break-all', opacity: 0.7 }}>
                      {cachedEtherscan} ↗
                    </a>
                  ) : (
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, color: 'rgba(255,255,255,0.3)' }}>
                      Certified on Sepolia — no new transaction needed.
                    </div>
                  )}
                </div>
              )}

              {/* PASSED stamp */}
              <div style={{ textAlign: 'center', marginBottom: 28, ...fadeStyle('status') }}>
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 14,
                  padding: '16px 32px', borderRadius: 10,
                  background: 'rgba(16,185,129,0.06)',
                  border: '1px solid rgba(16,185,129,0.2)',
                  animation: show('status') ? 'pass-stamp 0.5s cubic-bezier(0.22,1,0.36,1) forwards' : 'none',
                }}>
                  <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                    <circle cx="14" cy="14" r="13" stroke="#10B981" strokeWidth="1.5" />
                    <path d="M8 14l4 4 8-8" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span style={{
                    fontFamily: "'Bebas Neue', sans-serif", fontSize: 36,
                    color: '#10B981', letterSpacing: '0.06em', lineHeight: 1,
                  }}>PASSED</span>
                </div>
              </div>

              <div className="row-divider" />

              {/* Contract + Timestamp row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20, ...fadeStyle('contract') }}>
                <div>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    color: 'rgba(255,255,255,0.25)', letterSpacing: '0.15em',
                    textTransform: 'uppercase', marginBottom: 8,
                  }}>CONTRACT ADDRESS</div>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                    color: 'rgba(255,255,255,0.75)', fontWeight: 500,
                    padding: '8px 12px', borderRadius: 6,
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    wordBreak: 'break-all',
                  }}>{shortAddr}</div>
                </div>
                <div style={fadeStyle('timestamp')}>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    color: 'rgba(255,255,255,0.25)', letterSpacing: '0.15em',
                    textTransform: 'uppercase', marginBottom: 8,
                  }}>SCAN TIMESTAMP</div>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                    color: 'rgba(255,255,255,0.75)', fontWeight: 500,
                    padding: '8px 12px', borderRadius: 6,
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}>
                    {cert?.timestamp.toISOString().replace('T', ' ').substring(0, 19)} UTC
                  </div>
                </div>
              </div>

              {/* Tools used */}
              <div style={{ marginBottom: 20, ...fadeStyle('tools') }}>
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  color: 'rgba(255,255,255,0.25)', letterSpacing: '0.15em',
                  textTransform: 'uppercase', marginBottom: 10,
                }}>TOOLS USED</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(cert?.tools ?? ['Slither', 'Mythril']).map(t => (
                    <span key={t} style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                      padding: '6px 14px', borderRadius: 6,
                      border: '1px solid rgba(245,158,11,0.25)',
                      color: '#F59E0B', background: 'rgba(245,158,11,0.06)',
                      letterSpacing: '0.04em',
                    }}>{t}</span>
                  ))}
                </div>
              </div>

              {/* Findings */}
              <div style={{ marginBottom: 4, ...fadeStyle('findings') }}>
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  color: 'rgba(255,255,255,0.25)', letterSpacing: '0.15em',
                  textTransform: 'uppercase', marginBottom: 10,
                }}>VULNERABILITY FINDINGS</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {findingsCounts.map(({ count, label, color, bg }) => (
                    <div key={label} className="finding-chip" style={{ background: bg, borderColor: `${color}25` }}>
                      <span style={{
                        fontFamily: "'Bebas Neue', sans-serif", fontSize: 28,
                        color, lineHeight: 1,
                      }}>{count}</span>
                      <span style={{
                        fontFamily: "'JetBrains Mono', monospace", fontSize: 8,
                        color: 'rgba(255,255,255,0.3)', letterSpacing: '0.08em',
                      }}>{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="row-divider" />

              {/* On-chain status */}
              <div style={fadeStyle('onchain')}>
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  color: 'rgba(255,255,255,0.25)', letterSpacing: '0.15em',
                  textTransform: 'uppercase', marginBottom: 10,
                }}>ON-CHAIN RECORD</div>
                {onchainTxHash ? (
                  <div style={{
                    padding: '12px 16px', borderRadius: 8,
                    background: 'rgba(16,185,129,0.05)',
                    border: '1px solid rgba(16,185,129,0.18)',
                    display: 'flex', flexDirection: 'column', gap: 6,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#10B981', flexShrink: 0 }} />
                      <span style={{
                        fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                        color: '#10B981', letterSpacing: '0.08em', fontWeight: 700,
                      }}>RECORDED ON SEPOLIA</span>
                    </div>
                    {onchainEtherscan ? (
                      <a href={onchainEtherscan} target="_blank" rel="noreferrer"
                        style={{
                          fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                          color: 'rgba(245,158,11,0.7)', textDecoration: 'none',
                          wordBreak: 'break-all', lineHeight: 1.5,
                          transition: 'color 0.2s',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.color = '#F59E0B'; }}
                        onMouseLeave={e => { e.currentTarget.style.color = 'rgba(245,158,11,0.7)'; }}
                      >
                        {onchainTxHash} ↗
                      </a>
                    ) : (
                      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, color: 'rgba(255,255,255,0.3)', wordBreak: 'break-all' }}>
                        {onchainTxHash}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{
                    padding: '12px 16px', borderRadius: 8,
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                    color: 'rgba(255,255,255,0.3)', letterSpacing: '0.06em',
                  }}>NOT YET CERTIFIED — use the button below</div>
                )}
              </div>

              {/* Cert ID footer */}
              <div style={{
                marginTop: 20, paddingTop: 16,
                borderTop: '1px solid rgba(255,255,255,0.04)',
                fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                color: 'rgba(255,255,255,0.18)', letterSpacing: '0.08em',
                textAlign: 'center',
              }}>CERT ID: {cert?.certificateId ?? '—'}</div>
            </div>
          </div>

          {/* ── Action buttons ─────────────────── */}
          <div style={{
            marginTop: 24, width: '100%', maxWidth: 560,
            display: 'flex', flexDirection: 'column', gap: 10,
            ...fadeStyle('actions'),
          }}>

            {/* Certify on blockchain */}
            {!savedCertResult ? (
              <button className="action-btn-chain" onClick={handleCertify} disabled={certifying}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M10 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9l-5-6z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M10 3v6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <path d="M9 13h6M9 17h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <span>{certifying ? '⛓ WRITING TO BLOCKCHAIN...' : '⛓ CERTIFY ON BLOCKCHAIN'}</span>
                {!certifying && (
                  <span style={{ marginLeft: 'auto', fontSize: 9, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.08em' }}>
                    SEPOLIA TESTNET
                  </span>
                )}
              </button>
            ) : (
              <div style={{
                padding: '14px 18px', borderRadius: 10,
                background: 'rgba(16,185,129,0.06)',
                border: '1px solid rgba(16,185,129,0.2)',
                display: 'flex', alignItems: 'center', gap: 10,
              }}>
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                  <circle cx="7.5" cy="7.5" r="7" stroke="#10B981" strokeWidth="1.2" />
                  <path d="M4 7.5l2.5 2.5L11 5" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: '#10B981', fontWeight: 700, letterSpacing: '0.1em', marginBottom: 3 }}>CERTIFIED ON BLOCKCHAIN</div>
                  <a href={savedCertResult.sepolia_url as string} target="_blank" rel="noreferrer"
                    style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, color: 'rgba(245,158,11,0.7)', textDecoration: 'none', wordBreak: 'break-all' }}
                    onMouseEnter={e => { e.currentTarget.style.color = '#F59E0B'; }}
                    onMouseLeave={e => { e.currentTarget.style.color = 'rgba(245,158,11,0.7)'; }}>
                    {savedCertResult.tx_hash as string} ↗
                  </a>
                </div>
              </div>
            )}

            {certError && (
              <div style={{
                padding: '10px 16px', borderRadius: 8,
                background: 'rgba(239,68,68,0.06)',
                border: '1px solid rgba(239,68,68,0.2)',
                fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                color: '#EF4444', letterSpacing: '0.04em', lineHeight: 1.5,
              }}>⚠ {certError}</div>
            )}

            {/* Download PDF */}
            <button className="action-btn-pdf" onClick={handleDownloadPdf} disabled={downloadingPdf}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M12 3v13M5 16l7 7 7-7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 20h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <span>{downloadingPdf ? 'GENERATING PDF...' : 'DOWNLOAD PDF AUDIT REPORT'}</span>
            </button>

            {/* Primary CTA */}
            <button className="action-btn-primary" onClick={() => navigate('/constitution')}>
              <span>⚡ CONTINUE TO CONSTITUTION SETUP →</span>
            </button>
          </div>

        </div>
      </div>
    </PageTransition>
  );
};