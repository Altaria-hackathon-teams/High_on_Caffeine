import { memo, useRef, useEffect, useState } from 'react';
import type { Transaction, Alert } from '../types';

// ─── Helpers ───────────────────────────────────────────────────────────────

function truncAddr(addr: string) {
  return addr.length > 14 ? addr.slice(0, 6) + '...' + addr.slice(-4) : addr;
}
function fmtTime(d: Date) {
  return d.toTimeString().slice(0, 8);
}
function fmtETH(v: number) {
  return v.toFixed(6) + ' ETH';
}

// ─── TransactionRow ─────────────────────────────────────────────────────────

export const TransactionRow = memo(({ tx, style }: { tx: Transaction; style: React.CSSProperties }) => {
  const isPending = tx.status === 'pending';
  const isBlocked = tx.status === 'blocked';
  const isFlagged = tx.status === 'flagged';
  const borderColor = isPending ? '#FFAA00' : isBlocked ? '#FF3B3B' : isFlagged ? '#F59E0B' : 'transparent';
  const bg = isPending ? 'rgba(255,170,0,0.04)' : (isBlocked || isFlagged) ? 'rgba(255,59,59,0.04)' : 'transparent';

  return (
    <div style={{
      ...style,
      display: 'flex', alignItems: 'center', gap: '8px',
      padding: '0 12px', borderBottom: '1px solid #0F1810',
      background: bg,
      borderLeft: `2px solid ${borderColor}`,
      animation: 'tx-in 0.15s ease-out forwards',
    }}>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#334050', width: '64px', flexShrink: 0 }}>
        {fmtTime(tx.timestamp)}
      </span>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', padding: '2px 6px', borderRadius: '3px', background: 'rgba(127,219,202,0.08)', color: '#7FDBCA', flexShrink: 0, textTransform: 'uppercase', width: '56px', textAlign: 'center' }}>
        {tx.actionType.slice(0, 5)}
      </span>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#3B9EFF', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {truncAddr(tx.targetContract)}
      </span>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#E8EDF2', width: '88px', textAlign: 'right', flexShrink: 0 }}>
        {fmtETH(tx.value)}
      </span>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', width: '80px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }}>
        {tx.protocol}
      </span>
      <span style={{
        fontFamily: 'JetBrains Mono', fontSize: '10px', fontWeight: 700, flexShrink: 0,
        color: isPending ? '#FFAA00' : isBlocked ? '#FF3B3B' : isFlagged ? '#F59E0B' : '#00FF88'
      }}>
        {isPending ? '⏳ WAIT' : isBlocked ? '🛑 BLOCK' : isFlagged ? '⚠ FLAG' : '✓ PASS'}
      </span>
    </div>
  );
});

// ─── TransactionFeed ────────────────────────────────────────────────────────

interface FeedProps { transactions: Transaction[]; height?: number; }

export const TransactionFeed = memo(({ transactions }: FeedProps) => {
  const ROW_H = 40;

  const sparkW = 400;
  const sparkH = 48;
  const pts = transactions.slice(0, 60).reverse();

  const sparkPath = pts.map((tx, i) => {
    const x = (i / Math.max(pts.length - 1, 1)) * sparkW;
    const isPending = tx.status === 'pending' as string;
    const y = tx.status === 'pass' ? sparkH * 0.2 : isPending ? sparkH * 0.5 : sparkH * 0.8;
    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#0A0E0B', border: '1px solid #1A2520', borderRadius: '6px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #1A2520', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#7FDBCA', letterSpacing: '0.12em', textTransform: 'uppercase' }}>TRANSACTION FEED</span>
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060' }}>{transactions.length} intercepted</span>
      </div>
      <div style={{ display: 'flex', gap: '8px', padding: '6px 12px', borderBottom: '1px solid #0F1810', flexShrink: 0 }}>
        {['TIME', 'TYPE', 'CONTRACT', 'VALUE', 'PROTOCOL', 'STATUS'].map(h => (
          <span key={h} style={{
            fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#334050', letterSpacing: '0.08em',
            flex: h === 'CONTRACT' ? 1 : h === 'TIME' ? '0 0 64px' : h === 'TYPE' ? '0 0 56px' : h === 'VALUE' ? '0 0 88px' : h === 'PROTOCOL' ? '0 0 80px' : '0 0 56px'
          }}>{h}</span>
        ))}
      </div>
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {transactions.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontFamily: 'JetBrains Mono', fontSize: '11px', color: '#334050' }}>
            Awaiting transactions...
          </div>
        ) : (
          <div style={{ flex: 1, overflow: 'auto' }}>
            {transactions.slice(0, 50).map((tx) => (
              <TransactionRow key={tx.id} tx={tx} style={{ height: ROW_H }} />
            ))}
          </div>
        )}
      </div>
      <div style={{ padding: '8px 12px', borderTop: '1px solid #0F1810', flexShrink: 0 }}>
        <svg width="100%" height={sparkH} viewBox={`0 0 ${sparkW} ${sparkH}`} preserveAspectRatio="none">
          {pts.length > 1 && <path d={sparkPath} fill="none" stroke="#1A2520" strokeWidth="1.5" />}
          {pts.map((tx) => {
            const x = (pts.length > 1 ? pts.findIndex(p => p === tx) / (pts.length - 1) : 0) * sparkW;
            const isPending = tx.status === 'pending' as string;
            const y = tx.status === 'pass' ? sparkH * 0.2 : isPending ? sparkH * 0.5 : sparkH * 0.8;
            const fill = tx.status === 'pass' ? '#00FF88' : isPending ? '#FFAA00' : '#FF3B3B';
            return <circle key={tx.id} cx={x} cy={y} r="2.5" fill={fill} />;
          })}
        </svg>
      </div>
    </div>
  );
});

// ─── AlertCard ─────────────────────────────────────────────────────────────
// Differentiates SAFE (pending approval) vs FLAGGED (blocked by middleware)

export const AlertCard = memo(({ alert, onApprove, onReject }: {
  alert: Alert; onApprove: (id: string) => void; onReject: (id: string) => void;
}) => {
  const timerRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef<number | null>(null);
  const [exiting, setExiting] = useState(false);

  const isSafe = alert.alertType === 'safe';
  const accentColor = isSafe ? '#00FF88' : '#FF3B3B';
  const bgColor = isSafe ? 'rgba(0,255,136,0.04)' : 'rgba(255,59,59,0.05)';

  useEffect(() => {
    const tick: FrameRequestCallback = () => {
      const rem = Math.max(0, alert.expiresAt.getTime() - Date.now());
      const s = Math.floor(rem / 1000);
      const m = Math.floor(s / 60);
      if (timerRef.current) {
        timerRef.current.textContent = `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        timerRef.current.style.color = s < 60 ? '#FF3B3B' : '#445060';
        timerRef.current.className = s < 60 ? 'animate-timer-pulse' : '';
      }
      if (rem > 0) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [alert.expiresAt]);

  const handleReject = () => {
    setExiting(true);
    setTimeout(() => onReject(alert.id), 300);
  };

  const layerNames = ['HARD RULES', 'ANOMALY SCAN', 'LLM INTENT'];

  return (
    <div style={{
      borderLeft: `3px solid ${accentColor}`,
      background: bgColor,
      borderRadius: '0 6px 6px 0',
      padding: '14px 16px', marginBottom: '10px',
      opacity: exiting ? 0 : 1, transform: exiting ? 'scale(0.95)' : 'scale(1)',
      transition: 'opacity 0.3s ease, transform 0.3s ease',
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
        <div>
          {isSafe ? (
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#00FF88', fontWeight: 700, letterSpacing: '0.08em' }}>
              ✓ PENDING APPROVAL — ALL LAYERS PASSED
            </div>
          ) : (
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#FF3B3B', fontWeight: 700, letterSpacing: '0.08em' }}>
              ⚠ FLAGGED BY L{alert.layer} — {layerNames[alert.layer - 1]}
            </div>
          )}
          <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', marginTop: '3px' }}>
            {alert.action} · {truncAddr(alert.targetContract)} · {fmtETH(alert.valueETH)}
          </div>
        </div>
        <span ref={timerRef} style={{ fontFamily: 'JetBrains Mono', fontSize: '12px', color: '#445060', flexShrink: 0 }}>--:--</span>
      </div>

      {/* LLM reasoning (only for flagged) */}
      {!isSafe && alert.llmReasoning && (
        <div style={{ fontFamily: 'DM Sans, sans-serif', fontSize: '12px', color: '#CC8800', fontStyle: 'italic', marginBottom: '10px', lineHeight: 1.5 }}>
          "{alert.llmReasoning}"
        </div>
      )}

      {/* Safe description */}
      {isSafe && (
        <div style={{ fontFamily: 'DM Sans, sans-serif', fontSize: '12px', color: '#445060', marginBottom: '10px', lineHeight: 1.5 }}>
          {alert.reasoning}
        </div>
      )}

      {/* Risk score */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.08em' }}>RISK SCORE</span>
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '24px', fontWeight: 700, color: accentColor }}>{alert.riskScore}</span>
      </div>

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: '8px' }}>
        {isSafe ? (
          /* Safe: only Approve */
          <button
            onClick={() => onApprove(alert.id)}
            style={{ flex: 1, padding: '9px', background: 'rgba(0,255,136,0.1)', border: '1px solid #00FF88', color: '#00FF88', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '10px', fontWeight: 700, cursor: 'pointer', letterSpacing: '0.1em', transition: 'background 0.2s ease' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,255,136,0.2)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(0,255,136,0.1)'; }}
          >
            ✓ APPROVE TRANSACTION
          </button>
        ) : (
          /* Flagged: Approve + Reject */
          <>
            <button
              onClick={() => onApprove(alert.id)}
              style={{ flex: 1, padding: '7px', background: 'transparent', border: '1px solid #00FF88', color: '#00FF88', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '10px', fontWeight: 700, cursor: 'pointer', letterSpacing: '0.1em', transition: 'opacity 0.2s ease' }}
              onMouseEnter={e => { e.currentTarget.style.opacity = '0.75'; }}
              onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
            >
              approve()
            </button>
            <button
              onClick={handleReject}
              style={{ flex: 1, padding: '7px', background: 'transparent', border: '1px solid #FF3B3B', color: '#FF3B3B', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '10px', fontWeight: 700, cursor: 'pointer', letterSpacing: '0.1em', transition: 'opacity 0.2s ease' }}
              onMouseEnter={e => { e.currentTarget.style.opacity = '0.75'; }}
              onMouseLeave={e => { e.currentTarget.style.opacity = '1'; }}
            >
              reject()
            </button>
          </>
        )}
      </div>
    </div>
  );
});

// ─── AlertJail ──────────────────────────────────────────────────────────────

export const AlertJail = memo(({ alerts, onApprove, onReject, blocked }: {
  alerts: Alert[]; onApprove: (id: string) => void; onReject: (id: string) => void; blocked: number;
}) => {
  const pending = alerts.filter(a => a.status === 'pending');
  const safePending = pending.filter(a => a.alertType === 'safe').length;
  const flaggedPending = pending.filter(a => a.alertType === 'flagged').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#0A0E0B', border: '1px solid #1A2520', borderRadius: '6px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #1A2520', display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#FF3B3B', letterSpacing: '0.12em', textTransform: 'uppercase' }}>HUMAN REVIEW QUEUE</span>
        {safePending > 0 && (
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', padding: '1px 8px', background: 'rgba(0,255,136,0.10)', border: '1px solid rgba(0,255,136,0.3)', color: '#00FF88', borderRadius: '10px' }}>
            {safePending} SAFE
          </span>
        )}
        {flaggedPending > 0 && (
          <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', padding: '1px 8px', background: 'rgba(255,59,59,0.15)', border: '1px solid rgba(255,59,59,0.3)', color: '#FF3B3B', borderRadius: '10px' }}>
            {flaggedPending} FLAGGED
          </span>
        )}
        <span style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#334050', marginLeft: 'auto' }}>{blocked} rejected</span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        {pending.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '12px' }}>
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path d="M16 3 L28 8.5V18c0 6-5 10.5-12 12C7 28.5 2 24 2 18V8.5L16 3z" stroke="#1A2520" strokeWidth="1.5" />
              <path d="M11 16l3 3 7-7" stroke="#1A2520" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '11px', color: '#1A2520', letterSpacing: '0.1em' }}>ALL CLEAR</span>
          </div>
        ) : (
          pending.map(a => <AlertCard key={a.id} alert={a} onApprove={onApprove} onReject={onReject} />)
        )}
      </div>
    </div>
  );
});
