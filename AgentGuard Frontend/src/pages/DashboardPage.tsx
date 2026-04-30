import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
import { RiskScoreGauge, LayerStatusRow } from '../components/Gauges';
import { TransactionFeed, AlertJail } from '../components/Feeds';
import type { Transaction, Alert, SecurityLayer } from '../types';

// ─── Data generators ────────────────────────────────────────────────────────

const PROTOCOLS = ['Uniswap v3', 'Aave v3', 'Compound', 'Curve', 'Balancer', 'dYdX', '???', 'Lido'];
const ACTIONS = ['SWAP', 'MINT', 'BURN', 'CALL', 'TRANSFER', 'APPROVE', 'DEPOSIT', 'WITHDRAW'];

const LLM_REASONS = [
  'Action not covered by agent constitution — unknown lending protocol',
  'Transaction value exceeds single-action limit defined in constitution',
  'Recipient address not in contract allowlist',
  'Unusual gas price suggests front-running attempt',
];

function genTx(): Transaction {
  const isFlagged = Math.random() < 0.15;
  return {
    id: 'tx-' + Math.random().toString(36).substring(2, 9),
    timestamp: new Date(),
    actionType: ACTIONS[Math.floor(Math.random() * ACTIONS.length)],
    targetContract: '0x' + Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
    value: parseFloat((Math.random() * 2).toFixed(4)),
    status: isFlagged ? 'flagged' : 'pass',
    riskScore: isFlagged ? 65 + Math.floor(Math.random() * 35) : Math.floor(Math.random() * 40),
    protocol: isFlagged ? '???' : PROTOCOLS[Math.floor(Math.random() * (PROTOCOLS.length - 1))],
  };
}

function genAlert(tx: Transaction): Alert {
  return {
    id: 'alert-' + Math.random().toString(36).substring(2, 9),
    transactionId: tx.id,
    layer: [1, 2, 3][Math.floor(Math.random() * 3)] as 1 | 2 | 3,
    riskScore: tx.riskScore,
    reasoning: 'Unusual transaction pattern detected',
    llmReasoning: LLM_REASONS[Math.floor(Math.random() * LLM_REASONS.length)],
    action: tx.actionType,
    valueETH: tx.value,
    targetContract: tx.targetContract,
    timestamp: new Date(),
    expiresAt: new Date(Date.now() + 600000),
    status: 'pending',
  };
}

const INIT_LAYERS: SecurityLayer[] = [
  { layer: 1, name: 'Hard Rules Check', shortName: 'HARD RULES', lastCheck: new Date(), status: 'pass', description: 'Constitution rule compliance', lastRunMs: 12 },
  { layer: 2, name: 'Anomaly Detection', shortName: 'ANOMALY SCAN', lastCheck: new Date(), status: 'pass', description: 'ML behavior analysis', lastRunMs: 38 },
  { layer: 3, name: 'LLM Intent Check', shortName: 'LLM INTENT', lastCheck: new Date(), status: 'pass', description: 'Semantic intent verification', lastRunMs: 94 },
];

// ─── DashboardPage ──────────────────────────────────────────────────────────

export const DashboardPage: React.FC = () => {
  const { agentData, updateAlertStatus } = useApp();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [layers, setLayers] = useState<SecurityLayer[]>(INIT_LAYERS);
  const [riskScore, setRiskScore] = useState(agentData?.riskScore ?? 23);
  const [blocked, setBlocked] = useState(0);
  const [ethSecured, setEthSecured] = useState(0);

  // RAF refs for performance
  const uptimeRef = useRef<HTMLSpanElement>(null);
  const uptimeCountRef = useRef(0);
  const lastUptimeTickRef = useRef(0);
  const mainRafRef = useRef<number | null>(null);

  // TX buffer — never state
  const txBufferRef = useRef<Transaction[]>([]);
  const lastFlushRef = useRef(0);

  // Simulation timer ref
  const simTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── RAF loop: uptime + buffer flush ──────────────────────────────────────
  const rafLoop = useCallback((ts: number): void => {
    // Uptime: update DOM directly every second
    if (ts - lastUptimeTickRef.current >= 1000) {
      uptimeCountRef.current++;
      if (uptimeRef.current) {
        const s = uptimeCountRef.current;
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = s % 60;
        uptimeRef.current.textContent =
          `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
      }
      lastUptimeTickRef.current = ts;
    }

    // Flush tx buffer max once per 100ms
    if (ts - lastFlushRef.current >= 100 && txBufferRef.current.length > 0) {
      const batch = txBufferRef.current.splice(0);
      setTransactions(prev => [...batch, ...prev].slice(0, 200));
      // Check for alerts in batch
      const flagged = batch.filter(tx => tx.status === 'flagged' || tx.status === 'blocked');
      if (flagged.length > 0) {
        setAlerts(prev => [...flagged.map(tx => genAlert(tx)), ...prev]);
        setBlocked(b => b + flagged.length);
      }
      setEthSecured(e => parseFloat((e + batch.reduce((sum, tx) => sum + tx.value, 0)).toFixed(3)));
      lastFlushRef.current = ts;
    }

    mainRafRef.current = requestAnimationFrame(rafLoop);
  }, []);

  useEffect(() => {
    mainRafRef.current = requestAnimationFrame(rafLoop);
    return () => { if (mainRafRef.current) cancelAnimationFrame(mainRafRef.current); };
  }, [rafLoop]);

  // ── Simulate incoming transactions (push to buffer, not state) ────────────
  const scheduleTx = useCallback((): void => {
    const delay = 1500 + Math.random() * 1500;
    simTimerRef.current = setTimeout(() => {
      const tx = genTx();
      txBufferRef.current.push(tx);
      // Occasionally update risk score and layer status
      if (Math.random() < 0.3) {
        setRiskScore(prev => Math.max(5, Math.min(95, prev + (Math.random() - 0.5) * 12)));
      }
      if (Math.random() < 0.2) {
        setLayers(prev => prev.map(l => ({
          ...l,
          status: Math.random() > 0.1 ? 'pass' : 'fail',
          lastCheck: new Date(),
          lastRunMs: 8 + Math.floor(Math.random() * 100),
        })));
      }
      scheduleTx();
    }, delay);
  }, []);

  useEffect(() => {
    scheduleTx();
    return () => { if (simTimerRef.current) clearTimeout(simTimerRef.current); };
  }, [scheduleTx]);

  const handleApprove = useCallback((id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'approved' } : a));
    updateAlertStatus(id, 'approved');
  }, [updateAlertStatus]);

  const handleReject = useCallback((id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, status: 'rejected' } : a));
    updateAlertStatus(id, 'rejected');
    setBlocked(b => b + 1);
  }, [updateAlertStatus]);

  const agentName = agentData?.name ?? 'agent-alpha';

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
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#00FF88', animation: 'pulse-dot 1.5s ease-in-out infinite' }}/>
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '12px', color: '#00FF88', letterSpacing: '0.1em', textTransform: 'uppercase' }}>OPERATING</span>
          </div>
          <div style={{ marginLeft: 'auto' }}>
            <span ref={uptimeRef} className="data-text" style={{ fontSize: '14px' }}>00:00:00</span>
          </div>
        </nav>

        {/* ── 3-COLUMN GRID ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr 280px', gap: '12px', padding: '72px 12px 52px', flex: 1, minHeight: 0 }}>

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
          <span className="status-bar-text">${ethSecured} ETH SECURED</span>
          <span className="status-bar-text" style={{ color: blocked > 0 ? '#FF3B3B' : '#AABBCC' }}>{blocked} BLOCKED</span>
        </div>

      </div>
    </PageTransition>
  );
};
