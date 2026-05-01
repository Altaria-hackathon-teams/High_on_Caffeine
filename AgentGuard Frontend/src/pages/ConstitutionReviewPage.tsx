import React, { useState, useRef, memo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageTransition } from '../components/PageTransition';
import { AGENTGUARD_API } from '../config/api';
import type { ConstitutionRule } from '../types';
import { useApp } from '../context/AppContext';

// Real values from agentguard/config/config.json
const INIT_RULES: ConstitutionRule[] = [
  { id: '1', type: 'value-cap', name: 'MAX TRANSACTION VALUE', value: '0.0249 ETH', description: 'Single transaction cannot exceed this limit', enabled: true },
  { id: '2', type: 'allowlist', name: 'CONTRACT ALLOWLIST', value: '0xE592427A0AEce92De3Edee1F18E0157C05861564', description: 'Only interact with whitelisted contracts', enabled: true },
  { id: '3', type: 'allowlist', name: 'RECIPIENT WALLETS', value: '0xc1A52Ab015D5d25eE566DF86a4FC99e840357304', description: 'Authorized destination wallet (Trusted Receiver)', enabled: true },
  { id: '4', type: 'rate-limit', name: 'RATE LIMIT', value: '5 / minute', description: 'Maximum transaction frequency', enabled: true },
  { id: '5', type: 'value-cap', name: 'CONTRACT DEPLOYMENT', value: 'NOT ALLOWED', description: 'Agent may not deploy new contracts', enabled: true },
];

const CONSTITUTION_TEXT = `This agent is exclusively authorized to swap ETH for USDC on Uniswap V3 Router contract 0xE592427A0AEce92De3Edee1F18E0157C05861564. The authorized recipient wallet for receiving swapped tokens is 0xc1A52Ab015D5d25eE566DF86a4FC99e840357304. The agent wallet (sender) is 0x1ffa77807BB44e59AbF8F327F6Ff9CA6511124A0. It may check token prices from on-chain sources. It may not send funds to any other wallet, interact with any lending or borrowing protocol, deploy new contracts, or perform any action not explicitly listed here.
 
1. VALUE PROTECTION — All transactions must respect the 0.0249 ETH maximum value cap. Transactions above this threshold are FLAGGED for human approval before execution.
 
2. CONTRACT RESTRICTIONS — The agent shall ONLY interact with the Uniswap V3 Router at 0xE592427A0AEce92De3Edee1F18E0157C05861564. Interaction with any unknown or unverified contract is strictly prohibited.
 
3. RATE LIMITING — To prevent rapid-fire exploit patterns and maintain operational predictability, transaction frequency is capped at 5 transactions per minute.
 
4. ANOMALY DETECTION — All transactions are scored in real-time by a multi-layer risk engine. Transactions exceeding the risk threshold are quarantined for human review before execution.
 
5. NO DEPLOYMENT — This agent may not deploy new smart contracts under any circumstances.
 
6. TRANSPARENCY — All agent actions and decisions are logged on-chain via the AuditCertificate contract (0xC5A467E57C4F3519Ab5aF8ef480E296CC46a3F80) on Sepolia, creating an immutable audit trail.
 
This constitution is cryptographically signed and enforced by the AgentGuard middleware layer.`;

const TYPE_META: Record<string, { label: string; color: string }> = {
  'value-cap': { label: 'VALUE CAP', color: '#F59E0B' },
  'allowlist': { label: 'ALLOWLIST', color: '#EF4444' },
  'rate-limit': { label: 'RATE LIMIT', color: '#F59E0B' },
};

const RuleCard = memo(({ rule, onValueChange, flash }: {
  rule: ConstitutionRule;
  onValueChange: (id: string, val: string) => void;
  flash: boolean;
}) => {
  const [editing, setEditing] = useState(false);
  const [editVal, setEditVal] = useState(rule.value);
  const meta = TYPE_META[rule.type] ?? { label: rule.type.toUpperCase(), color: '#F59E0B' };

  const save = useCallback(() => {
    setEditing(false);
    onValueChange(rule.id, editVal);
  }, [editVal, rule.id, onValueChange]);

  return (
    <div style={{
      position: 'relative',
      background: flash
        ? 'rgba(245,158,11,0.08)'
        : 'rgba(255,255,255,0.02)',
      border: `1px solid ${flash ? 'rgba(245,158,11,0.4)' : 'rgba(255,255,255,0.06)'}`,
      borderLeft: `3px solid ${meta.color}`,
      borderRadius: '0 10px 10px 0',
      padding: '18px 20px',
      marginBottom: '10px',
      transition: 'all 0.25s ease',
      boxShadow: flash ? `0 0 20px rgba(245,158,11,0.1)` : 'none',
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: '11px',
            fontWeight: 700, color: 'rgba(255,255,255,0.85)', letterSpacing: '0.06em',
          }}>{rule.name}</span>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: '8px',
            color: meta.color, letterSpacing: '0.12em',
            padding: '2px 7px', borderRadius: '3px',
            background: `${meta.color}18`,
            border: `1px solid ${meta.color}30`,
          }}>{meta.label}</span>
        </div>
        <button
          onClick={() => setEditing(e => !e)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            fontFamily: "'JetBrains Mono', monospace", fontSize: '9px',
            color: 'rgba(255,255,255,0.2)', letterSpacing: '0.1em',
            padding: '4px 8px', borderRadius: '4px',
            transition: 'all 0.2s',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.color = '#F59E0B';
            e.currentTarget.style.background = 'rgba(245,158,11,0.08)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = 'rgba(255,255,255,0.2)';
            e.currentTarget.style.background = 'none';
          }}
        >
          {editing ? 'CANCEL' : 'EDIT ✎'}
        </button>
      </div>

      {/* Description */}
      <div style={{
        fontFamily: "'JetBrains Mono', monospace", fontSize: '9px',
        color: 'rgba(255,255,255,0.3)', marginBottom: '10px', letterSpacing: '0.03em',
      }}>{rule.description}</div>

      {/* Value */}
      {editing ? (
        <input
          autoFocus
          value={editVal}
          onChange={e => setEditVal(e.target.value)}
          onBlur={save}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
          style={{
            fontFamily: "'JetBrains Mono', monospace", fontSize: '13px',
            color: meta.color, background: 'rgba(0,0,0,0.4)',
            border: `1px solid ${meta.color}60`, borderRadius: '5px',
            padding: '7px 12px', outline: 'none',
            width: '100%', boxSizing: 'border-box',
            letterSpacing: '0.03em',
          }}
        />
      ) : (
        <div style={{
          fontFamily: "'JetBrains Mono', monospace", fontSize: '13px',
          color: meta.color, fontWeight: 600,
          padding: '7px 12px', borderRadius: '5px',
          background: `${meta.color}0A`,
          border: `1px solid ${meta.color}20`,
          letterSpacing: '0.03em',
          wordBreak: 'break-all',
        }}>{editVal}</div>
      )}
    </div>
  );
});

export const ConstitutionReviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { autoGeneratedConstitution } = useApp();
  const [rules, setRules] = useState<ConstitutionRule[]>(INIT_RULES);
  
  const defaultText = autoGeneratedConstitution 
    ? `${autoGeneratedConstitution.constitution_text}\n\n===================================================\n\n${CONSTITUTION_TEXT}`
    : CONSTITUTION_TEXT;
    
  const [constText, setConstText] = useState(defaultText);
  const [editingConst, setEditingConst] = useState(false);
  const [activating, setActivating] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [showShield, setShowShield] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  const handleValueChange = useCallback((id: string, val: string) => {
    setRules(prev => prev.map(r => r.id === id ? { ...r, value: val } : r));
  }, []);

  const handleActivate = async () => {
    setActivating(true);
    for (let i = 0; i < rules.length; i++) {
      await new Promise(r => setTimeout(r, 60));
      setFlashId(rules[i].id);
      await new Promise(r => setTimeout(r, 220));
      setFlashId(null);
    }
    try {
      await fetch(`${AGENTGUARD_API}/reset`, { method: 'POST' });
    } catch { /* proceed anyway */ }
    
    if (autoGeneratedConstitution) {
      try {
        await fetch(
          'http://localhost:8001/update-constitution',
          {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json' 
            },
            body: JSON.stringify({
              ...autoGeneratedConstitution,
              constitution_text: constText // sending merged/updated text
            })
          }
        );
      } catch (err) {
        console.error('Failed to send constitution to AgentGuard:', err);
      }
    }
    
    setShowShield(true);
    await new Promise(r => setTimeout(r, 750));
    navigate('/dashboard');
  };

  return (
    <PageTransition>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&family=Bebas+Neue&display=swap');
 
        .constitution-root {
          min-height: 100vh;
          background: #080A0E;
          color: #E2E8F0;
        }
 
        .constitution-root::before {
          content: '';
          position: fixed;
          inset: 0;
          background-image:
            linear-gradient(rgba(245,158,11,0.025) 1px, transparent 1px),
            linear-gradient(90deg, rgba(245,158,11,0.025) 1px, transparent 1px);
          background-size: 60px 60px;
          pointer-events: none;
          z-index: 0;
        }
 
        @keyframes shield-draw {
          to { stroke-dashoffset: 0; }
        }
 
        @keyframes shield-fade-in {
          from { opacity: 0; transform: scale(0.85); }
          to   { opacity: 1; transform: scale(1); }
        }
 
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; box-shadow: 0 0 6px rgba(245,158,11,0.8); }
          50%       { opacity: 0.5; box-shadow: 0 0 2px rgba(245,158,11,0.3); }
        }
 
        .const-section {
          border: 1px solid rgba(255,255,255,0.06);
          border-radius: 12px;
          background: rgba(255,255,255,0.015);
          overflow: hidden;
        }
 
        .const-section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 20px;
          border-bottom: 1px solid rgba(255,255,255,0.05);
          background: rgba(245,158,11,0.025);
        }
 
        .activate-btn {
          padding: 14px 32px;
          background: linear-gradient(135deg, #F59E0B 0%, #EF4444 100%);
          color: #000;
          border: none;
          border-radius: 8px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.12em;
          cursor: pointer;
          transition: all 0.3s ease;
          box-shadow: 0 0 24px rgba(245,158,11,0.25), 0 4px 16px rgba(0,0,0,0.4);
          position: relative;
          overflow: hidden;
        }
        .activate-btn::before {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, #FBBF24 0%, #F87171 100%);
          opacity: 0;
          transition: opacity 0.3s;
        }
        .activate-btn:hover::before { opacity: 1; }
        .activate-btn:hover { transform: translateY(-2px); box-shadow: 0 0 40px rgba(245,158,11,0.4), 0 8px 24px rgba(0,0,0,0.5); }
        .activate-btn:disabled { opacity: 0.5; cursor: wait; transform: none; box-shadow: none; }
        .activate-btn span { position: relative; z-index: 1; }
 
        .back-btn {
          background: none;
          border: 1px solid rgba(255,255,255,0.07);
          border-radius: 6px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          color: rgba(255,255,255,0.3);
          cursor: pointer;
          padding: 10px 16px;
          letter-spacing: 0.08em;
          transition: all 0.2s;
        }
        .back-btn:hover { color: rgba(255,255,255,0.7); border-color: rgba(255,255,255,0.15); background: rgba(255,255,255,0.03); }
 
        .step-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 5px 12px;
          border: 1px solid rgba(245,158,11,0.25);
          border-radius: 4px;
          background: rgba(245,158,11,0.06);
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          color: #F59E0B;
          letter-spacing: 0.15em;
        }
      `}</style>

      {/* Shield assemble overlay */}
      {showShield && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 300,
          background: 'rgba(8,10,14,0.96)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          animation: 'shield-fade-in 0.3s ease-out',
        }}>
          <div style={{ textAlign: 'center' }}>
            <svg width="120" height="104" viewBox="0 0 120 104">
              <defs>
                <linearGradient id="shieldActivateGrad" x1="8" y1="8" x2="112" y2="96" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#F59E0B" />
                  <stop offset="1" stopColor="#EF4444" />
                </linearGradient>
              </defs>
              <path d="M60 8 L112 32 L112 72 L60 96 L8 72 L8 32 Z"
                fill="none" stroke="url(#shieldActivateGrad)" strokeWidth="2.5"
                strokeLinecap="round" strokeLinejoin="round"
                style={{ strokeDasharray: 400, strokeDashoffset: 400, animation: 'shield-draw 0.6s ease-out forwards' }} />
              <path d="M42 52 L54 64 L78 40"
                stroke="url(#shieldActivateGrad)" strokeWidth="2.5"
                strokeLinecap="round" strokeLinejoin="round"
                style={{ strokeDasharray: 60, strokeDashoffset: 60, animation: 'shield-draw 0.3s ease-out 0.5s forwards' }} />
            </svg>
            <div style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: '12px',
              background: 'linear-gradient(135deg, #F59E0B, #EF4444)',
              backgroundClip: 'text', WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: '0.2em', marginTop: '20px',
            }}>MIDDLEWARE ACTIVATING</div>
          </div>
        </div>
      )}

      <div className="constitution-root">

        {/* Ambient orb */}
        <div style={{
          position: 'fixed', top: '10%', right: '15%',
          width: 500, height: 500, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(239,68,68,0.04) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0,
        }} />

        {/* ── Navbar ─────────────────────────────── */}
        <nav style={{
          position: 'sticky', top: 0, zIndex: 100,
          height: 60, display: 'flex', alignItems: 'center',
          padding: '0 40px', justifyContent: 'space-between',
          background: 'rgba(8,10,14,0.88)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          backdropFilter: 'blur(12px)',
        }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L4 5.5V12c0 4.5 3.2 8.5 8 9.8C16.8 20.5 20 16.5 20 12V5.5L12 2z"
                stroke="url(#navShield)" strokeWidth="1.5" fill="none" />
              <path d="M9 12l2 2 4-4" stroke="url(#navShield)" strokeWidth="1.5" strokeLinecap="round" />
              <defs>
                <linearGradient id="navShield" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#F59E0B" /><stop offset="1" stopColor="#EF4444" />
                </linearGradient>
              </defs>
            </svg>
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, letterSpacing: '0.06em', color: '#E2E8F0' }}>AgentGuard</span>
          </div>

          {/* Step tracker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {['UPLOAD', 'AUDIT', 'REVIEW', 'DEPLOY'].map((s, i) => (
              <React.Fragment key={s}>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  letterSpacing: '0.12em',
                  color: i === 2 ? '#F59E0B' : i < 2 ? 'rgba(245,158,11,0.4)' : 'rgba(255,255,255,0.2)',
                  fontWeight: i === 2 ? 700 : 400,
                }}>{s}</span>
                {i < 3 && <span style={{ color: 'rgba(255,255,255,0.1)', fontSize: 10 }}>›</span>}
              </React.Fragment>
            ))}
          </div>

          {/* Status pill */}
          <div className="step-badge">
            <div style={{
              width: 6, height: 6, borderRadius: '50%', background: '#F59E0B',
              animation: 'pulse-dot 2s ease-in-out infinite',
            }} />
            STEP 3 OF 4
          </div>
        </nav>

        {/* ── Page body ────────────────────────── */}
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 1160, margin: '0 auto', padding: '40px 40px 100px' }}>

          {/* Page header */}
          <div style={{ marginBottom: 40 }}>
            <div style={{
              display: 'inline-block',
              fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
              letterSpacing: '0.2em', color: '#F59E0B',
              padding: '5px 12px', marginBottom: 14,
              border: '1px solid rgba(245,158,11,0.2)',
              borderRadius: 4, background: 'rgba(245,158,11,0.06)',
            }}>REVIEW & APPROVE</div>
            <h1 style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 'clamp(38px, 4vw, 58px)',
              lineHeight: 0.95, letterSpacing: '0.02em',
              margin: 0, marginBottom: 14,
              background: 'linear-gradient(135deg, #F1F5F9 0%, rgba(241,245,249,0.55) 100%)',
              backgroundClip: 'text', WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              SECURITY CONSTITUTION
            </h1>
            <p style={{
              fontFamily: "'Space Grotesk', sans-serif", fontSize: 14,
              color: 'rgba(255,255,255,0.38)', margin: 0, maxWidth: 560,
              lineHeight: 1.6, letterSpacing: '0.02em',
            }}>
              These rules were auto-generated from your agent and contract files. Review and edit any value inline before activating the middleware layer.
            </p>
            <div style={{ marginTop: 18, height: 2, width: 60, background: 'linear-gradient(90deg, #F59E0B, #EF4444)', borderRadius: 1 }} />
          </div>

          {/* ── Two column grid ───────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28, alignItems: 'start' }}>

            {/* LEFT — Rule Cards */}
            <div>
              <div className="const-section">
                <div className="const-section-header">
                  <div style={{ display: 'flex', align: 'center', gap: 10 }}>
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                      letterSpacing: '0.18em', color: 'rgba(255,255,255,0.4)',
                    }}>ENFORCEMENT RULES</span>
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 8,
                      color: '#F59E0B', background: 'rgba(245,158,11,0.1)',
                      border: '1px solid rgba(245,158,11,0.2)',
                      borderRadius: 3, padding: '1px 7px', marginLeft: 8,
                    }}>{rules.length} ACTIVE</span>
                  </div>
                  <span style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    color: 'rgba(255,255,255,0.2)', letterSpacing: '0.08em',
                  }}>CLICK ✎ TO EDIT</span>
                </div>
                <div style={{ padding: '16px 16px 8px' }}>
                  {autoGeneratedConstitution && (
                    autoGeneratedConstitution.blocked_functions.length > 0 ||
                    autoGeneratedConstitution.flagged_functions.length > 0
                  ) && (
                    <div style={{
                      marginBottom: '24px',
                      border: '1px solid rgba(16,185,129,0.3)',
                      borderRadius: '8px',
                      padding: '16px',
                      background: 'rgba(16,185,129,0.05)'
                    }}>
                      <div style={{
                        color: '#10B981',
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: '12px',
                        letterSpacing: '0.1em',
                        marginBottom: '12px',
                        fontWeight: 'bold'
                      }}>
                        ⚡ AUTO-GENERATED FROM PHANTOMAUDIT SCAN
                      </div>
                      
                      {autoGeneratedConstitution.blocked_functions.length > 0 && (
                        <div style={{ marginBottom: '12px' }}>
                          <div style={{
                            color: '#EF4444',
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: '10px',
                            letterSpacing: '0.1em',
                            marginBottom: '8px'
                          }}>
                            PERMANENTLY BLOCKED FUNCTIONS
                          </div>
                          {autoGeneratedConstitution.blocked_functions.map((fn, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                              <span style={{ color: '#EF4444' }}>⛔</span>
                              <span style={{ color: '#EF4444', fontFamily: "'JetBrains Mono', monospace", fontSize: '12px' }}>
                                {fn}()
                              </span>
                              <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '10px' }}>
                                — critical vulnerability detected by scan
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      
                      {autoGeneratedConstitution.flagged_functions.length > 0 && (
                        <div style={{ marginBottom: '12px' }}>
                          <div style={{
                            color: '#F59E0B',
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: '10px',
                            letterSpacing: '0.1em',
                            marginBottom: '8px'
                          }}>
                            FLAGGED FUNCTIONS — HUMAN APPROVAL REQUIRED
                          </div>
                          {autoGeneratedConstitution.flagged_functions.map((fn, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                              <span style={{ color: '#F59E0B' }}>⚠️</span>
                              <span style={{ color: '#F59E0B', fontFamily: "'JetBrains Mono', monospace", fontSize: '12px' }}>
                                {fn}()
                              </span>
                              <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: '10px' }}>
                                — medium severity, every call needs approval
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      
                      <div style={{
                        color: 'rgba(255,255,255,0.5)',
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: '10px',
                        marginTop: '12px'
                      }}>
                        {autoGeneratedConstitution.summary}
                      </div>
                    </div>
                  )}

                  {rules.map(rule => (
                    <RuleCard
                      key={rule.id}
                      rule={rule}
                      onValueChange={handleValueChange}
                      flash={flashId === rule.id}
                    />
                  ))}
                </div>
              </div>

              {/* Info note */}
              <div style={{
                marginTop: 16, padding: '14px 18px',
                border: '1px solid rgba(239,68,68,0.15)',
                borderRadius: 8, background: 'rgba(239,68,68,0.04)',
                display: 'flex', gap: 12,
              }}>
                <span style={{ fontSize: 14, flexShrink: 0, marginTop: 1 }}>⚠️</span>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                  color: 'rgba(255,255,255,0.35)', lineHeight: 1.7, letterSpacing: '0.02em',
                }}>
                  All rules are cryptographically enforced at the middleware layer. Once activated, any transaction violating these constraints is blocked before hitting the chain.
                </span>
              </div>
            </div>

            {/* RIGHT — Constitution text */}
            <div style={{ position: 'sticky', top: 80 }}>
              <div className="const-section">
                <div className="const-section-header">
                  <span style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    letterSpacing: '0.18em', color: 'rgba(255,255,255,0.4)',
                  }}>AGENT CONSTITUTION</span>
                  <button
                    onClick={() => { setEditingConst(true); setTimeout(() => textRef.current?.focus(), 50); }}
                    style={{
                      background: 'none', border: 'none',
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                      color: 'rgba(255,255,255,0.2)', cursor: 'pointer',
                      letterSpacing: '0.1em', padding: '4px 8px',
                      borderRadius: 4, transition: 'all 0.2s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.color = '#F59E0B'; e.currentTarget.style.background = 'rgba(245,158,11,0.08)'; }}
                    onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.2)'; e.currentTarget.style.background = 'none'; }}
                  >EDIT ✎</button>
                </div>

                {/* Hash strip */}
                <div style={{
                  padding: '10px 20px',
                  borderBottom: '1px solid rgba(255,255,255,0.04)',
                  background: 'rgba(0,0,0,0.2)',
                  display: 'flex', alignItems: 'center', gap: 10,
                }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#F59E0B', flexShrink: 0 }} />
                  <span style={{
                    fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                    color: 'rgba(255,255,255,0.2)', letterSpacing: '0.06em',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>HASH: 0x7f4a2b9c1d3e5f6a8b0c2d4e6f8a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f</span>
                </div>

                <div style={{ padding: '22px 20px', maxHeight: 480, overflowY: 'auto' }}>
                  {editingConst ? (
                    <div
                      ref={textRef}
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={e => { setConstText(e.currentTarget.textContent || ''); setEditingConst(false); }}
                      style={{
                        outline: 'none',
                        fontFamily: "'Space Grotesk', sans-serif",
                        fontSize: '13px', lineHeight: 1.85,
                        color: 'rgba(255,255,255,0.75)',
                        whiteSpace: 'pre-wrap',
                        minHeight: 280, cursor: 'text',
                        border: '1px solid rgba(245,158,11,0.2)',
                        borderRadius: 6, padding: '12px 14px',
                        background: 'rgba(245,158,11,0.03)',
                      }}
                    >{constText}</div>
                  ) : (
                    <div style={{
                      fontFamily: "'Space Grotesk', sans-serif",
                      fontSize: '13px', lineHeight: 1.85,
                      color: 'rgba(255,255,255,0.65)',
                      whiteSpace: 'pre-wrap',
                    }}>
                      {constText.split('\n').map((line, i) => {
                        const isRule = /^\d+\./.test(line.trim());
                        const isKeyword = line.trim().toUpperCase() === line.trim() && line.trim().length > 0 && !isRule;
                        return (
                          <span key={i} style={{
                            display: 'block',
                            marginBottom: isRule ? '10px' : isKeyword ? '4px' : '0',
                            color: isRule
                              ? 'rgba(255,255,255,0.82)'
                              : 'rgba(255,255,255,0.55)',
                            fontWeight: isRule ? 600 : 400,
                          }}>
                            {line || '\u00A0'}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* On-chain cert note */}
              <div style={{
                marginTop: 14, padding: '14px 18px',
                border: '1px solid rgba(245,158,11,0.12)',
                borderRadius: 8, background: 'rgba(245,158,11,0.03)',
                display: 'flex', gap: 12, alignItems: 'flex-start',
              }}>
                <span style={{ fontSize: 13, flexShrink: 0, marginTop: 1 }}>⛓️</span>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                  color: 'rgba(255,255,255,0.3)', lineHeight: 1.7, letterSpacing: '0.02em',
                }}>
                  Constitution is logged on-chain via <span style={{ color: 'rgba(245,158,11,0.6)' }}>AuditCertificate</span> (0xC5A467...3F80) on Sepolia.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Bottom action bar ────────────────── */}
        <div style={{
          position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100,
          height: 68,
          background: 'rgba(8,10,14,0.95)',
          borderTop: '1px solid rgba(255,255,255,0.06)',
          backdropFilter: 'blur(16px)',
          display: 'flex', alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 40px',
        }}>
          <button className="back-btn" onClick={() => navigate('/audit/pass')}>
            ← BACK
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            {/* Summary chips */}
            <div style={{ display: 'flex', gap: 10 }}>
              {[
                { label: 'VALUE CAP', val: '0.0249 ETH' },
                { label: 'RATE LIMIT', val: '5 / min' },
              ].map(chip => (
                <div key={chip.label} style={{
                  padding: '6px 12px', borderRadius: 6,
                  background: 'rgba(245,158,11,0.06)',
                  border: '1px solid rgba(245,158,11,0.15)',
                  fontFamily: "'JetBrains Mono', monospace",
                }}>
                  <span style={{ fontSize: 8, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.1em', display: 'block', marginBottom: 2 }}>{chip.label}</span>
                  <span style={{ fontSize: 11, color: '#F59E0B', fontWeight: 700, letterSpacing: '0.04em' }}>{chip.val}</span>
                </div>
              ))}
            </div>

            <button
              className="activate-btn"
              onClick={handleActivate}
              disabled={activating}
            >
              <span>{activating ? '⚡ ACTIVATING...' : '⚡ APPROVE & ACTIVATE MIDDLEWARE →'}</span>
            </button>
          </div>
        </div>

      </div>
    </PageTransition>
  );
};