import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
import { RiskScoreGauge, LayerStatusRow } from '../components/Gauges';
import { TransactionFeed, AlertJail } from '../components/Feeds';
import { AGENTGUARD_API } from '../config/api';
import type { Transaction, Alert, SecurityLayer } from '../types';

// ─── Data adapters (backend JSON → frontend types) ──────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapApiTxToTransaction(apiTx: any, index: number): Transaction {
  const verdict = apiTx.final_verdict;
  const isResolved = apiTx.jail_status === 'resolved';
  const isFlagged = verdict === 'FLAGGED';
  const isPending = verdict === 'PENDING_APPROVAL';
  const fn: string = apiTx.action?.function ?? 'CALL';
  const contract: string = apiTx.action?.contract ?? '0x0000000000000000000000000000000000000000';
  
  let status: Transaction['status'] = 'pass';
  if (isResolved) {
    status = apiTx.human_decision === 'reject' ? 'blocked' : 'pass';
  } else {
    status = verdict === 'PASS' ? 'pass' : isFlagged ? 'flagged' : isPending ? 'pending' : 'pass';
  }

  return {
    id: `tx-${index}-${apiTx.timestamp ?? Date.now()}`,
    timestamp: new Date(apiTx.timestamp ?? Date.now()),
    actionType: fn.toUpperCase().slice(0, 12),
    targetContract: contract,
    value: apiTx.action?.value_eth ?? 0,
    status,
    riskScore: apiTx.risk_score ?? apiTx.layer2?.risk_score ?? 0,
    protocol: contract.slice(0, 10) + '...',
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapFlaggedToAlert(item: any, index: number): Alert {
  const flaggedBy = item.flagged_by ?? '';
  const layer: 1 | 2 | 3 = flaggedBy === 'layer1' ? 1 : flaggedBy === 'layer2' ? 2 : 3;
  const jailStatus: string = item.jail_status ?? 'pending';
  const humanDecision: string | null = item.human_decision ?? null;
  const status: 'pending' | 'approved' | 'rejected' =
    jailStatus === 'resolved'
      ? humanDecision === 'approve' ? 'approved' : 'rejected'
      : 'pending';
  const alertType: 'safe' | 'flagged' = item.alert_type === 'safe' ? 'safe' : 'flagged';
  const ts = new Date(item.timestamp ?? Date.now());
  return {
    id: `alert-${index}-${item.timestamp ?? Date.now()}`,
    transactionId: `tx-${item.timestamp}`,
    layer,
    riskScore: item.risk_score ?? item.layer2?.risk_score ?? 5,
    reasoning: item.reason ?? (alertType === 'safe' ? 'All middleware layers passed — click Approve to execute on-chain.' : 'Flagged by middleware'),
    llmReasoning: item.layer3?.reason ?? undefined,
    action: item.action?.function ?? 'CALL',
    valueETH: item.action?.value_eth ?? 0,
    targetContract: item.action?.contract ?? '0x000...',
    timestamp: ts,
    expiresAt: new Date(ts.getTime() + 600_000),
    status,
    alertType,
    recipient: item.action?.recipient ?? undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function deriveLayersFromLatestTx(apiTx: any): SecurityLayer[] {
  if (!apiTx) return INIT_LAYERS;
  const layersRun: string[] = apiTx.layers_run ?? [];
  const l1verdict: string = apiTx.layer1?.verdict ?? 'PASS';
  const l2verdict: string = apiTx.layer2?.verdict ?? 'PASS';
  const l3verdict: string = apiTx.layer3?.verdict ?? 'SAFE';

  const ranL1 = layersRun.length === 0 || layersRun.includes('L1');
  const ranL2 = layersRun.includes('L2');
  const ranL3 = layersRun.includes('L3');

  return [
    {
      layer: 1, name: 'Hard Rules Check', shortName: 'L1HARD RULES', lastCheck: new Date(),
      status: !ranL1 ? 'pass' : l1verdict === 'PASS' ? 'pass' : 'fail',
      description: apiTx.layer1?.reason ?? 'Constitution rule compliance',
      lastRunMs: 12,
    },
    {
      layer: 2, name: 'Anomaly Detection', shortName: ranL2 ? 'L2ANOMALY SCAN' : 'L2NOT RUN', lastCheck: new Date(),
      status: !ranL2 ? 'pass' : l2verdict === 'PASS' ? 'pass' : 'fail',
      description: ranL2 ? (apiTx.layer2?.reason ?? `Risk score: ${apiTx.layer2?.risk_score ?? 0}`) : 'Not reached — stopped at L1',
      lastRunMs: ranL2 ? 38 : 0,
    },
    {
      layer: 3, name: 'LLM Intent Check', shortName: ranL3 ? 'L3LLM INTENT' : 'L3NOT RUN', lastCheck: new Date(),
      status: !ranL3 ? 'pass' : l3verdict === 'SAFE' ? 'pass' : 'fail',
      description: ranL3 ? (apiTx.layer3?.reason ?? 'Semantic intent verification') : 'Not reached — stopped at L2',
      lastRunMs: ranL3 ? 94 : 0,
    },
  ];
}

const INIT_LAYERS: SecurityLayer[] = [
  { layer: 1, name: 'Hard Rules Check', shortName: 'HARD RULES', lastCheck: new Date(), status: 'pending', description: 'Waiting for first transaction...', lastRunMs: 0 },
  { layer: 2, name: 'Anomaly Detection', shortName: 'ANOMALY SCAN', lastCheck: new Date(), status: 'pending', description: 'Waiting for first transaction...', lastRunMs: 0 },
  { layer: 3, name: 'LLM Intent Check', shortName: 'LLM INTENT', lastCheck: new Date(), status: 'pending', description: 'Waiting for first transaction...', lastRunMs: 0 },
];

// ─── DashboardPage ──────────────────────────────────────────────────────────

export const DashboardPage: React.FC = () => {
  const { agentData, clearTransactions, targetAmountETH } = useApp();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [layers, setLayers] = useState<SecurityLayer[]>(INIT_LAYERS);
  const [riskScore, setRiskScore] = useState(agentData?.riskScore ?? 0);
  const [blocked, setBlocked] = useState(0);
  const [ethSecured, setEthSecured] = useState(0);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [loadingDemo, setLoadingDemo] = useState<'safe' | 'attack' | null>(null);
  const [lastApproveTx, setLastApproveTx] = useState<{ hash: string; url: string } | null>(null);

  const knownTxIds = useRef<Set<string>>(new Set());

  // ── Polling: risk score ───────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`${AGENTGUARD_API}/risk-score`);
        if (!res.ok) throw new Error('offline');
        const data = await res.json();
        if (!cancelled) { setRiskScore(data.score ?? 0); setBackendOnline(true); }
      } catch {
        if (!cancelled) setBackendOnline(false);
      }
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  // ── Polling: transactions ─────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`${AGENTGUARD_API}/transactions`);
        if (!res.ok) throw new Error('offline');
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const data: { transactions: any[] } = await res.json();
        if (cancelled) return;
        const apiTxs = data.transactions ?? [];
        const newTxs: Transaction[] = [];
        apiTxs.forEach((apiTx, i) => {
          const mapped = mapApiTxToTransaction(apiTx, i);
          if (!knownTxIds.current.has(mapped.id)) {
            knownTxIds.current.add(mapped.id);
            newTxs.push(mapped);
          }
        });
        if (newTxs.length > 0) {
          setTransactions(prev => [...newTxs, ...prev].slice(0, 200));
        }
      } catch { /* silently handle */ }
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Polling: flagged ──────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`${AGENTGUARD_API}/flagged`);
        if (!res.ok) throw new Error('offline');
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const data: { flagged: any[] } = await res.json();
        if (cancelled) return;
        const flaggedList = data.flagged ?? [];
        const mappedAlerts: Alert[] = flaggedList.map(mapFlaggedToAlert);
        setAlerts(mappedAlerts);
        const rejectedList = flaggedList.filter((f: any) => f.jail_status === 'resolved' && f.human_decision === 'reject');
        setBlocked(rejectedList.length);
        const securedEth = rejectedList.reduce((sum: number, f: any) => sum + (f.action?.value_eth ?? 0), 0);
        setEthSecured(parseFloat(securedEth.toFixed(6)));
        if (flaggedList.length > 0) setLayers(deriveLayersFromLatestTx(flaggedList[flaggedList.length - 1]));
      } catch { /* silently handle */ }
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  // ── Approve / Reject ──────────────────────────────────────────────────────
  const handleApprove = useCallback(async (id: string) => {
    const index = parseInt(id.split('-')[1], 10);
    if (isNaN(index)) return;
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'approved' } : a));
    try {
      const res = await fetch(`${AGENTGUARD_API}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index, decision: 'approve' }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.tx_hash && data.sepolia_url) setLastApproveTx({ hash: data.tx_hash, url: data.sepolia_url });
      } else { console.error('Approve failed:', await res.text()); }
    } catch (err) { console.error('Approve error:', err); }
  }, []);

  const handleReject = useCallback(async (id: string) => {
    const index = parseInt(id.split('-')[1], 10);
    if (isNaN(index)) return;
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'rejected' } : a));
    setBlocked(b => b + 1);
    try {
      const res = await fetch(`${AGENTGUARD_API}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index, decision: 'reject' }),
      });
      if (!res.ok) console.error('Reject failed:', await res.text());
    } catch (err) { console.error('Reject error:', err); }
  }, []);

  // ── Demo buttons ──────────────────────────────────────────────────────────
  const handleSafeDemo = async () => {
    setLoadingDemo('safe');
    try {
      const demoValue = targetAmountETH && targetAmountETH > 0 ? targetAmountETH : 0.0000001;
      await fetch(`${AGENTGUARD_API}/demo/safe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value_eth: demoValue }),
      });
    } catch { /* backend offline */ }
    finally { setLoadingDemo(null); }
  };

  const handleAttackDemo = async () => {
    setLoadingDemo('attack');
    try {
      await fetch(`${AGENTGUARD_API}/demo/attack`, { method: 'POST' });
    } catch { /* backend offline */ }
    finally { setLoadingDemo(null); }
  };

  const agentName = agentData?.name ?? 'agent-alpha';
  const statusColor = backendOnline === null
    ? 'rgba(255,255,255,0.25)'
    : backendOnline ? '#00FF88' : '#EF4444';
  const statusLabel = backendOnline === null
    ? 'CONNECTING...'
    : backendOnline ? 'BACKEND ONLINE' : 'BACKEND OFFLINE';
  const hasPendingAlerts = alerts.some(a => a.status === 'pending');

  return (
    <PageTransition>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&family=Bebas+Neue&display=swap');

        .dash-root {
          min-height: 100vh;
          background: #080A0E;
          color: #E2E8F0;
          position: relative;
        }

        /* Same grid texture as AuditFailPage, green-tinted */
        .dash-root::before {
          content: '';
          position: fixed; inset: 0;
          background-image:
            linear-gradient(rgba(0,255,136,0.018) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,255,136,0.018) 1px, transparent 1px);
          background-size: 60px 60px;
          pointer-events: none;
          z-index: 0;
        }

        /* ── Keyframes — same names as AuditFailPage ── */
        @keyframes banner-pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.7; }
        }
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        @keyframes fade-up {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }

        .fade-up { animation: fade-up 0.5s ease forwards; }
        .d1 { animation-delay: 0.05s; opacity: 0; }
        .d2 { animation-delay: 0.15s; opacity: 0; }
        .d3 { animation-delay: 0.28s; opacity: 0; }
        .d4 { animation-delay: 0.42s; opacity: 0; }

        /* ── Navbar: exact AuditFailPage spec ── */
        .dash-nav {
          position: sticky;
          top: 0; z-index: 100;
          height: 60px;
          display: flex; align-items: center;
          padding: 0 40px;
          justify-content: space-between;
          background: rgba(8,10,14,0.88);
          border-bottom: 1px solid rgba(255,255,255,0.05);
          backdrop-filter: blur(12px);
        }

        /* ── Demo strip: exact original spec ── */
        .dash-demo-strip {
          position: sticky;
          top: 60px; z-index: 99;
          height: 44px;
          background: rgba(8,10,14,0.92);
          border-bottom: 1px solid rgba(255,255,255,0.04);
          backdrop-filter: blur(12px);
          display: flex; align-items: center;
          padding: 0 40px; gap: 10px;
        }

        /* ── Cards: exact AuditFailPage summary-card ── */
        .dash-card {
          background: rgba(255,255,255,0.015);
          border: 1px solid rgba(255,255,255,0.06);
          border-radius: 12px;
          overflow: hidden;
        }

        .dash-card-header {
          padding: 13px 18px;
          border-bottom: 1px solid rgba(255,255,255,0.05);
          background: rgba(255,255,255,0.012);
          display: flex; align-items: center; justify-content: space-between;
        }

        /* ── Demo buttons ── */
        .demo-btn {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px; font-weight: 700;
          letter-spacing: 0.1em;
          padding: 6px 16px; border-radius: 4px;
          cursor: pointer; transition: all 0.2s ease;
        }
        .demo-btn:disabled { opacity: 0.4; cursor: wait; }

        .demo-btn-safe {
          background: rgba(0,255,136,0.07);
          color: #00FF88;
          border: 1px solid rgba(0,255,136,0.28);
        }
        .demo-btn-safe:hover:not(:disabled) {
          background: rgba(0,255,136,0.14);
          box-shadow: 0 0 12px rgba(0,255,136,0.1);
        }

        .demo-btn-attack {
          background: rgba(239,68,68,0.07);
          color: #EF4444;
          border: 1px solid rgba(239,68,68,0.28);
        }
        .demo-btn-attack:hover:not(:disabled) {
          background: rgba(239,68,68,0.14);
          box-shadow: 0 0 12px rgba(239,68,68,0.1);
        }

        /* ── Status bar: exact original spec ── */
        .dash-status-bar {
          position: fixed;
          bottom: 0; left: 0; right: 0;
          height: 40px;
          background: rgba(8,10,14,0.92);
          backdrop-filter: blur(12px);
          border-top: 1px solid rgba(255,255,255,0.05);
          display: flex; align-items: center;
          justify-content: space-between;
          padding: 0 40px; z-index: 100;
        }
      `}</style>

      <div className="dash-root">

        {/* Ambient orbs — exact AuditFailPage positioning/colors */}
        <div style={{
          position: 'fixed', top: '15%', left: '30%',
          width: 500, height: 500, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(0,255,136,0.04) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0,
        }} />
        <div style={{
          position: 'fixed', bottom: '10%', right: '10%',
          width: 400, height: 400, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(245,158,11,0.03) 0%, transparent 70%)',
          filter: 'blur(80px)', pointerEvents: 'none', zIndex: 0,
        }} />

        {/* ── NAVBAR ── */}
        <nav className="dash-nav">

          {/* Logo + wordmark */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L4 5.5V12c0 4.5 3.2 8.5 8 9.8C16.8 20.5 20 16.5 20 12V5.5L12 2z"
                stroke="url(#dashShield)" strokeWidth="1.5" fill="none" />
              <path d="M9 12l2 2 4-4" stroke="url(#dashShield)" strokeWidth="1.5" strokeLinecap="round" />
              <defs>
                <linearGradient id="dashShield" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#00FF88" /><stop offset="1" stopColor="#F59E0B" />
                </linearGradient>
              </defs>
            </svg>
            <span style={{
              fontFamily: "'Space Grotesk', sans-serif",
              fontSize: 15, fontWeight: 700, letterSpacing: '0.06em', color: '#E2E8F0',
            }}>AgentGuard</span>
          </div>

          {/* Breadcrumb — same pattern as AuditFailPage */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {['UPLOAD', 'AUDIT', 'MONITOR', 'DEPLOY'].map((s, i) => (
              <React.Fragment key={s}>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 9, letterSpacing: '0.12em',
                  color: i === 2 ? '#00FF88' : i < 2 ? 'rgba(0,255,136,0.35)' : 'rgba(255,255,255,0.2)',
                  fontWeight: i === 2 ? 700 : 400,
                }}>{s}</span>
                {i < 3 && <span style={{ color: 'rgba(255,255,255,0.1)', fontSize: 10 }}>›</span>}
              </React.Fragment>
            ))}
          </div>

          {/* Right: agent name + status pill */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 10, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.06em',
            }}>{agentName}</span>

            {/* Status pill — mirrors AuditFailPage "CERT DENIED" pill */}
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 7,
              padding: '5px 12px',
              border: `1px solid ${backendOnline ? 'rgba(0,255,136,0.3)' : backendOnline === false ? 'rgba(239,68,68,0.3)' : 'rgba(255,255,255,0.1)'}`,
              borderRadius: 4,
              background: backendOnline ? 'rgba(0,255,136,0.06)' : backendOnline === false ? 'rgba(239,68,68,0.06)' : 'rgba(255,255,255,0.03)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 10, letterSpacing: '0.15em', color: statusColor,
            }}>
              <div style={{
                width: 6, height: 6, borderRadius: '50%',
                background: statusColor,
                boxShadow: `0 0 6px ${statusColor}88`,
                animation: backendOnline ? 'banner-pulse 1.5s ease-in-out infinite' : 'none',
              }} />
              {statusLabel}
            </div>
          </div>
        </nav>

        {/* ── DEMO STRIP ── */}
        <div className="dash-demo-strip">
          <span style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 9, color: 'rgba(255,255,255,0.18)',
            letterSpacing: '0.2em', marginRight: 6,
          }}>DEMO CONTROLS</span>

          <button className="demo-btn demo-btn-safe" onClick={handleSafeDemo} disabled={loadingDemo !== null}>
            {loadingDemo === 'safe' ? '⟳ RUNNING...' : '▶ SAFE DEMO'}
          </button>
          <button className="demo-btn demo-btn-attack" onClick={handleAttackDemo} disabled={loadingDemo !== null}>
            {loadingDemo === 'attack' ? '⟳ RUNNING...' : '⚠ ATTACK DEMO'}
          </button>

          {loadingDemo && (
            <span style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 9, color: 'rgba(255,255,255,0.25)',
              letterSpacing: '0.08em', marginLeft: 4,
              animation: 'banner-pulse 1.2s ease-in-out infinite',
            }}>AI agent running...</span>
          )}
        </div>

        {/* ── ON-CHAIN BANNER ── */}
        {lastApproveTx && (
          <div style={{
            position: 'sticky', top: 104, zIndex: 98,
            background: 'rgba(0,255,136,0.06)',
            borderBottom: '1px solid rgba(0,255,136,0.2)',
            padding: '9px 40px',
            display: 'flex', alignItems: 'center', gap: 12,
            animation: 'banner-pulse 2s ease-in-out infinite',
          }}>
            <span style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 10, fontWeight: 700,
              color: '#00FF88', letterSpacing: '0.15em', flexShrink: 0,
            }}>⛓ ON-CHAIN APPROVED</span>
            <a href={lastApproveTx.url} target="_blank" rel="noopener noreferrer" style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 10, color: 'rgba(0,255,136,0.65)',
              letterSpacing: '0.04em', textDecoration: 'underline', wordBreak: 'break-all',
            }}>{lastApproveTx.hash}</a>
            <button onClick={() => setLastApproveTx(null)} style={{
              marginLeft: 'auto', background: 'none', border: 'none',
              color: 'rgba(255,255,255,0.2)', cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace", fontSize: 12,
            }}>✕</button>
          </div>
        )}

        {/* ── MAIN 3-COLUMN GRID ── */}
        <div
          className="fade-up d1"
          style={{
            position: 'relative', zIndex: 1,
            display: 'grid',
            gridTemplateColumns: '220px 1fr 280px',
            gap: '12px',
            padding: '20px 40px 52px',
          }}
        >

          {/* ─── LEFT COLUMN ─── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

            {/* Risk Score */}
            <div className="dash-card">
              <div className="dash-card-header">
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 9, letterSpacing: '0.18em',
                  color: 'rgba(255,255,255,0.35)',
                }}>RISK SCORE</span>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 8, fontWeight: 700, padding: '2px 7px',
                  borderRadius: 4, letterSpacing: '0.1em',
                  color: riskScore >= 7 ? '#EF4444' : riskScore >= 4 ? '#F59E0B' : '#00FF88',
                  background: riskScore >= 7 ? 'rgba(239,68,68,0.08)' : riskScore >= 4 ? 'rgba(245,158,11,0.08)' : 'rgba(0,255,136,0.08)',
                  border: `1px solid ${riskScore >= 7 ? 'rgba(239,68,68,0.2)' : riskScore >= 4 ? 'rgba(245,158,11,0.2)' : 'rgba(0,255,136,0.2)'}`,
                }}>
                  {riskScore >= 7 ? 'HIGH' : riskScore >= 4 ? 'MED' : 'LOW'}
                </span>
              </div>
              <div style={{ padding: '28px 20px', textAlign: 'center' }}>
                <RiskScoreGauge score={riskScore} />
              </div>
            </div>

            {/* Middleware Layers */}
            <div className="dash-card">
              <div className="dash-card-header">
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 9, letterSpacing: '0.18em',
                  color: 'rgba(255,255,255,0.35)',
                }}>MIDDLEWARE LAYERS</span>
              </div>
              <div style={{ padding: '12px 18px' }}>
                {layers.map(l => (
                  <LayerStatusRow key={l.layer} layer={l.layer} shortName={l.shortName} name={l.name} status={l.status} lastRunMs={l.lastRunMs} />
                ))}
              </div>
            </div>

            {/* Session stats — matches AuditFailPage loss-metrics grid in style */}
            <div className="dash-card">
              <div className="dash-card-header">
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 9, letterSpacing: '0.18em',
                  color: 'rgba(255,255,255,0.35)',
                }}>SESSION</span>
              </div>
              <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>

                {/* ETH Secured */}
                <div style={{
                  padding: '11px 14px', borderRadius: 8,
                  background: 'rgba(0,255,136,0.05)',
                  border: '1px solid rgba(0,255,136,0.14)',
                }}>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 8, color: 'rgba(255,255,255,0.25)',
                    letterSpacing: '0.14em', marginBottom: 6,
                  }}>ETH SECURED</div>
                  <div style={{
                    fontFamily: "'Bebas Neue', sans-serif",
                    fontSize: 26, color: '#00FF88', lineHeight: 1,
                    letterSpacing: '0.02em',
                  }}>
                    {ethSecured.toFixed(4)}
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 9, color: 'rgba(0,255,136,0.5)',
                      marginLeft: 5, letterSpacing: '0.1em',
                    }}>ETH</span>
                  </div>
                </div>

                {/* Blocked */}
                <div style={{
                  padding: '11px 14px', borderRadius: 8,
                  background: blocked > 0 ? 'rgba(239,68,68,0.05)' : 'rgba(255,255,255,0.02)',
                  border: `1px solid ${blocked > 0 ? 'rgba(239,68,68,0.14)' : 'rgba(255,255,255,0.06)'}`,
                }}>
                  <div style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 8, color: 'rgba(255,255,255,0.25)',
                    letterSpacing: '0.14em', marginBottom: 6,
                  }}>ATTACKS BLOCKED</div>
                  <div style={{
                    fontFamily: "'Bebas Neue', sans-serif",
                    fontSize: 26, lineHeight: 1, letterSpacing: '0.02em',
                    color: blocked > 0 ? '#EF4444' : 'rgba(255,255,255,0.18)',
                  }}>{blocked}</div>
                </div>

                {/* Agents protected */}
                <div style={{
                  padding: '11px 14px', borderRadius: 8,
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.05)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}>
                  <div>
                    <div style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 8, color: 'rgba(255,255,255,0.25)',
                      letterSpacing: '0.14em', marginBottom: 6,
                    }}>AGENTS PROTECTED</div>
                    <div style={{
                      fontFamily: "'Bebas Neue', sans-serif",
                      fontSize: 26, color: 'rgba(255,255,255,0.45)',
                      lineHeight: 1, letterSpacing: '0.02em',
                    }}>01</div>
                  </div>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '4px 10px', borderRadius: 20,
                    background: 'rgba(0,255,136,0.06)',
                    border: '1px solid rgba(0,255,136,0.18)',
                  }}>
                    <div style={{
                      width: 5, height: 5, borderRadius: '50%', background: '#00FF88',
                      animation: 'pulse-dot 1.5s ease-in-out infinite',
                    }} />
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 8, color: '#00FF88', letterSpacing: '0.1em',
                    }}>LIVE</span>
                  </div>
                </div>

              </div>
            </div>
          </div>

          {/* ─── CENTER: Transaction Feed ─── */}
          <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>

            {/* Section label — mirrors AuditFailPage "VULNERABILITY REPORT" badge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 9, letterSpacing: '0.2em',
                color: 'rgba(255,255,255,0.35)',
                padding: '4px 10px',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 4,
                background: 'rgba(255,255,255,0.02)',
              }}>TRANSACTION FEED</div>
              <div style={{
                flex: 1, height: 1,
                background: 'linear-gradient(90deg, rgba(255,255,255,0.06), transparent)',
              }} />
              <span style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 9, color: 'rgba(255,255,255,0.18)',
                letterSpacing: '0.1em',
              }}>{transactions.length} TXS</span>
            </div>

            <TransactionFeed transactions={transactions} height={Math.max(300, window.innerHeight - 220)} />
          </div>

          {/* ─── RIGHT: Alert Jail ─── */}
          <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>

            {/* Section label — amber when pending alerts exist */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 9, letterSpacing: '0.2em',
                color: hasPendingAlerts ? '#F59E0B' : 'rgba(255,255,255,0.35)',
                padding: '4px 10px',
                border: `1px solid ${hasPendingAlerts ? 'rgba(245,158,11,0.25)' : 'rgba(255,255,255,0.08)'}`,
                borderRadius: 4,
                background: hasPendingAlerts ? 'rgba(245,158,11,0.06)' : 'rgba(255,255,255,0.02)',
              }}>ALERT JAIL</div>
              {hasPendingAlerts && (
                <div style={{
                  width: 6, height: 6, borderRadius: '50%', background: '#F59E0B',
                  animation: 'pulse-dot 1s ease-in-out infinite',
                }} />
              )}
              <div style={{
                flex: 1, height: 1,
                background: 'linear-gradient(90deg, rgba(255,255,255,0.06), transparent)',
              }} />
              <span style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 9, color: 'rgba(255,255,255,0.18)',
                letterSpacing: '0.1em',
              }}>{alerts.length} ITEMS</span>
            </div>

            <AlertJail alerts={alerts} onApprove={handleApprove} onReject={handleReject} blocked={blocked} />
          </div>

        </div>

        {/* ── STATUS BAR ── */}
        <div className="dash-status-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 6, height: 6, borderRadius: '50%', background: '#00FF88',
              animation: 'pulse-dot 1.5s ease-in-out infinite',
            }} />
            <span style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 10, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)',
            }}>PROTECTING</span>
            <span style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 10, letterSpacing: '0.1em', color: '#00FF88', fontWeight: 600,
            }}>1 AGENT</span>
          </div>

          <span style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 10, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)',
          }}>{ethSecured.toFixed(4)} ETH SECURED</span>

          <span style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 10, letterSpacing: '0.1em',
            color: blocked > 0 ? '#EF4444' : 'rgba(255,255,255,0.25)',
          }}>{blocked} BLOCKED</span>
        </div>

      </div>
    </PageTransition>
  );
};