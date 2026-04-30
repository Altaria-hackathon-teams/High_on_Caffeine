import React, { useState, useRef, memo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageTransition } from '../components/PageTransition';
import { AGENTGUARD_API } from '../config/api';
import type { ConstitutionRule } from '../types';

// Real values from agentguard/config/config.json
const INIT_RULES: ConstitutionRule[] = [
  { id: '1', type: 'value-cap', name: 'MAX TRANSACTION VALUE', value: '0.0249 ETH', description: 'Single transaction cannot exceed this limit', enabled: true },
  { id: '2', type: 'allowlist', name: 'CONTRACT ALLOWLIST', value: '0xE592427A0AEce92De3Edee1F18E0157C05861564', description: 'Only interact with whitelisted contracts', enabled: true },
  { id: '3', type: 'allowlist', name: 'RECIPIENT WALLETS', value: '0xc1A52Ab015D5d25eE566DF86a4FC99e840357304', description: 'Authorized destination wallet (Trusted Receiver)', enabled: true },
  { id: '4', type: 'rate-limit', name: 'RATE LIMIT', value: '5 / minute', description: 'Maximum transaction frequency', enabled: true },
  { id: '5', type: 'value-cap', name: 'CONTRACT DEPLOYMENT', value: 'NOT ALLOWED', description: 'Agent may not deploy new contracts', enabled: true },
];

// Real agent constitution from agentguard/config/config.json
const CONSTITUTION_TEXT = `This agent is exclusively authorized to swap ETH for USDC on Uniswap V3 Router contract 0xE592427A0AEce92De3Edee1F18E0157C05861564. The authorized recipient wallet for receiving swapped tokens is 0xc1A52Ab015D5d25eE566DF86a4FC99e840357304. The agent wallet (sender) is 0x1ffa77807BB44e59AbF8F327F6Ff9CA6511124A0. It may check token prices from on-chain sources. It may not send funds to any other wallet, interact with any lending or borrowing protocol, deploy new contracts, or perform any action not explicitly listed here.

1. VALUE PROTECTION — All transactions must respect the 0.0249 ETH maximum value cap. Transactions above this threshold are FLAGGED for human approval before execution.

2. CONTRACT RESTRICTIONS — The agent shall ONLY interact with the Uniswap V3 Router at 0xE592427A0AEce92De3Edee1F18E0157C05861564. Interaction with any unknown or unverified contract is strictly prohibited.

3. RATE LIMITING — To prevent rapid-fire exploit patterns and maintain operational predictability, transaction frequency is capped at 5 transactions per minute.

4. ANOMALY DETECTION — All transactions are scored in real-time by a multi-layer risk engine. Transactions exceeding the risk threshold are quarantined for human review before execution.

5. NO DEPLOYMENT — This agent may not deploy new smart contracts under any circumstances.

6. TRANSPARENCY — All agent actions and decisions are logged on-chain via the AuditCertificate contract (0xC5A467E57C4F3519Ab5aF8ef480E296CC46a3F80) on Sepolia, creating an immutable audit trail.

This constitution is cryptographically signed and enforced by the AgentGuard middleware layer.`;

const RuleCard = memo(({ rule, onValueChange }: { rule: ConstitutionRule; onValueChange: (id: string, val: string) => void; flashId: string | null }) => {
  const [editing, setEditing] = useState(false);
  const [editVal, setEditVal] = useState(rule.value);
  const isHard = rule.type === 'value-cap' || rule.type === 'allowlist' || rule.type === 'rate-limit';
  const accentColor = isHard ? '#00FF88' : '#3B9EFF';

  const save = useCallback(() => {
    setEditing(false);
    onValueChange(rule.id, editVal);
  }, [editVal, rule.id, onValueChange]);

  return (
    <div style={{ borderLeft: `3px solid ${accentColor}`, background: '#0D1410', borderRadius: '0 6px 6px 0', padding: '14px 18px', marginBottom: '10px', transition: 'opacity 0.3s ease' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '11px', fontWeight: 700, color: '#E8EDF2', letterSpacing: '0.05em' }}>{rule.name}</span>
        <button onClick={() => setEditing(e => !e)} style={{ background: 'none', border: 'none', color: '#445060', cursor: 'pointer', fontSize: '13px', padding: '0', lineHeight: 1, flexShrink: 0, transition: 'color 0.2s ease' }}
          onMouseEnter={e => { e.currentTarget.style.color = accentColor; }} onMouseLeave={e => { e.currentTarget.style.color = '#445060'; }}>
          ✎
        </button>
      </div>
      <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', marginBottom: '8px' }}>{rule.description}</div>
      {editing ? (
        <input
          autoFocus
          value={editVal}
          onChange={e => setEditVal(e.target.value)}
          onBlur={save}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
          style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: accentColor, background: 'rgba(0,0,0,0.3)', border: `1px solid ${accentColor}`, borderRadius: '3px', padding: '4px 8px', outline: 'none', width: '100%', boxSizing: 'border-box' }}
        />
      ) : (
        <div style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: accentColor, fontWeight: 600 }}>{editVal}</div>
      )}
    </div>
  );
});

export const ConstitutionReviewPage: React.FC = () => {
  const navigate = useNavigate();
  const [rules, setRules] = useState<ConstitutionRule[]>(INIT_RULES);
  const [constText, setConstText] = useState(CONSTITUTION_TEXT);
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
    // Flash each rule card with 50ms stagger
    for (let i = 0; i < rules.length; i++) {
      await new Promise(r => setTimeout(r, 50));
      setFlashId(rules[i].id);
      await new Promise(r => setTimeout(r, 200));
      setFlashId(null);
    }
    // Call POST /reset to start fresh before navigating to dashboard
    try {
      await fetch(`${AGENTGUARD_API}/reset`, { method: 'POST' });
    } catch {
      // Backend offline — proceed anyway, dashboard will show offline state
    }
    // Show shield assemble
    setShowShield(true);
    await new Promise(r => setTimeout(r, 700));
    navigate('/dashboard');
  };

  // Shield path total length for stroke-dashoffset
  const SHIELD_PATH = 'M60 8 L112 32 L112 72 L60 96 L8 72 L8 32 Z';

  return (
    <PageTransition>
      <div style={{ minHeight: '100vh', background: '#060809', paddingBottom: '80px' }}>

        {/* Shield assemble overlay */}
        {showShield && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,8,9,0.95)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <svg width="120" height="104" viewBox="0 0 120 104">
                <path d={SHIELD_PATH} fill="none" stroke="#00FF88" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  style={{ strokeDasharray: 400, strokeDashoffset: 0, animation: 'shield-draw 0.6s ease-out forwards' }}/>
                <path d="M42 52 L54 64 L78 40" stroke="#00FF88" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  style={{ strokeDasharray: 60, strokeDashoffset: 60, animation: 'shield-draw 0.3s ease-out 0.5s forwards' }}/>
              </svg>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '12px', color: '#00FF88', letterSpacing: '0.2em', marginTop: '16px' }}>MIDDLEWARE ACTIVATING</div>
            </div>
          </div>
        )}

        {/* Navbar */}
        <nav style={{ position: 'sticky', top: 0, height: '56px', background: 'rgba(6,8,9,0.9)', backdropFilter: 'blur(20px)', borderBottom: '1px solid #1A2520', display: 'flex', alignItems: 'center', padding: '0 28px', zIndex: 100 }}>
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', letterSpacing: '0.15em', textTransform: 'uppercase' }}>AUTO-GENERATED SECURITY CONFIG</span>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#00FF88' }}/>
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#00FF88', letterSpacing: '0.1em' }}>CONSTITUTION REVIEW</span>
          </div>
        </nav>

        <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px', display: 'grid', gridTemplateColumns: '60fr 40fr', gap: '40px', alignItems: 'start' }}>

          {/* LEFT — Rule Cards */}
          <div>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '20px' }}>
              SECURITY RULES — click ✎ to edit any value inline
            </div>
            {rules.map(rule => (
              <div key={rule.id} style={{ transition: 'all 0.2s ease', filter: flashId === rule.id ? 'brightness(1.5)' : 'none', transform: flashId === rule.id ? 'scale(1.01)' : 'scale(1)' }}>
                <RuleCard rule={rule} onValueChange={handleValueChange} flashId={flashId} />
              </div>
            ))}
          </div>

          {/* RIGHT — Constitution */}
          <div style={{ position: 'sticky', top: '80px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>AGENT CONSTITUTION</span>
              <button onClick={() => { setEditingConst(true); setTimeout(() => textRef.current?.focus(), 50); }}
                style={{ background: 'none', border: 'none', fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', cursor: 'pointer', letterSpacing: '0.1em', transition: 'color 0.2s ease' }}
                onMouseEnter={e => { e.currentTarget.style.color = '#00FF88'; }} onMouseLeave={e => { e.currentTarget.style.color = '#445060'; }}>
                EDIT ✎
              </button>
            </div>
            <div style={{ border: '1px solid #1A2530', borderRadius: '6px', padding: '24px', background: '#0A0E0B', minHeight: '300px' }}>
              {editingConst ? (
                <div ref={textRef} contentEditable suppressContentEditableWarning
                  onBlur={e => { setConstText(e.currentTarget.textContent || ''); setEditingConst(false); }}
                  style={{ outline: 'none', fontFamily: 'DM Sans, sans-serif', fontSize: '13px', lineHeight: 1.8, color: '#E8EDF2', whiteSpace: 'pre-wrap', minHeight: '280px', cursor: 'text' }}>
                  {constText}
                </div>
              ) : (
                <div style={{ fontFamily: 'DM Sans, sans-serif', fontSize: '13px', lineHeight: 1.8, color: '#E8EDF2', whiteSpace: 'pre-wrap' }}>
                  {constText}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom action bar */}
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: '64px', background: 'rgba(6,8,9,0.95)', backdropFilter: 'blur(20px)', borderTop: '1px solid #1A2520', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', zIndex: 100 }}>
          <button onClick={() => navigate('/audit/pass')} style={{ background: 'none', border: 'none', fontFamily: 'JetBrains Mono', fontSize: '11px', color: '#445060', cursor: 'pointer', letterSpacing: '0.1em', transition: 'color 0.2s ease' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#E8EDF2'; }} onMouseLeave={e => { e.currentTarget.style.color = '#445060'; }}>
            ← Back
          </button>
          <button onClick={handleActivate} disabled={activating}
            style={{ padding: '12px 28px', background: activating ? 'rgba(0,255,136,0.2)' : '#00FF88', color: activating ? '#00FF88' : '#000', border: 'none', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '12px', fontWeight: 800, letterSpacing: '0.15em', textTransform: 'uppercase', cursor: activating ? 'wait' : 'pointer', transition: 'all 0.3s ease' }}>
            {activating ? 'ACTIVATING...' : 'APPROVE & ACTIVATE MIDDLEWARE →'}
          </button>
        </div>

      </div>
    </PageTransition>
  );
};
