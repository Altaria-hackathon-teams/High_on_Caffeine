import React, { useState, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
import type { Vulnerability } from '../types';

const SEV_COLORS: Record<string, string> = {
  critical: '#FF3B3B', high: '#FF6B35', medium: '#FFAA00', low: '#7FDBCA',
};
const SEV_BG: Record<string, string> = {
  critical: 'rgba(255,59,59,0.08)', high: 'rgba(255,107,53,0.08)', medium: 'rgba(255,170,0,0.08)', low: 'rgba(127,219,202,0.08)',
};

const VulnerabilityCard = memo(({ vuln }: { vuln: Vulnerability }) => {
  const [expanded, setExpanded] = useState(false);
  const color = SEV_COLORS[vuln.severity];

  return (
    <div style={{ borderLeft: `3px solid ${color}`, background: SEV_BG[vuln.severity], borderRadius: '0 6px 6px 0', marginBottom: '12px', overflow: 'hidden', transition: 'all 0.2s ease' }}>
      <div style={{ padding: '16px 20px', cursor: 'pointer' }} onClick={() => setExpanded(e => !e)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', fontWeight: 700, padding: '3px 8px', borderRadius: '3px', background: color + '22', color, letterSpacing: '0.08em', border: `1px solid ${color}44`, textTransform: 'uppercase' }}>
            {vuln.severity}
          </span>
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', fontWeight: 700, color: '#E8EDF2' }}>{vuln.name}</span>
          {vuln.location && <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', marginLeft: 'auto' }}>{vuln.location}</span>}
          <span style={{ color: '#445060', fontSize: '16px', marginLeft: vuln.location ? '0' : 'auto', flexShrink: 0 }}>{expanded ? '−' : '+'}</span>
        </div>
        <p style={{ fontFamily: 'DM Sans, sans-serif', fontSize: '13px', color: '#7FDBCA', margin: 0, lineHeight: 1.5 }}>{vuln.description}</p>
      </div>

      {expanded && (
        <div style={{ borderTop: `1px solid ${color}22`, background: 'rgba(0,0,0,0.2)', padding: '16px 20px' }}>
          <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#FFAA00', letterSpacing: '0.1em', marginBottom: '12px', textTransform: 'uppercase' }}>⚠ EXPLOIT STORY</div>
          <p style={{ fontFamily: 'DM Sans, sans-serif', fontSize: '13px', color: '#E8EDF2', lineHeight: 1.7, marginBottom: '16px' }}>{vuln.exploitStory}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px' }}>
            {vuln.attackSteps.map((step, i) => (
              <div key={i} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <span style={{ fontFamily: 'JetBrains Mono', fontSize: '11px', color: color, fontWeight: 700, flexShrink: 0 }}>0{i + 1}</span>
                <span style={{ fontFamily: 'JetBrains Mono', fontSize: '11px', color: '#7FDBCA' }}>{step}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '24px' }}>
            <div><div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', marginBottom: '4px' }}>EST. LOSS (ETH)</div>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '16px', color: '#FF3B3B', fontWeight: 700 }}>{vuln.estimatedLossETH} ETH</div>
            </div>
            <div><div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', marginBottom: '4px' }}>EST. LOSS (USD)</div>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '16px', color: '#FF3B3B', fontWeight: 700 }}>${vuln.estimatedLossUSD.toLocaleString()}</div>
            </div>
            <div><div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', marginBottom: '4px' }}>FUNCTION</div>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: '#7FDBCA' }}>{vuln.affectedFunction}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export const AuditFailPage: React.FC = () => {
  const navigate = useNavigate();
  const { auditReport } = useApp();
  const vulns = auditReport?.vulnerabilities ?? [];

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  vulns.forEach(v => { counts[v.severity]++; });

  return (
    <PageTransition>
      <div style={{ minHeight: '100vh', background: '#060809', paddingBottom: '60px' }}>

        {/* Red banner */}
        <div className="animate-banner-pulse" style={{ background: '#6B0000', borderBottom: '1px solid #8B0000', padding: '14px 28px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '18px' }}>⚠</span>
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: '12px', fontWeight: 700, color: '#fff', letterSpacing: '0.15em', textTransform: 'uppercase' }}>
            CRITICAL VULNERABILITIES DETECTED — CERTIFICATE DENIED
          </span>
        </div>

        <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px', display: 'grid', gridTemplateColumns: '60fr 40fr', gap: '32px', alignItems: 'start' }}>

          {/* LEFT — Vuln cards */}
          <div>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '20px' }}>
              {vulns.length} VULNERABILITIES FOUND
            </div>
            {vulns.map(v => <VulnerabilityCard key={v.id} vuln={v} />)}
          </div>

          {/* RIGHT — Sticky summary */}
          <div style={{ position: 'sticky', top: '24px' }}>
            <div style={{ background: '#0D1410', border: '1px solid #1A2520', borderRadius: '8px', padding: '24px' }}>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '20px' }}>AUDIT SUMMARY</div>

              {/* Severity breakdown */}
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '24px' }}>
                {Object.entries(counts).map(([sev, cnt]) => (
                  <div key={sev} style={{ textAlign: 'center' }}>
                    <div style={{ fontFamily: 'JetBrains Mono', fontSize: '24px', fontWeight: 700, color: SEV_COLORS[sev] }}>{cnt}</div>
                    <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{sev}</div>
                  </div>
                ))}
              </div>

              <div style={{ height: '1px', background: '#1A2520', marginBottom: '20px' }}/>

              {/* Certificate DENIED */}
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '8px' }}>CERTIFICATE STATUS</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}>
                <span style={{ fontSize: '16px' }}>✕</span>
                <span style={{ fontFamily: 'JetBrains Mono', fontSize: '18px', fontWeight: 700, color: '#FF3B3B' }}>DENIED</span>
              </div>

              {/* Locked cert card */}
              <div style={{ position: 'relative', background: '#060809', border: '1px solid #1A2520', borderRadius: '6px', padding: '20px', opacity: 0.5, overflow: 'hidden', marginBottom: '24px' }}>
                <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '8px' }}>PHANTOMAUDIT CERTIFICATE</div>
                <div style={{ fontFamily: 'JetBrains Mono', fontSize: '22px', color: '#1A2520', marginBottom: '8px' }}>⬡ WITHHELD</div>
                <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#1A2520' }}>Fix all critical issues to unlock</div>
                {/* DENIED stamp */}
                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%) rotate(-25deg)', fontFamily: 'JetBrains Mono', fontSize: '28px', fontWeight: 900, color: '#FF3B3B', opacity: 0.6, letterSpacing: '0.1em', border: '3px solid #FF3B3B', padding: '4px 12px', borderRadius: '4px', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
                  DENIED
                </div>
              </div>

              {/* CTA */}
              <button style={{ width: '100%', padding: '14px', background: 'rgba(255,170,0,0.1)', border: '1px solid #FFAA00', color: '#FFAA00', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '11px', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', cursor: 'pointer', transition: 'opacity 0.2s ease' }}
                onMouseEnter={e => { e.currentTarget.style.opacity = '0.8'; }} onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
                onClick={() => navigate('/')}>
                FIX ISSUES AND RE-SCAN
              </button>
            </div>

            <div style={{ textAlign: 'center', marginTop: '16px' }}>
              <button onClick={() => navigate('/')} style={{ background: 'none', border: 'none', fontFamily: 'JetBrains Mono', fontSize: '11px', color: '#445060', cursor: 'pointer', textDecoration: 'underline' }}>
                ← Back to Upload
              </button>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
};
