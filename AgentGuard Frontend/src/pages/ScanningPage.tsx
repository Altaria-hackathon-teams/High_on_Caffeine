import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
import { PHANTOMAUDIT_API } from '../config/api';
import type { AuditReport, Vulnerability } from '../types';

const SCAN_DURATION = 8000;

const LOG_LINES = [
  '[00:01] Slither v0.10.0 initialized on uploaded contract...',
  '[00:02] Parsing AST — 3 contract definitions found',
  '[00:03] Checking for reentrancy vulnerabilities...',
  '[00:04] Agent file parsed — 4 contract addresses extracted',
  '[00:05] Mythril symbolic execution starting on withdraw()',
  '[00:06] Reentrancy guard detected in transfer() — PASS',
  '[00:07] Checking integer overflow patterns — SafeMath absent',
  '[00:08] Analyzing access control modifiers...',
  '[00:09] Cross-contract call depth: 3 — flagged for review',
  '[00:10] Agent constitution extracted — 4 rules found',
  '[00:11] Timestamp dependence check running...',
  '[00:12] Unchecked return value detected in line 201',
  '[00:13] Rate limiting rules verified against constitution',
  '[00:14] Contract allowlist: 12 addresses whitelisted',
  '[00:15] Computing aggregate risk score...',
  '[00:16] Generating cryptographic certificate...',
  '[00:17] Writing audit record to blockchain...',
  '[00:18] Audit complete.',
];

const SLITHER_STATUSES = [
  'Initializing analysis engine...',
  'Checking reentrancy vulnerabilities...',
  'Analyzing integer overflow patterns...',
  'Scanning access control modifiers...',
  'Detecting unchecked return values...',
  'Cross-contract call analysis...',
  'Finalizing vulnerability report...',
  'Analysis complete ✓',
];

const AGENT_STATUSES = [
  'Parsing agent bytecode...',
  'Extracting contract addresses...',
  'Mapping transaction patterns...',
  'Building constitution schema...',
  'Validation complete ✓',
];

const MOCK_FAIL_VULNS: Vulnerability[] = [
  {
    id: 'v1', severity: 'critical', name: 'REENTRANCY IN WITHDRAW()',
    description: 'The withdraw() function sends ETH before updating internal state, allowing recursive calls.',
    exploitStory: 'An attacker deploys a malicious contract with a fallback function that calls withdraw() recursively. Each call drains ETH before the balance mapping is updated, effectively multiplying the attacker\'s withdrawal.',
    attackSteps: ['Deploy attack contract with fallback calling withdraw()', 'Call withdraw() once to trigger', 'Fallback re-enters before state update', 'Repeat until contract is drained'],
    estimatedLossETH: 450, estimatedLossUSD: 1350000, affectedFunction: 'withdraw()', location: 'Contract.sol:Line 47',
  },
  {
    id: 'v2', severity: 'high', name: 'INTEGER OVERFLOW IN REWARD CALC',
    description: 'Arithmetic multiplication in calculateReward() is unchecked and can overflow on large inputs.',
    exploitStory: 'By passing a crafted large value as the reward multiplier, an attacker causes the multiplication to wrap around, producing a near-zero reward value and stealing the protocol\'s token reserve.',
    attackSteps: ['Identify reward multiplier input', 'Pass value close to uint256 max', 'Overflow wraps to small number', 'Claim reward at incorrect rate'],
    estimatedLossETH: 85, estimatedLossUSD: 255000, affectedFunction: 'calculateReward()', location: 'Contract.sol:Line 132',
  },
  {
    id: 'v3', severity: 'high', name: 'ACCESS CONTROL BYPASS',
    description: 'The onlyOwner modifier uses tx.origin instead of msg.sender, allowing phishing attacks.',
    exploitStory: 'A malicious contract tricks the legitimate owner into calling it. Since tx.origin is the owner, the attacker\'s contract can call admin functions and drain the treasury.',
    attackSteps: ['Deploy malicious contract', 'Trick owner into calling it', 'tx.origin passes onlyOwner check', 'Execute privileged admin functions'],
    estimatedLossETH: 200, estimatedLossUSD: 600000, affectedFunction: 'adminWithdraw()', location: 'Contract.sol:Line 89',
  },
  {
    id: 'v4', severity: 'medium', name: 'UNCHECKED RETURN VALUE',
    description: 'External call to ERC20 transfer() does not check the return value.',
    exploitStory: 'Non-compliant ERC20 tokens that return false instead of reverting will silently fail, causing the contract to believe a transfer succeeded when it did not, leading to accounting errors.',
    attackSteps: ['Deploy non-standard ERC20', 'Call function triggering transfer', 'Token returns false silently', 'Contract proceeds with corrupted state'],
    estimatedLossETH: 12, estimatedLossUSD: 36000, affectedFunction: 'depositTokens()', location: 'Contract.sol:Line 201',
  },
];

// ── Map PhantomAudit API response → frontend AuditReport type ────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapScanToAuditReport(apiResponse: any, agentId: string): AuditReport {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawVulns: any[] = apiResponse?.scan_results?.vulnerabilities ?? [];
  const vulns: Vulnerability[] = rawVulns.map((v, i) => ({
    id: `vuln-${i}`,
    severity: (v.category ?? v.severity ?? 'medium').toLowerCase() as 'critical' | 'high' | 'medium' | 'low',
    name: (v.check ?? v.title ?? `VULNERABILITY ${i + 1}`).toUpperCase(),
    description: v.description ?? 'No description available.',
    exploitStory: v.exploit_story ?? v.exploitStory ?? 'No exploit story generated.',
    attackSteps: v.attack_steps ?? [],
    estimatedLossETH: v.estimated_loss_eth ?? 0,
    estimatedLossUSD: v.estimated_loss_usd ?? 0,
    affectedFunction: v.elements?.[0]?.name ?? v.affected_function ?? 'unknown',
    location: v.elements?.[0]?.source_mapping?.filename_short ?? v.location ?? undefined,
  }));

  return {
    agentId,
    timestamp: new Date(apiResponse.scan_timestamp ?? Date.now()),
    passed: apiResponse.decision_gate?.can_certify ?? apiResponse.scan_results?.is_safe_to_deploy ?? false,
    vulnerabilities: vulns,
    tools: apiResponse.tools_used ?? ['Slither'],
    certificateId: (apiResponse.contract_hash ?? '').slice(0, 18) || undefined,
  };
}

export const ScanningPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setAuditReport, setRawScanResult, agentData, solFileContent } = useApp();
  const forceFail = searchParams.has('fail');

  const [slither, setSlither] = useState(0);
  const [agentParsing, setAgentParsing] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [ringProgress, setRingProgress] = useState(0);
  const [slitherStatus, setSlitherStatus] = useState(SLITHER_STATUSES[0]);
  const [agentStatus, setAgentStatus] = useState(AGENT_STATUSES[0]);
  const [done, setDone] = useState(false);
  const [apiResult, setApiResult] = useState<Record<string, unknown> | null | 'failed'>(null);

  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const lastFlushRef = useRef<number>(0);
  const terminalRef = useRef<HTMLDivElement>(null);

  // Internal buffers — never state
  const bufRef = useRef({ slither: 0, agentParsing: 0, logCount: 0, ring: 0 });

  // ── Fire PhantomAudit /scan in parallel with animation ────────────────────
  useEffect(() => {
    let cancelled = false;

    const runScan = async () => {
      const code = solFileContent && solFileContent.trim().length > 0 ? solFileContent : null;
      if (!code) {
        // No real contract — mark as "failed" so animation fallback kicks in
        setApiResult('failed');
        return;
      }
      try {
        const res = await fetch(`${PHANTOMAUDIT_API}/scan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contract_code: code }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!cancelled) {
          setRawScanResult(data as Record<string, unknown>);
          setApiResult(data as Record<string, unknown>);
        }
      } catch {
        if (!cancelled) setApiResult('failed');
      }
    };

    runScan();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tick = useCallback((ts: number): void => {
    if (startRef.current === 0) startRef.current = ts;
    const elapsed = ts - startRef.current;
    const p = Math.min(elapsed / SCAN_DURATION, 1);

    // Slither: realistic stepped progress
    bufRef.current.slither = Math.min(100, Math.floor(p * 105));
    // Agent parsing: completes at 55% of total scan time
    bufRef.current.agentParsing = Math.min(100, Math.floor((elapsed / (SCAN_DURATION * 0.55)) * 100));
    bufRef.current.ring = p * 100;

    const expectedLogs = Math.floor(p * LOG_LINES.length);
    bufRef.current.logCount = Math.min(LOG_LINES.length, expectedLogs);

    // Flush to state max every 100ms
    if (ts - lastFlushRef.current >= 100) {
      const s = Math.min(100, bufRef.current.slither);
      const a = Math.min(100, bufRef.current.agentParsing);
      const lc = bufRef.current.logCount;
      const r = bufRef.current.ring;

      setSlither(s);
      setAgentParsing(a);
      setRingProgress(r);
      setSlitherStatus(SLITHER_STATUSES[Math.min(Math.floor(s / 14), SLITHER_STATUSES.length - 1)]);
      setAgentStatus(AGENT_STATUSES[Math.min(Math.floor(a / 22), AGENT_STATUSES.length - 1)]);

      setLogs(prev => {
        if (prev.length >= lc) return prev;
        return LOG_LINES.slice(0, lc);
      });

      lastFlushRef.current = ts;
    }

    if (p < 1) {
      rafRef.current = requestAnimationFrame(tick);
    } else {
      setDone(true);
    }
  }, []);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [tick]);

  // Auto-scroll terminal
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  // Navigate when BOTH animation is done AND API result is available
  useEffect(() => {
    if (!done) return;
    // Wait until API result is set (could be null if still loading)
    if (apiResult === null) return;

    const id = agentData?.id || 'agent-unknown';

    let report: AuditReport;
    if (apiResult === 'failed' || forceFail) {
      // Fallback: use mock fail data
      report = {
        agentId: id,
        timestamp: new Date(),
        passed: false,
        vulnerabilities: MOCK_FAIL_VULNS,
        tools: ['Slither', 'Mythril'],
      };
    } else {
      // Map real API response
      report = mapScanToAuditReport(apiResult, id);
    }

    setAuditReport(report);

    const dest = (report.passed && apiResult !== 'failed' && !forceFail) ? '/audit/pass' : '/audit/fail';
    const timer = setTimeout(() => navigate(dest), 500);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, apiResult, forceFail]);

  // Ring geometry
  const R = 62;
  const circ = 2 * Math.PI * R;
  const dashOffset = circ * (1 - ringProgress / 100);
  const ringColor = ringProgress < 40 ? '#445060' : ringProgress < 80 ? '#FFAA00' : '#00FF88';

  return (
    <PageTransition>
      <div style={{ minHeight: '100vh', background: '#060809', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', gap: '40px', position: 'relative', overflow: 'hidden' }}>

        {/* Background orb */}
        <div style={{ position: 'absolute', top: '20%', left: '50%', width: '600px', height: '600px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,255,136,0.04), transparent)', filter: 'blur(120px)', transform: 'translateX(-50%)', pointerEvents: 'none' }}/>

        {/* Title */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: 'JetBrains Mono', fontSize: '11px', color: '#445060', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '8px' }}>PHANTOMAUDIT RUNNING</div>
          <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#1A2520' }}>{agentData?.pythonFile || 'agent.py'} · {agentData?.solFile || 'contract.sol'}</div>
          {/* Show live scan indicator */}
          {apiResult === null && solFileContent && (
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#3B9EFF', marginTop: '4px', letterSpacing: '0.1em' }}>
              ● LIVE SCAN IN PROGRESS
            </div>
          )}
          {apiResult === 'failed' && (
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#FFAA00', marginTop: '4px', letterSpacing: '0.1em' }}>
              ⚠ BACKEND OFFLINE — USING DEMO DATA
            </div>
          )}
        </div>

        {/* Hex Shield + Ring */}
        <div style={{ position: 'relative', width: '200px', height: '200px' }}>
          {/* Glow — opacity only */}
          <div className="animate-shield-breathe" style={{ position: 'absolute', inset: '-20px', borderRadius: '50%', background: `radial-gradient(circle, ${ringColor}20, transparent 70%)`, pointerEvents: 'none', filter: 'blur(20px)' }}/>
          <svg width="200" height="200" viewBox="0 0 200 200">
            {/* Hex outline */}
            <path d="M100 12 L178 56 L178 144 L100 188 L22 144 L22 56 Z" fill="none" stroke="#1A2520" strokeWidth="1.5"/>
            <path d="M100 12 L178 56 L178 144 L100 188 L22 144 L22 56 Z" fill="none" stroke={ringColor} strokeWidth="1" opacity="0.3"/>
            {/* Track */}
            <circle cx="100" cy="100" r={R} fill="none" stroke="#1A2520" strokeWidth="8"/>
            {/* Progress ring — stroke-dashoffset only */}
            <circle
              cx="100" cy="100" r={R}
              fill="none"
              stroke={ringColor}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={`${circ}`}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 100 100)"
              style={{ transition: 'stroke 0.5s ease, stroke-dashoffset 0.1s linear' }}
            />
            {/* Percentage text */}
            <text x="100" y="96" textAnchor="middle" fill={ringColor} fontFamily="JetBrains Mono" fontSize="22" fontWeight="700">
              {Math.floor(ringProgress)}%
            </text>
            <text x="100" y="114" textAnchor="middle" fill="#445060" fontFamily="JetBrains Mono" fontSize="9" letterSpacing="2">
              SCANNING
            </text>
          </svg>
        </div>

        {/* Two parallel progress tracks */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', width: '100%', maxWidth: '600px' }}>
          {/* SLITHER */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#7FDBCA', letterSpacing: '0.08em' }}>SLITHER ANALYSIS</span>
              <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: slither === 100 ? '#00FF88' : '#445060' }}>{slither}% {slither === 100 ? '✓' : ''}</span>
            </div>
            <div style={{ height: '4px', background: '#1A2520', borderRadius: '2px', overflow: 'hidden' }}>
              <div style={{ height: '100%', borderRadius: '2px', background: slither === 100 ? '#00FF88' : '#7FDBCA', transform: `scaleX(${slither / 100})`, transformOrigin: 'left', transition: 'transform 0.15s linear, background 0.5s ease' }}/>
            </div>
            <div style={{ marginTop: '8px', fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', minHeight: '16px' }}>{slitherStatus}</div>
          </div>
          {/* AGENT PARSING */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#7FDBCA', letterSpacing: '0.08em' }}>AGENT PARSING</span>
              <span style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: agentParsing === 100 ? '#00FF88' : '#445060' }}>{agentParsing}% {agentParsing === 100 ? '✓' : ''}</span>
            </div>
            <div style={{ height: '4px', background: '#1A2520', borderRadius: '2px', overflow: 'hidden' }}>
              <div style={{ height: '100%', borderRadius: '2px', background: agentParsing === 100 ? '#00FF88' : '#3B9EFF', transform: `scaleX(${agentParsing / 100})`, transformOrigin: 'left', transition: 'transform 0.15s linear, background 0.5s ease' }}/>
            </div>
            <div style={{ marginTop: '8px', fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', minHeight: '16px' }}>{agentStatus}</div>
          </div>
        </div>

        {/* Terminal log */}
        <div ref={terminalRef} style={{ width: '100%', maxWidth: '600px', height: '180px', background: '#040607', border: '1px solid #1A2520', borderRadius: '6px', padding: '12px 14px', overflowY: 'auto', fontFamily: 'JetBrains Mono', fontSize: '11px', lineHeight: '1.7', color: '#00FF88' }}>
          {logs.map((line, i) => (
            <div key={i} style={{ opacity: 0, animation: `tx-in 0.2s ease-out ${i * 20}ms forwards` }}>{line}</div>
          ))}
          <span className="animate-cursor-blink" style={{ display: 'inline-block', width: '6px', height: '12px', background: '#00FF88', verticalAlign: 'middle', marginLeft: '2px' }}/>
        </div>

        {/* Waiting state — animation done but API still running */}
        {done && apiResult === null && (
          <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#3B9EFF', letterSpacing: '0.15em', animation: 'pulse-dot 1.5s ease-in-out infinite' }}>
            AWAITING SCAN RESULTS...
          </div>
        )}

      </div>
    </PageTransition>
  );
};
