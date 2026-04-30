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
  { key: 'stamp', delay: 1600 },
];

export const AuditPassPage: React.FC = () => {
  const navigate = useNavigate();
  const { auditReport, agentData, rawScanResult, certResult: savedCertResult, setCertResult } = useApp();
  const [flashDone, setFlashDone] = useState(false);
  const [visibleFields, setVisibleFields] = useState<Set<string>>(new Set());
  const [certifying, setCertifying] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Flash then reveal
  useEffect(() => {
    const t = setTimeout(() => setFlashDone(true), 900);
    return () => clearTimeout(t);
  }, []);

  // Stagger field reveals
  useEffect(() => {
    if (!flashDone) return;
    CERT_FIELDS.forEach(({ key, delay }) => {
      setTimeout(() => setVisibleFields(s => new Set([...s, key])), delay);
    });
  }, [flashDone]);

  const cert = auditReport;
  const contractAddr = agentData?.contractAddress ?? '0x1234...abcd';
  const shortAddr = contractAddr.length > 20 ? contractAddr.slice(0, 10) + '...' + contractAddr.slice(-8) : contractAddr;

  // Use saved cert result or default to auditReport data
  const onchainTxHash = (savedCertResult?.tx_hash as string) ?? cert?.txHash;
  // backend returns `sepolia_url` (not `etherscan_url`)
  const onchainEtherscan = (savedCertResult?.sepolia_url as string)
    ?? (savedCertResult?.etherscan_url as string)
    ?? (onchainTxHash ? `https://sepolia.etherscan.io/tx/${onchainTxHash}` : undefined);

  // Cache detection — same contract uploaded before
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const isCached = !!(rawScanResult as any)?.cached;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cachedTxHash = (rawScanResult as any)?.tx_hash as string | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cachedEtherscan = (rawScanResult as any)?.sepolia_url as string | undefined
    ?? (cachedTxHash ? `https://sepolia.etherscan.io/tx/${cachedTxHash}` : undefined);

  // Real findings from scan — fall back to zeros if not available
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scanVulns: any[] = (rawScanResult as any)?.scan_results?.vulnerabilities
    ?? (rawScanResult as any)?.vulnerabilities
    ?? [];
  const countBySev = (sev: string) => scanVulns.filter((v: any) => (v.category ?? '').toUpperCase() === sev).length;
  const findingsCounts: [string, string, string][] = [
    [String(countBySev('CRITICAL')), 'CRITICAL', '#FF3B3B'],
    [String(countBySev('HIGH')),     'HIGH',     '#FF6B35'],
    [String(countBySev('MEDIUM')),   'MEDIUM',   '#FFAA00'],
    [String(countBySev('LOW')),      'LOW',      '#7FDBCA'],
  ];

  const handleCertify = async () => {
    if (!rawScanResult) { setCertError('No scan data available.'); return; }
    setCertifying(true);
    setCertError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const scanResults = (rawScanResult as any).scan_results;
      const contractCode = auditReport?.agentId ? '' : '';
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
      // suppress unused variable warning
      void contractCode;
    } catch (e) {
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
      a.href = url;
      a.download = 'phantom_audit_report.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // silently fail — PDF download is optional
    } finally {
      setDownloadingPdf(false);
    }
  };

  const field = (key: string, content: React.ReactNode) => (
    <div key={key} style={{ opacity: visibleFields.has(key) ? 1 : 0, transform: visibleFields.has(key) ? 'none' : 'translateY(4px)', transition: 'opacity 0.4s ease, transform 0.4s ease' }}>
      {content}
    </div>
  );

  return (
    <PageTransition>
      <div style={{ minHeight: '100vh', background: '#060809', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', position: 'relative', overflow: 'hidden' }}>

        {/* Green flash overlay */}
        <div style={{ position: 'fixed', inset: 0, background: '#00FF88', pointerEvents: 'none', zIndex: 200, opacity: flashDone ? 0 : 0.9, transition: 'opacity 0.8s ease' }}/>

        {/* Background orb */}
        <div style={{ position: 'absolute', top: '30%', left: '50%', width: '500px', height: '500px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,255,136,0.06), transparent)', filter: 'blur(100px)', transform: 'translateX(-50%)', pointerEvents: 'none' }}/>

        {/* Certificate card */}
        <div style={{
          position: 'relative', width: '100%', maxWidth: '520px', background: '#080E0A',
          border: '1px solid #00FF88', borderRadius: '8px', padding: '40px',
          boxShadow: '0 0 40px rgba(0,255,136,0.1), 0 0 80px rgba(0,255,136,0.04)',
          backgroundImage: 'repeating-linear-gradient(135deg, transparent, transparent 30px, rgba(0,255,136,0.01) 30px, rgba(0,255,136,0.01) 31px)',
        }}>
          {/* Corner accents */}
          {[['top:0,left:0', 'top left'], ['top:0,right:0', 'top right'], ['bottom:0,left:0', 'bottom left'], ['bottom:0,right:0', 'bottom right']].map((_, i) => {
            const positions = [
              { top: 0, left: 0 }, { top: 0, right: 0 }, { bottom: 0, left: 0 }, { bottom: 0, right: 0 }
            ];
            const borders = [
              { borderTop: '2px solid #00FF88', borderLeft: '2px solid #00FF88' },
              { borderTop: '2px solid #00FF88', borderRight: '2px solid #00FF88' },
              { borderBottom: '2px solid #00FF88', borderLeft: '2px solid #00FF88' },
              { borderBottom: '2px solid #00FF88', borderRight: '2px solid #00FF88' },
            ];
            return <div key={i} style={{ position: 'absolute', width: '16px', height: '16px', ...positions[i], ...borders[i] }}/>;
          })}

          {/* Cache notice — shows when same .sol was uploaded before */}
          {isCached && (
            <div style={{ background: 'rgba(127,219,202,0.08)', border: '1px solid rgba(127,219,202,0.25)', borderRadius: '4px', padding: '10px 14px', marginBottom: '20px' }}>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#7FDBCA', fontWeight: 700, letterSpacing: '0.08em', marginBottom: '4px' }}>
                ⚡ AUDIT RECORD ALREADY EXISTS FOR THIS CONTRACT
              </div>
              {cachedEtherscan ? (
                <a
                  href={cachedEtherscan}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#3B9EFF', textDecoration: 'underline', wordBreak: 'break-all' }}
                >
                  {cachedEtherscan}
                </a>
              ) : (
                <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060' }}>Certified on Sepolia — no new transaction needed.</div>
              )}
            </div>
          )}

          {field('title', <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '24px', textAlign: 'center' }}>PHANTOMAUDIT CERTIFICATE</div>)}

          {field('status', <div className="animate-stamp" style={{ textAlign: 'center', marginBottom: '28px', opacity: visibleFields.has('stamp') ? 1 : 0 }}>
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '36px', fontWeight: 800, color: '#00FF88', letterSpacing: '0.05em' }}>✓ PASSED</span>
          </div>)}

          <div style={{ height: '1px', background: '#1A2520', marginBottom: '24px' }}/>

          {field('contract', <div style={{ marginBottom: '16px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>CONTRACT ADDRESS</div>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: '#7FDBCA' }}>{shortAddr}</div>
          </div>)}

          {field('timestamp', <div style={{ marginBottom: '16px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>SCAN TIMESTAMP</div>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: '#7FDBCA' }}>{cert?.timestamp.toISOString().replace('T', ' ').substring(0, 19)} UTC</div>
          </div>)}

          {field('tools', <div style={{ marginBottom: '16px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '8px' }}>TOOLS USED</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {(cert?.tools ?? ['Slither', 'Mythril']).map(t => (
                <span key={t} style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', padding: '3px 10px', border: '1px solid #3B9EFF44', color: '#3B9EFF', borderRadius: '4px', background: 'rgba(59,158,255,0.06)' }}>{t}</span>
              ))}
            </div>
          </div>)}

          {field('findings', <div style={{ marginBottom: '20px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '8px' }}>FINDINGS</div>
            <div style={{ display: 'flex', gap: '16px' }}>
              {findingsCounts.map(([n, label, color]) => (
                <div key={label} style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: '20px', fontWeight: 700, color }}>{n}</div>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: '8px', color: '#445060', letterSpacing: '0.05em' }}>{label}</div>
                </div>
              ))}
            </div>
          </div>)}

          <div style={{ height: '1px', background: '#1A2520', marginBottom: '16px' }}/>

          {field('onchain', <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '14px' }}>⛓</span>
            <div>
              {onchainTxHash ? (
                <>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#00FF88', letterSpacing: '0.08em' }}>RECORDED ON-CHAIN</div>
                  {onchainEtherscan ? (
                    <a href={onchainEtherscan} target="_blank" rel="noreferrer"
                      style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#3B9EFF', marginTop: '4px', display: 'block', textDecoration: 'underline', cursor: 'pointer', wordBreak: 'break-all', maxWidth: '400px' }}>
                      {onchainTxHash} ↗
                    </a>
                  ) : (
                    <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', marginTop: '4px', wordBreak: 'break-all', maxWidth: '400px' }}>
                      {onchainTxHash}
                    </div>
                  )}
                </>
              ) : (
                <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', letterSpacing: '0.08em' }}>NOT YET CERTIFIED</div>
              )}
            </div>
          </div>)}
        </div>

        {/* Action buttons */}
        <div style={{ marginTop: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', opacity: visibleFields.has('onchain') ? 1 : 0, transition: 'opacity 0.5s ease' }}>

          {/* Certify on blockchain */}
          {!savedCertResult && (
            <button
              onClick={handleCertify}
              disabled={certifying}
              style={{ padding: '12px 28px', background: certifying ? 'rgba(59,158,255,0.15)' : 'rgba(59,158,255,0.1)', color: '#3B9EFF', border: '1px solid #3B9EFF', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '11px', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', cursor: certifying ? 'wait' : 'pointer', transition: 'all 0.2s ease' }}
              onMouseEnter={e => { if (!certifying) e.currentTarget.style.background = 'rgba(59,158,255,0.2)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(59,158,255,0.1)'; }}
            >
              {certifying ? '⛓ WRITING TO BLOCKCHAIN...' : '⛓ CERTIFY ON BLOCKCHAIN'}
            </button>
          )}
          {savedCertResult && (
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#00FF88', letterSpacing: '0.1em', textAlign: 'center', wordBreak: 'break-all', maxWidth: '500px', lineHeight: '1.4' }}>
              ✓ CERTIFIED — TX: <br/>
              <a href={savedCertResult.sepolia_url as string} target="_blank" rel="noreferrer" style={{color: '#3B9EFF', textDecoration: 'underline'}}>
                {savedCertResult.tx_hash as string} ↗
              </a>
            </div>
          )}
          {certError && (
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#FFAA00', maxWidth: '400px', textAlign: 'center' }}>
              ⚠ {certError}
            </div>
          )}

          {/* Download PDF */}
          <button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            style={{ padding: '10px 24px', background: 'transparent', color: '#445060', border: '1px solid #1A2520', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '11px', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', cursor: downloadingPdf ? 'wait' : 'pointer', transition: 'all 0.2s ease' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#E8EDF2'; e.currentTarget.style.borderColor = '#445060'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#445060'; e.currentTarget.style.borderColor = '#1A2520'; }}
          >
            {downloadingPdf ? 'GENERATING PDF...' : '↓ DOWNLOAD PDF REPORT'}
          </button>

          {/* Proceed CTA */}
          <button
            onClick={() => navigate('/constitution')}
            style={{ padding: '14px 32px', background: '#00FF88', color: '#000', border: 'none', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '12px', fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', transition: 'opacity 0.2s ease, transform 0.15s ease' }}
            onMouseEnter={e => { e.currentTarget.style.opacity = '0.9'; e.currentTarget.style.transform = 'scale(1.02)'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)'; }}
          >
            CONTINUE TO CONSTITUTION SETUP →
          </button>
          <div style={{ marginTop: '4px', fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#1A2520' }}>Certificate ID: {cert?.certificateId}</div>
        </div>

      </div>
    </PageTransition>
  );
};
