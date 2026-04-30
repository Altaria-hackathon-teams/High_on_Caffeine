import { useState, useEffect, useRef, useCallback } from 'react';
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
  const isFlagged = verdict === 'FLAGGED';
  const isPending = verdict === 'PENDING_APPROVAL';
  const fn: string = apiTx.action?.function ?? 'CALL';
  const contract: string = apiTx.action?.contract ?? '0x0000000000000000000000000000000000000000';
  return {
    id: `tx-${index}-${apiTx.timestamp ?? Date.now()}`,
    timestamp: new Date(apiTx.timestamp ?? Date.now()),
    actionType: fn.toUpperCase().slice(0, 12),
    targetContract: contract,
    value: apiTx.action?.value_eth ?? 0,
    status: isFlagged ? 'flagged' : isPending ? 'pending' as any : 'pass',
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
  const [lastApproveTx, setLastApproveTx] = useState<{hash: string; url: string} | null>(null);

  // Track known transaction timestamps to avoid duplicates
  const knownTxIds = useRef<Set<string>>(new Set());


  // ── Polling: risk score ───────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`${AGENTGUARD_API}/risk-score`);
        if (!res.ok) throw new Error('offline');
        const data = await res.json();
        if (!cancelled) {
          setRiskScore(data.score ?? 0);
          setBackendOnline(true);
        }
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
          const added = newTxs.reduce((sum, tx) => sum + tx.value, 0);
          setEthSecured(e => parseFloat((e + added).toFixed(6)));
        }
      } catch {
        // silently handle
      }
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(id); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Polling: flagged/all intercepted transactions ─────────────────────────
  // In HITL model, /flagged contains ALL intercepted items (safe + flagged)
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
        setBlocked(flaggedList.filter((f) => f.jail_status === 'resolved' && f.human_decision === 'reject').length);

        // Derive layer status from the LATEST intercepted transaction (any type)
        if (flaggedList.length > 0) {
          setLayers(deriveLayersFromLatestTx(flaggedList[flaggedList.length - 1]));
        }

        // Also feed ALL intercepted tx into the transaction log display
        const allIntercepted: Transaction[] = flaggedList.map((tx, i) => mapApiTxToTransaction(tx, i + 10000));
        setTransactions(allIntercepted.slice(0, 200).reverse());
      } catch {
        // silently handle
      }
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  // ── Approve / Reject ──────────────────────────────────────────────────────
  const handleApprove = useCallback(async (id: string) => {
    const index = parseInt(id.split('-')[1], 10);
    if (isNaN(index)) return;

    // Optimistic update
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'approved' } : a));

    try {
      console.log(`Sending approve for index ${index}`);
      const res = await fetch(`${AGENTGUARD_API}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index, decision: 'approve' }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.tx_hash && data.sepolia_url) {
          setLastApproveTx({ hash: data.tx_hash, url: data.sepolia_url });
        }
      } else {
        console.error('Approve failed:', await res.text());
      }
    } catch (err) {
      console.error('Approve error:', err);
    }
  }, []);

  const handleReject = useCallback(async (id: string) => {
    const index = parseInt(id.split('-')[1], 10);
    if (isNaN(index)) return;
    
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'rejected' } : a));
    setBlocked(b => b + 1);
    
    try {
      console.log(`Sending reject for index ${index}`);
      const res = await fetch(`${AGENTGUARD_API}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index, decision: 'reject' }),
      });
      if (!res.ok) console.error('Reject failed:', await res.text());
    } catch (err) {
      console.error('Reject error:', err);
    }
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

  // Backend status display
  const statusColor = backendOnline === null ? '#445060' : backendOnline ? '#00FF88' : '#FF3B3B';
  const statusLabel = backendOnline === null ? 'CONNECTING...' : backendOnline ? 'BACKEND ONLINE' : 'BACKEND OFFLINE';

  return (
    <PageTransition>
      <div style={{ minHeight: '100vh', background: '#060809', display: 'flex', flexDirection: 'column' }}>

        {/* ── NAVBAR ── */}
        <nav style={{ position: 'fixed', top: 0, left: 0, right: 0, height: '60px', background: 'rgba(6, 8, 9, 0.85)', backdropFilter: 'blur(24px)', borderBottom: '1px solid rgba(255, 255, 255, 0.06)', display: 'flex', alignItems: 'center', padding: '0 20px', gap: '16px', zIndex: 100, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2L4 5.5V12c0 4.5 3.2 8.5 8 9.8C16.8 20.5 20 16.5 20 12V5.5L12 2z" stroke="#00FF88" strokeWidth="1.5"/></svg>
            <span className="section-header" style={{ letterSpacing: '0.15em' }}>AGENTGUARD</span>
          </div>
          <div style={{ width: '1px', height: '20px', background: 'rgba(255, 255, 255, 0.1)' }}/>
          <span className="data-text">{agentName}</span>
          <div style={{ width: '1px', height: '20px', background: 'rgba(255, 255, 255, 0.1)' }}/>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: statusColor, animation: backendOnline ? 'pulse-dot 1.5s ease-in-out infinite' : 'none' }}/>
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: statusColor, letterSpacing: '0.1em' }}>{statusLabel}</span>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '12px' }}>
          </div>
        </nav>

        {/* ── DEMO CONTROL STRIP ── */}
        <div style={{ position: 'fixed', top: '60px', left: 0, right: 0, height: '44px', background: 'rgba(6, 8, 9, 0.9)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', padding: '0 20px', gap: '12px', zIndex: 99 }}>
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#334050', letterSpacing: '0.15em', textTransform: 'uppercase', marginRight: '8px' }}>DEMO CONTROLS</span>
          <button
            onClick={handleSafeDemo}
            disabled={loadingDemo !== null}
            style={{ padding: '6px 14px', background: loadingDemo === 'safe' ? 'rgba(0,255,136,0.15)' : 'rgba(0,255,136,0.08)', color: '#00FF88', border: '1px solid rgba(0,255,136,0.3)', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em', cursor: loadingDemo !== null ? 'wait' : 'pointer', transition: 'all 0.2s ease' }}
            onMouseEnter={e => { if (!loadingDemo) e.currentTarget.style.background = 'rgba(0,255,136,0.15)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,255,136,0.08)'; }}
          >
            {loadingDemo === 'safe' ? '⟳ RUNNING...' : '▶ SAFE DEMO'}
          </button>
          <button
            onClick={handleAttackDemo}
            disabled={loadingDemo !== null}
            style={{ padding: '6px 14px', background: loadingDemo === 'attack' ? 'rgba(255,59,59,0.15)' : 'rgba(255,59,59,0.08)', color: '#FF3B3B', border: '1px solid rgba(255,59,59,0.3)', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em', cursor: loadingDemo !== null ? 'wait' : 'pointer', transition: 'all 0.2s ease' }}
            onMouseEnter={e => { if (!loadingDemo) e.currentTarget.style.background = 'rgba(255,59,59,0.15)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,59,59,0.08)'; }}
          >
            {loadingDemo === 'attack' ? '⟳ RUNNING...' : '⚠ ATTACK DEMO'}
          </button>
          <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.06)', margin: '0 4px' }}/>
          
          {loadingDemo && (
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', animation: 'pulse-dot 1.5s ease-in-out infinite' }}>
              AI agent running...
            </span>
          )}
        </div>

        {/* ── ON-CHAIN APPROVAL BANNER ── */}
        {lastApproveTx && (
          <div style={{ position: 'fixed', top: '104px', left: 0, right: 0, zIndex: 98, background: 'rgba(0, 255, 136, 0.08)', borderBottom: '1px solid rgba(0,255,136,0.25)', padding: '8px 20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#00FF88', fontWeight: 700, letterSpacing: '0.1em' }}>⛓ ON-CHAIN APPROVED</span>
            <a
              href={lastApproveTx.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#00FF88', letterSpacing: '0.06em', textDecoration: 'underline', wordBreak: 'break-all' }}
            >
              {lastApproveTx.hash}
            </a>
            <button onClick={() => setLastApproveTx(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#445060', cursor: 'pointer', fontFamily: 'JetBrains Mono', fontSize: '10px' }}>✕</button>
          </div>
        )}

        {/* ── 3-COLUMN GRID ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr 280px', gap: '12px', padding: '116px 12px 52px', flex: 1, minHeight: 0 }}>

          {/* LEFT — Risk + Layers */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="glass-card" style={{ padding: '32px 24px', textAlign: 'center' }}>
              <div className="label-text" style={{ marginBottom: '16px', fontSize: '10px' }}>RISK SCORE</div>
              <RiskScoreGauge score={riskScore} />
            </div>
            <div className="glass-card" style={{ padding: '16px 20px' }}>
              <div className="label-text" style={{ marginBottom: '12px', fontSize: '10px' }}>MIDDLEWARE LAYERS</div>
              {layers.map(l => (
                <LayerStatusRow key={l.layer} layer={l.layer} shortName={l.shortName} name={l.name} status={l.status} lastRunMs={l.lastRunMs} />
              ))}
            </div>
          </div>

          {/* CENTER — Transaction Feed */}
          <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <TransactionFeed transactions={transactions} height={Math.max(300, window.innerHeight - 200)} />
          </div>

          {/* RIGHT — Alert Jail */}
          <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <AlertJail alerts={alerts} onApprove={handleApprove} onReject={handleReject} blocked={blocked} />
          </div>
        </div>

        {/* ── STATUS BAR ── */}
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: '40px', background: 'rgba(6, 8, 9, 0.85)', backdropFilter: 'blur(24px)', borderTop: '1px solid rgba(255, 255, 255, 0.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', zIndex: 100 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#00FF88', animation: 'pulse-dot 1.5s ease-in-out infinite' }}/>
            <span className="status-bar-text">PROTECTING 1 AGENT</span>
          </div>
          <span className="status-bar-text">{ethSecured.toFixed(4)} ETH SECURED</span>
          <span className="status-bar-text" style={{ color: blocked > 0 ? '#FF3B3B' : '#AABBCC' }}>{blocked} BLOCKED</span>
        </div>

      </div>
    </PageTransition>
  );
};
