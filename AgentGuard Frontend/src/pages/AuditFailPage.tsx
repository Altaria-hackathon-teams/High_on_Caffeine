import React, { useState, useEffect, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
import type { Vulnerability } from '../types';

const SEV_META: Record<string, { color: string; bg: string; border: string }> = {
  critical: { color: '#EF4444', bg: 'rgba(239,68,68,0.06)', border: 'rgba(239,68,68,0.18)' },
  high: { color: '#F59E0B', bg: 'rgba(245,158,11,0.06)', border: 'rgba(245,158,11,0.18)' },
  medium: { color: '#FBBF24', bg: 'rgba(251,191,36,0.05)', border: 'rgba(251,191,36,0.15)' },
  low: { color: 'rgba(255,255,255,0.45)', bg: 'rgba(255,255,255,0.03)', border: 'rgba(255,255,255,0.08)' },
};

// ── Exploit story parser ─────────────────────────────────────────────────────
// Groq returns a structured string with these section headers (from STORY_TEMPLATE):
//   SETUP:
//   THE ATTACK — STEP BY STEP:   (may also appear as "THE ATTACK:")
//   THE DAMAGE:
//   THE PROOF:
// Steps inside the attack section follow "Step N:" pattern.

interface ParsedStory {
  setup: string;
  steps: string[];          // parsed individual step lines
  attackRaw: string;        // fallback if step parsing fails
  damage: string;
  proof: string;
  unknown: string;          // anything that didn't match a known section
}

function parseExploitStory(raw: string): ParsedStory {
  const result: ParsedStory = { setup: '', steps: [], attackRaw: '', damage: '', proof: '', unknown: '' };
  if (!raw) return result;

  // Split on known section headers — case-insensitive, flexible whitespace
  const sectionRegex = /\n?(SETUP|THE ATTACK(?:\s*[—–-]\s*STEP BY STEP)?|THE DAMAGE|THE PROOF)\s*:/gi;

  const parts: { header: string; body: string }[] = [];
  let lastIndex = 0;
  let lastHeader = '';
  let match: RegExpExecArray | null;

  const rx = new RegExp(sectionRegex.source, 'gi');
  while ((match = rx.exec(raw)) !== null) {
    if (lastHeader) {
      parts.push({ header: lastHeader, body: raw.slice(lastIndex, match.index).trim() });
    } else if (match.index > 0) {
      // Content before first header
      result.unknown = raw.slice(0, match.index).trim();
    }
    lastHeader = match[1].toUpperCase();
    lastIndex = rx.lastIndex;
  }
  if (lastHeader) {
    parts.push({ header: lastHeader, body: raw.slice(lastIndex).trim() });
  }

  // If nothing parsed (no headers found), put everything in unknown
  if (parts.length === 0) {
    result.unknown = raw.trim();
    return result;
  }

  for (const { header, body } of parts) {
    if (header.startsWith('SETUP')) {
      result.setup = body;
    } else if (header.startsWith('THE ATTACK')) {
      result.attackRaw = body;
      // Parse "Step N: ..." lines
      const stepRegex = /Step\s+\d+\s*:\s*/gi;
      const stepSplit = body.split(stepRegex).map(s => s.trim()).filter(Boolean);
      // stepSplit[0] might be a preamble before Step 1, skip if very short
      result.steps = stepSplit.length > 1
        ? stepSplit.filter(s => s.length > 8)
        : body.split('\n').map(l => l.replace(/^[-•*]\s*/, '').trim()).filter(l => l.length > 6);
    } else if (header.startsWith('THE DAMAGE')) {
      result.damage = body;
    } else if (header.startsWith('THE PROOF')) {
      result.proof = body;
    }
  }

  return result;
}

// ── Structured exploit story renderer ───────────────────────────────────────

const ExploitStoryBlock = ({ story, color, border, bg }: {
  story: string;
  color: string;
  border: string;
  bg: string;
}) => {
  const parsed = parseExploitStory(story);
  const hasStructure = parsed.setup || parsed.steps.length > 0 || parsed.damage || parsed.proof;

  // Fallback: if Groq didn't follow the template, render raw text cleanly
  if (!hasStructure) {
    return (
      <p style={{
        fontFamily: "'Space Grotesk', sans-serif", fontSize: 13,
        color: 'rgba(255,255,255,0.65)', lineHeight: 1.8,
        margin: 0, whiteSpace: 'pre-wrap',
      }}>{parsed.unknown || story}</p>
    );
  }

  const sectionLabelStyle: React.CSSProperties = {
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: '0.18em',
    color: 'rgba(255,255,255,0.25)',
    textTransform: 'uppercase',
    marginBottom: 8,
  };

  const bodyTextStyle: React.CSSProperties = {
    fontFamily: "'Space Grotesk', sans-serif",
    fontSize: 13,
    color: 'rgba(255,255,255,0.65)',
    lineHeight: 1.75,
    margin: 0,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

      {/* SETUP */}
      {parsed.setup && (
        <div style={{
          padding: '14px 16px', borderRadius: 8,
          background: 'rgba(255,255,255,0.025)',
          border: '1px solid rgba(255,255,255,0.06)',
        }}>
          <div style={sectionLabelStyle}>⬡ Setup</div>
          <p style={bodyTextStyle}>{parsed.setup}</p>
        </div>
      )}

      {/* ATTACK STEPS */}
      {parsed.steps.length > 0 && (
        <div style={{
          padding: '14px 16px', borderRadius: 8,
          background: bg,
          border: `1px solid ${border}`,
        }}>
          <div style={{ ...sectionLabelStyle, color }}>⚡ The Attack — Step by Step</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {parsed.steps.map((step, i) => (
              <div key={i} style={{
                display: 'flex', gap: 14, alignItems: 'flex-start',
                paddingBottom: i < parsed.steps.length - 1 ? 10 : 0,
                borderBottom: i < parsed.steps.length - 1 ? `1px solid ${border}` : 'none',
              }}>
                {/* Step number */}
                <div style={{
                  flexShrink: 0,
                  width: 26, height: 26,
                  borderRadius: '50%',
                  background: `${color}18`,
                  border: `1px solid ${border}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 9, fontWeight: 700, color,
                  marginTop: 1,
                }}>
                  {String(i + 1).padStart(2, '0')}
                </div>
                {/* Step text */}
                <span style={{
                  fontFamily: "'Space Grotesk', sans-serif",
                  fontSize: 13, color: 'rgba(255,255,255,0.7)',
                  lineHeight: 1.7, flex: 1,
                }}>{step}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* If steps weren't parseable but attackRaw exists, show raw attack block */}
      {parsed.steps.length === 0 && parsed.attackRaw && (
        <div style={{
          padding: '14px 16px', borderRadius: 8,
          background: bg, border: `1px solid ${border}`,
        }}>
          <div style={{ ...sectionLabelStyle, color }}>⚡ The Attack</div>
          <p style={bodyTextStyle}>{parsed.attackRaw}</p>
        </div>
      )}

      {/* DAMAGE + PROOF — side by side when both exist */}
      {(parsed.damage || parsed.proof) && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: parsed.damage && parsed.proof ? '1fr 1fr' : '1fr',
          gap: 10,
        }}>
          {parsed.damage && (
            <div style={{
              padding: '14px 16px', borderRadius: 8,
              background: 'rgba(239,68,68,0.04)',
              border: '1px solid rgba(239,68,68,0.14)',
            }}>
              <div style={{ ...sectionLabelStyle, color: '#EF4444' }}>💀 The Damage</div>
              <p style={{ ...bodyTextStyle, color: 'rgba(255,255,255,0.6)' }}>{parsed.damage}</p>
            </div>
          )}
          {parsed.proof && (
            <div style={{
              padding: '14px 16px', borderRadius: 8,
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid rgba(255,255,255,0.06)',
            }}>
              <div style={sectionLabelStyle}>🔍 On-Chain Proof</div>
              <p style={{ ...bodyTextStyle, color: 'rgba(255,255,255,0.5)' }}>{parsed.proof}</p>
            </div>
          )}
        </div>
      )}

      {/* Any unmatched content */}
      {parsed.unknown && (
        <p style={{ ...bodyTextStyle, color: 'rgba(255,255,255,0.45)' }}>{parsed.unknown}</p>
      )}
    </div>
  );
};

// ── Vulnerability card ───────────────────────────────────────────────────────

const VulnerabilityCard = memo(({ vuln, index }: { vuln: Vulnerability; index: number }) => {
  const [expanded, setExpanded] = useState(false);
  const meta = SEV_META[vuln.severity] ?? SEV_META.low;

  return (
    <div style={{
      borderLeft: `3px solid ${meta.color}`,
      background: expanded ? meta.bg : 'rgba(255,255,255,0.015)',
      borderRadius: '0 10px 10px 0',
      marginBottom: '10px',
      overflow: 'hidden',
      border: `1px solid ${expanded ? meta.border : 'rgba(255,255,255,0.06)'}`,
      borderLeft: `3px solid ${meta.color}`,
      transition: 'all 0.25s ease',
    }}>
      {/* Header row */}
      <div
        style={{ padding: '16px 20px', cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setExpanded(e => !e)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <span style={{
            fontFamily: "'Bebas Neue', sans-serif", fontSize: 18,
            color: 'rgba(255,255,255,0.15)', lineHeight: 1, flexShrink: 0,
          }}>{String(index + 1).padStart(2, '0')}</span>

          <span style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
            fontWeight: 700, padding: '3px 8px', borderRadius: 4,
            background: meta.bg, color: meta.color,
            border: `1px solid ${meta.border}`,
            letterSpacing: '0.1em', textTransform: 'uppercase', flexShrink: 0,
          }}>{vuln.severity}</span>

          <span style={{
            fontFamily: "'Space Grotesk', sans-serif", fontSize: 13,
            fontWeight: 700, color: 'rgba(255,255,255,0.85)', flex: 1,
          }}>{vuln.name}</span>

          {vuln.location && (
            <span style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
              color: 'rgba(255,255,255,0.25)', letterSpacing: '0.04em',
            }}>{vuln.location}</span>
          )}

          <div style={{
            width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: expanded ? meta.bg : 'rgba(255,255,255,0.04)',
            border: `1px solid ${expanded ? meta.border : 'rgba(255,255,255,0.06)'}`,
            color: expanded ? meta.color : 'rgba(255,255,255,0.3)',
            fontSize: 14, fontWeight: 700,
            transition: 'all 0.2s ease',
          }}>
            {expanded ? '−' : '+'}
          </div>
        </div>

        <p style={{
          fontFamily: "'Space Grotesk', sans-serif", fontSize: 13,
          color: 'rgba(255,255,255,0.45)', margin: 0, lineHeight: 1.6,
          paddingLeft: 36,
        }}>{vuln.description}</p>
      </div>

      {/* Expanded body */}
      {expanded && (
        <div style={{
          borderTop: `1px solid ${meta.border}`,
          background: 'rgba(0,0,0,0.25)',
          padding: '20px',
        }}>

          {/* Exploit story header badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <span style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
              color: '#F59E0B', letterSpacing: '0.15em',
              padding: '3px 8px', borderRadius: 4,
              background: 'rgba(245,158,11,0.08)',
              border: '1px solid rgba(245,158,11,0.2)',
            }}>⚠ EXPLOIT STORY</span>
            <div style={{
              flex: 1, height: 1,
              background: 'linear-gradient(90deg, rgba(245,158,11,0.15), transparent)',
            }} />
          </div>

          {/* Structured story */}
          <ExploitStoryBlock
            story={vuln.exploitStory}
            color={meta.color}
            border={meta.border}
            bg={meta.bg}
          />

          {/* Divider */}
          <div style={{
            height: 1,
            background: `linear-gradient(90deg, transparent, ${meta.border}, transparent)`,
            margin: '20px 0',
          }} />

          {/* Loss metrics — unchanged */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            {[
              { label: 'EST. LOSS (ETH)', value: `${vuln.estimatedLossETH} ETH`, alert: true },
              { label: 'EST. LOSS (USD)', value: `$${vuln.estimatedLossUSD.toLocaleString()}`, alert: true },
              { label: 'FUNCTION', value: vuln.affectedFunction, alert: false },
            ].map(({ label, value, alert }) => (
              <div key={label} style={{
                padding: '10px 14px', borderRadius: 7,
                background: alert ? 'rgba(239,68,68,0.06)' : 'rgba(255,255,255,0.02)',
                border: `1px solid ${alert ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.06)'}`,
              }}>
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 8,
                  color: 'rgba(255,255,255,0.25)', letterSpacing: '0.12em', marginBottom: 5,
                }}>{label}</div>
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 13,
                  color: alert ? '#EF4444' : 'rgba(255,255,255,0.65)', fontWeight: 700,
                }}>{value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

// ── Page ─────────────────────────────────────────────────────────────────────

export const AuditFailPage: React.FC = () => {
  const navigate = useNavigate();
  const { auditReport } = useApp();
  const [mounted, setMounted] = useState(false);
  const vulns = auditReport?.vulnerabilities ?? [];

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(t);
  }, []);

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  vulns.forEach(v => { if (v.severity in counts) counts[v.severity as keyof typeof counts]++; });

  const hasCritical = counts.critical > 0;

  return (
    <PageTransition>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&family=Bebas+Neue&display=swap');
 
        .fail-root {
          min-height: 100vh;
          background: #080A0E;
          color: #E2E8F0;
          position: relative;
        }
 
        .fail-root::before {
          content: '';
          position: fixed; inset: 0;
          background-image:
            linear-gradient(rgba(239,68,68,0.02) 1px, transparent 1px),
            linear-gradient(90deg, rgba(239,68,68,0.02) 1px, transparent 1px);
          background-size: 60px 60px;
          pointer-events: none; z-index: 0;
        }
 
        @keyframes banner-pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.75; }
        }
 
        @keyframes denied-stamp {
          0%   { opacity: 0; transform: translate(-50%,-50%) rotate(-20deg) scale(1.3); }
          60%  { opacity: 0.7; transform: translate(-50%,-50%) rotate(-15deg) scale(0.95); }
          100% { opacity: 0.55; transform: translate(-50%,-50%) rotate(-15deg) scale(1); }
        }
 
        @keyframes fade-up {
          from { opacity:0; transform: translateY(12px); }
          to   { opacity:1; transform: translateY(0); }
        }
 
        .fade-up { animation: fade-up 0.5s ease forwards; }
        .d1 { animation-delay: 0.05s; opacity: 0; }
        .d2 { animation-delay: 0.15s; opacity: 0; }
        .d3 { animation-delay: 0.28s; opacity: 0; }
        .d4 { animation-delay: 0.42s; opacity: 0; }
 
        .rescan-btn {
          width: 100%;
          padding: 16px 24px;
          background: linear-gradient(135deg, #F59E0B 0%, #EF4444 100%);
          color: #000; border: none; border-radius: 10px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px; font-weight: 800; letter-spacing: 0.12em;
          cursor: pointer; transition: all 0.3s ease;
          box-shadow: 0 0 28px rgba(245,158,11,0.2), 0 4px 16px rgba(0,0,0,0.4);
          position: relative; overflow: hidden;
        }
        .rescan-btn::before {
          content: ''; position: absolute; inset: 0;
          background: linear-gradient(135deg, #FBBF24, #F87171);
          opacity: 0; transition: opacity 0.3s;
        }
        .rescan-btn:hover::before { opacity: 1; }
        .rescan-btn:hover { transform: translateY(-2px); box-shadow: 0 0 44px rgba(245,158,11,0.35), 0 8px 24px rgba(0,0,0,0.5); }
        .rescan-btn span { position: relative; z-index: 1; }
 
        .back-btn {
          background: none;
          border: 1px solid rgba(255,255,255,0.07); border-radius: 6px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; color: rgba(255,255,255,0.3);
          cursor: pointer; padding: 10px 16px;
          letter-spacing: 0.08em; transition: all 0.2s;
        }
        .back-btn:hover { color: rgba(255,255,255,0.7); border-color: rgba(255,255,255,0.15); background: rgba(255,255,255,0.03); }
 
        .summary-card {
          background: rgba(255,255,255,0.015);
          border: 1px solid rgba(255,255,255,0.06);
          border-radius: 12px;
          overflow: hidden;
        }
 
        .summary-card-header {
          padding: 14px 20px;
          border-bottom: 1px solid rgba(255,255,255,0.05);
          background: rgba(239,68,68,0.03);
          display: flex; align-items: center; justify-content: space-between;
        }
      `}</style>

      <div className="fail-root">

        {/* Ambient orbs */}
        <div style={{
          position: 'fixed', top: '15%', left: '30%',
          width: 500, height: 500, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(239,68,68,0.05) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0,
        }} />
        <div style={{
          position: 'fixed', bottom: '10%', right: '10%',
          width: 400, height: 400, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(245,158,11,0.04) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0,
        }} />

        {/* ── Navbar ── */}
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
                stroke="url(#failNavShield)" strokeWidth="1.5" fill="none" />
              <path d="M9 12l2 2 4-4" stroke="url(#failNavShield)" strokeWidth="1.5" strokeLinecap="round" />
              <defs>
                <linearGradient id="failNavShield" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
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
                  color: i === 1 ? '#EF4444' : i < 1 ? 'rgba(245,158,11,0.4)' : 'rgba(255,255,255,0.2)',
                  fontWeight: i === 1 ? 700 : 400,
                }}>{s}</span>
                {i < 3 && <span style={{ color: 'rgba(255,255,255,0.1)', fontSize: 10 }}>›</span>}
              </React.Fragment>
            ))}
          </div>

          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '5px 12px',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: 4, background: 'rgba(239,68,68,0.06)',
            fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
            color: '#EF4444', letterSpacing: '0.15em',
          }}>
            <div style={{
              width: 6, height: 6, borderRadius: '50%', background: '#EF4444',
              boxShadow: '0 0 6px rgba(239,68,68,0.8)',
              animation: 'banner-pulse 1.5s ease-in-out infinite',
            }} />
            CERT DENIED
          </div>
        </nav>

        {/* ── Critical banner ── */}
        <div style={{
          background: 'linear-gradient(90deg, rgba(239,68,68,0.12), rgba(239,68,68,0.06), transparent)',
          borderBottom: '1px solid rgba(239,68,68,0.2)',
          padding: '12px 40px',
          display: 'flex', alignItems: 'center', gap: 14,
          position: 'relative', zIndex: 1,
          animation: 'banner-pulse 2s ease-in-out infinite',
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M12 2L2 19h20L12 2z" stroke="#EF4444" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M12 9v5M12 16.5v.5" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: 11,
            fontWeight: 700, color: '#EF4444', letterSpacing: '0.15em',
          }}>
            CRITICAL VULNERABILITIES DETECTED — PHANTOMAUDIT CERTIFICATE DENIED
          </span>
          <span style={{
            marginLeft: 'auto',
            fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
            color: 'rgba(239,68,68,0.5)', letterSpacing: '0.1em',
          }}>{vulns.length} ISSUES FOUND</span>
        </div>

        {/* ── Page body ── */}
        <div style={{
          position: 'relative', zIndex: 1,
          maxWidth: 1160, margin: '0 auto',
          padding: '40px 40px 80px',
          display: 'grid', gridTemplateColumns: '1fr 380px',
          gap: 28, alignItems: 'start',
        }}>

          {/* LEFT — Vulnerability list */}
          <div>
            <div className="fade-up d1" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
              <div style={{
                display: 'inline-block',
                fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                letterSpacing: '0.2em', color: '#EF4444',
                padding: '5px 12px', marginBottom: 14,
                border: '1px solid rgba(239,68,68,0.2)',
                borderRadius: 4, background: 'rgba(239,68,68,0.06)',
              }}>VULNERABILITY REPORT</div>
            </div>

            <h2 className="fade-up d2" style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 'clamp(32px, 3.5vw, 50px)',
              lineHeight: 0.95, letterSpacing: '0.02em',
              margin: '0 0 10px',
              background: 'linear-gradient(135deg, #F1F5F9 0%, rgba(241,245,249,0.5) 100%)',
              backgroundClip: 'text', WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              {vulns.length} VULNERABILIT{vulns.length === 1 ? 'Y' : 'IES'} FOUND
            </h2>
            <p className="fade-up d3" style={{
              fontFamily: "'Space Grotesk', sans-serif", fontSize: 14,
              color: 'rgba(255,255,255,0.35)', margin: '0 0 28px',
              lineHeight: 1.6, letterSpacing: '0.02em',
            }}>
              Your contract failed security analysis. Expand each finding to see the exploit story and estimated financial impact.
            </p>
            <div style={{ height: 2, width: 60, background: 'linear-gradient(90deg, #EF4444, #F59E0B)', borderRadius: 1, marginBottom: 28 }} />

            <div className="fade-up d4">
              {vulns.map((v, i) => (
                <VulnerabilityCard key={v.id} vuln={v} index={i} />
              ))}
              {vulns.length === 0 && (
                <div style={{
                  padding: '40px 24px', textAlign: 'center',
                  border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10,
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
                  color: 'rgba(255,255,255,0.25)', letterSpacing: '0.1em',
                }}>NO VULNERABILITY DATA AVAILABLE</div>
              )}
            </div>
          </div>

          {/* RIGHT — Sticky summary panel */}
          <div style={{ position: 'sticky', top: 80 }}>
            <div className="summary-card">
              <div className="summary-card-header">
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  letterSpacing: '0.18em', color: 'rgba(255,255,255,0.4)',
                }}>AUDIT SUMMARY</span>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 8,
                  color: '#EF4444', background: 'rgba(239,68,68,0.1)',
                  border: '1px solid rgba(239,68,68,0.2)',
                  borderRadius: 3, padding: '2px 7px',
                }}>FAILED</span>
              </div>

              <div style={{ padding: '20px' }}>
                {/* Severity breakdown */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 20 }}>
                  {(Object.entries(counts) as [string, number][]).map(([sev, cnt]) => {
                    const m = SEV_META[sev] ?? SEV_META.low;
                    return (
                      <div key={sev} style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        padding: '12px 6px', borderRadius: 8,
                        background: cnt > 0 ? m.bg : 'rgba(255,255,255,0.02)',
                        border: `1px solid ${cnt > 0 ? m.border : 'rgba(255,255,255,0.05)'}`,
                        gap: 4,
                      }}>
                        <span style={{
                          fontFamily: "'Bebas Neue', sans-serif", fontSize: 26,
                          color: cnt > 0 ? m.color : 'rgba(255,255,255,0.15)', lineHeight: 1,
                        }}>{cnt}</span>
                        <span style={{
                          fontFamily: "'JetBrains Mono', monospace", fontSize: 7,
                          color: 'rgba(255,255,255,0.25)', letterSpacing: '0.1em',
                          textTransform: 'uppercase',
                        }}>{sev}</span>
                      </div>
                    );
                  })}
                </div>

                <div style={{ height: 1, background: 'linear-gradient(90deg, transparent, rgba(239,68,68,0.12), transparent)', margin: '0 0 20px' }} />

                <div style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  color: 'rgba(255,255,255,0.25)', letterSpacing: '0.15em',
                  textTransform: 'uppercase', marginBottom: 10,
                }}>CERTIFICATE STATUS</div>

                {/* Locked cert card */}
                <div style={{
                  position: 'relative', overflow: 'hidden',
                  padding: '20px 20px 18px',
                  borderRadius: 10, marginBottom: 20,
                  background: 'rgba(239,68,68,0.03)',
                  border: '1px solid rgba(239,68,68,0.15)',
                  opacity: 0.75,
                }}>
                  <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0, height: 2,
                    background: 'linear-gradient(90deg, #EF4444, rgba(239,68,68,0.2))',
                  }} />
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    color: 'rgba(255,255,255,0.2)', letterSpacing: '0.12em', marginBottom: 10,
                  }}>PHANTOMAUDIT CERTIFICATE</div>
                  <div style={{
                    fontFamily: "'Bebas Neue', sans-serif", fontSize: 20,
                    color: 'rgba(255,255,255,0.12)', marginBottom: 6, letterSpacing: '0.04em',
                  }}>⬡ WITHHELD</div>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    color: 'rgba(255,255,255,0.15)', lineHeight: 1.5,
                  }}>Resolve all critical and high severity{'\n'}issues to unlock certification.</div>
                  <div style={{
                    position: 'absolute', top: '50%', left: '50%',
                    transform: 'translate(-50%, -50%) rotate(-16deg)',
                    fontFamily: "'Bebas Neue', sans-serif", fontSize: 32,
                    color: '#EF4444', opacity: 0,
                    letterSpacing: '0.08em',
                    border: '3px solid #EF4444', padding: '4px 14px',
                    borderRadius: 4, whiteSpace: 'nowrap', pointerEvents: 'none',
                    lineHeight: 1,
                    animation: 'denied-stamp 0.5s cubic-bezier(0.22,1,0.36,1) 0.3s forwards',
                  }}>DENIED</div>
                </div>

                {hasCritical && (
                  <div style={{
                    padding: '10px 14px', borderRadius: 8, marginBottom: 16,
                    background: 'rgba(239,68,68,0.05)',
                    border: '1px solid rgba(239,68,68,0.15)',
                    display: 'flex', gap: 10, alignItems: 'flex-start',
                  }}>
                    <span style={{ fontSize: 13, flexShrink: 0 }}>🔒</span>
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                      color: 'rgba(255,255,255,0.35)', lineHeight: 1.7, letterSpacing: '0.02em',
                    }}>
                      {counts.critical} critical issue{counts.critical > 1 ? 's' : ''} must be resolved before AgentGuard can issue a certificate.
                    </span>
                  </div>
                )}

                <button className="rescan-btn" onClick={() => navigate('/')}>
                  <span>⚡ FIX ISSUES AND RE-SCAN →</span>
                </button>

                <div style={{ textAlign: 'center', marginTop: 12 }}>
                  <button className="back-btn" onClick={() => navigate('/')}>
                    ← Back to Upload
                  </button>
                </div>
              </div>
            </div>

            {/* Tips card */}
            <div style={{
              marginTop: 14, padding: '16px 18px',
              border: '1px solid rgba(245,158,11,0.12)',
              borderRadius: 10, background: 'rgba(245,158,11,0.025)',
            }}>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                color: 'rgba(255,255,255,0.25)', letterSpacing: '0.15em',
                marginBottom: 12,
              }}>COMMON FIXES</div>
              {[
                'Use ReentrancyGuard on payable functions',
                'Validate msg.sender for privileged calls',
                'Avoid tx.origin for authentication',
                'Use SafeMath or Solidity ≥0.8 overflow checks',
              ].map((tip, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 8, alignItems: 'flex-start' }}>
                  <span style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 8,
                    color: '#F59E0B', marginTop: 1, flexShrink: 0,
                  }}>→</span>
                  <span style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    color: 'rgba(255,255,255,0.35)', lineHeight: 1.6, letterSpacing: '0.02em',
                  }}>{tip}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
};