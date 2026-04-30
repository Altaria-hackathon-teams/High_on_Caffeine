import React, { useRef, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
// api.ts imported via ScanningPage; LandingPage only reads the file and stores it
import type { Agent } from '../types';

const STATS = [
  { value: '$3.2B', label: 'lost to DeFi exploits in 2024', sub: 'across 197 documented incidents' },
  { value: '90%', label: 'of on-chain AI agents unaudited', sub: 'operating without any security review' },
  { value: '0', label: 'automated mitigation tools exist', sub: 'until now — AgentGuard changes that' },
];

const AgentBrainIcon = () => (
  <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <circle cx="18" cy="7" r="3.5" stroke="currentColor" strokeWidth="1.5"/>
    <circle cx="7" cy="28" r="3.5" stroke="currentColor" strokeWidth="1.5"/>
    <circle cx="29" cy="28" r="3.5" stroke="currentColor" strokeWidth="1.5"/>
    <line x1="15.1" y1="9.9" x2="9.9" y2="24.9" stroke="currentColor" strokeWidth="1.2"/>
    <line x1="20.9" y1="9.9" x2="26.1" y2="24.9" stroke="currentColor" strokeWidth="1.2"/>
    <line x1="10.5" y1="28" x2="25.5" y2="28" stroke="currentColor" strokeWidth="1.2"/>
  </svg>
);

const DiamondIcon = () => (
  <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
    <path d="M18 3 L33 18 L18 33 L3 18 Z" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M18 3 L18 33" stroke="currentColor" strokeWidth="0.75" strokeDasharray="2,2.5"/>
    <path d="M3 18 L33 18" stroke="currentColor" strokeWidth="0.75" strokeDasharray="2,2.5"/>
  </svg>
);

function UploadZone({ label, accept, file, onFileChange, icon }: {
  label: string; accept: string; file: File | null;
  onFileChange: (f: File | null) => void; icon: React.ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const inputId = `upload-${label.replace(/\s/g, '-')}`;
  const iconColor = file ? '#10B981' : hovered ? '#10B981' : 'rgba(16, 185, 129, 0.3)';

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => (document.getElementById(inputId) as HTMLInputElement)?.click()}
      className={`upload-zone ${file ? 'filled' : ''}`}
    >
      <input id={inputId} type="file" accept={accept} style={{ display: 'none' }}
        onChange={e => { if (e.target.files?.[0]) onFileChange(e.target.files[0]); }} />
      <div style={{ color: iconColor, transition: 'color 0.2s ease', fontSize: '40px', opacity: 0.8 }}>{icon}</div>
      <span className={file ? 'filename' : 'zone-label'}>
        {file ? file.name : label}
      </span>
      {file && <span className='filesize'>
        {(file.size / 1024).toFixed(1)} KB
      </span>}
    </div>
  );
}

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { setAgentData, setSolFileContent } = useApp();
  const [agentGoal, setAgentGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [pythonFile, setPythonFile] = useState<File | null>(null);
  const [solFile, setSolFile] = useState<File | null>(null);
  const [currentStat, setCurrentStat] = useState(0);
  const orb1Ref = useRef<HTMLDivElement>(null);
  const orb2Ref = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const statTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isFormComplete = pythonFile && solFile && agentGoal.trim().length >= 10;

  // Stat rotation via setTimeout (not animation-critical)
  const scheduleStat = useCallback(() => {
    statTimerRef.current = setTimeout(() => {
      setCurrentStat(s => (s + 1) % STATS.length);
      scheduleStat();
    }, 4000);
  }, []);

  useEffect(() => {
    scheduleStat();
    return () => { if (statTimerRef.current) clearTimeout(statTimerRef.current); };
  }, [scheduleStat]);

  // Parallax orbs — transform only
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!orb1Ref.current || !orb2Ref.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const ox = (e.clientX - cx) * 0.025;
      const oy = (e.clientY - cy) * 0.025;
      orb1Ref.current.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
      orb2Ref.current.style.transform = `translate(calc(-50% + ${-ox * 0.7}px), calc(-50% + ${-oy * 0.7}px))`;
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = 'auto'; };
  }, []);

  const handleDeploy = async (forceFail: boolean = false): Promise<void> => {
    if (!agentGoal.trim() || !pythonFile || !solFile) return;
    setLoading(true);

    // Read the .sol file content — ScanningPage will POST it to PhantomAudit
    const readFileAsText = (file: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });

    try {
      const solCode = await readFileAsText(solFile);
      setSolFileContent(solCode);
    } catch {
      // If file read fails, store empty string — ScanningPage will fall back to mock
      setSolFileContent('');
    }

    const agent: Agent = {
      id: 'agent-' + Math.random().toString(36).substring(2, 9),
      name: 'agent-alpha',
      pythonFile: pythonFile.name,
      solFile: solFile.name,
      goal: agentGoal,
      status: 'operating',
      riskScore: 23,
      uptime: 0,
      transactionsProcessed: 0,
      contractAddress: '0x' + Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
      deployed: false,
    };
    setAgentData(agent);
    navigate(forceFail ? '/scanning?fail' : '/scanning');
  };

  const stat = STATS[currentStat];

  return (
    <PageTransition>
      <div ref={containerRef} style={{ position: 'relative', width: '100%', minHeight: '100vh', overflow: 'hidden', background: '#07090F', paddingTop: '60px' }} className='page-root'>

        {/* Background handled by body CSS */}
        {/* Orbs — transform only */}
        <div ref={orb1Ref} style={{ position: 'absolute', left: '25%', top: '30%', width: '500px', height: '500px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(16,185,129,0.07), transparent)', filter: 'blur(100px)', animation: 'orb-drift-1 22s ease-in-out infinite alternate', pointerEvents: 'none', zIndex: 1 }}/>
        <div ref={orb2Ref} style={{ position: 'absolute', right: '15%', bottom: '20%', width: '400px', height: '400px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(59,158,255,0.05), transparent)', filter: 'blur(100px)', animation: 'orb-drift-2 18s ease-in-out infinite alternate', pointerEvents: 'none', zIndex: 1 }}/>

        {/* Navbar */}
        <nav className='navbar animate-in animate-in-navbar'>
          <div className='nav-logo'>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 2L4 5.5V12c0 4.5 3.2 8.5 8 9.8C16.8 20.5 20 16.5 20 12V5.5L12 2z" stroke="#10B981" strokeWidth="1.5" fill="none"/><path d="M9 12l2 2 4-4" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round"/></svg>
            <span>AgentGuard</span>
          </div>
          <div className='nav-right'>
            <span className='version-badge'>v2.0</span>
            <div className='system-status'>
              <div className='status-dot'/>
              <span>SYSTEM ONLINE</span>
            </div>
          </div>
        </nav>

        {/* Two-column main layout */}
        <div className='onboarding-layout'>
          <div className='sidebar-divider'/>

          {/* LEFT — Stat Panel (280px fixed) */}
          <div className='stats-sidebar'>
            <div className='sidebar-label'>WHY THIS MATTERS</div>
            <div key={currentStat} className='stat-card'>
              <div className='stat-number'>
                {stat.value}
              </div>
              <div className='stat-label'>
                {stat.label}
              </div>
              <div className='stat-sub'>
                {stat.sub}
              </div>
            </div>
            {/* Stat dots */}
            <div className='stat-dots'>
              {STATS.map((_, i) => (
                <div key={i} onClick={() => setCurrentStat(i)} className={`stat-dot ${i === currentStat ? 'active' : ''}`}/>
              ))}
            </div>
          </div>

          {/* RIGHT — Form (remaining space) */}
          <div className='form-column'>

              <div className='step-indicator'>
                <div className='step-item'>
                  <div className='step-circle active'>1</div>
                  <span className='step-label active'>UPLOAD</span>
                </div>
                <div className='step-line active'/>
                <div className='step-item'>
                  <div className='step-circle'>2</div>
                  <span className='step-label'>AUDIT</span>
                </div>
                <div className='step-line'/>
                <div className='step-item'>
                  <div className='step-circle'>3</div>
                  <span className='step-label'>DEPLOY</span>
                </div>
              </div>

              {/* Headline */}
              <div style={{ marginBottom: '40px' }} className="animate-in animate-in-hero">
                <h1 className="hero-headline">SHIELD YOUR AGENT</h1>
                <p className="hero-sub">Before it touches the chain.</p>
                <div className="hero-underline"/>
              </div>

              {/* Upload zones */}
              <div className='upload-grid animate-in animate-in-upload'>
                <div>
                  <label className='field-label'>AGENT FILE</label>
                  <UploadZone label="UPLOAD AGENT.PY" accept=".py" file={pythonFile} onFileChange={setPythonFile} icon={<AgentBrainIcon />} />
                </div>
                <div>
                  <label className='field-label'>CONTRACT FILE</label>
                  <UploadZone label="UPLOAD CONTRACT.SOL" accept=".sol" file={solFile} onFileChange={setSolFile} icon={<DiamondIcon />} />
                </div>
              </div>

              {/* Goal input */}
              <div className='animate-in animate-in-input'>
                <label className='field-label'>AGENT GOAL</label>
                <input
                  type="text"
                  className='goal-input'
                  placeholder="e.g., Optimize liquidity provision on Uniswap v3"
                  value={agentGoal}
                  onChange={e => setAgentGoal(e.target.value)}
                  maxLength={200}
                  disabled={loading}
                />
                <div className='char-hint'>
                  {agentGoal.length} / 200
                </div>
              </div>

              {/* Deploy button */}
              <button
                onClick={() => handleDeploy(false)}
                disabled={!isFormComplete || loading}
                className="btn-deploy animate-in animate-in-button"
              >
                {loading ? 'INITIALIZING...' : 'DEPLOY SHIELD ▶'}
              </button>

              {/* Demo fail link */}
              <div style={{ textAlign: 'center', marginTop: '16px', marginBottom: '24px' }}>
                <button onClick={() => { if (isFormComplete && !loading) handleDeploy(true); }} style={{ background: 'none', border: 'none', fontFamily: 'JetBrains Mono', fontSize: '9px', color: 'var(--text-dim)', cursor: 'pointer', letterSpacing: '0.1em', transition: 'color 0.2s ease' }}
                  onMouseEnter={e => { e.currentTarget.style.color = '#475569'; }} onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-dim)'; }}>
                  demo: test audit fail path
                </button>
              </div>

          </div>
        </div>

        {/* What Happens Next Section */}
        <div className='what-happens-section'>
          <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 40px' }}>
            <h2 className='section-title'>WHAT HAPPENS NEXT</h2>
            <div className='process-cards'>
              <div className='process-card'>
                <div className='card-number'>①</div>
                <div className='card-title'>PHANTOM AUDIT RUNS</div>
                <div className='card-description'>Slither + Mythril scan your contract for 90+ vulnerability patterns. LLM writes the exploit story.</div>
              </div>
              <div className='process-card'>
                <div className='card-number'>②</div>
                <div className='card-title'>CONSTITUTION REVIEW</div>
                <div className='card-description'>Auto-generated config shown for your approval before anything is locked in.</div>
              </div>
              <div className='process-card'>
                <div className='card-number'>③</div>
                <div className='card-title'>MIDDLEWARE ACTIVATED</div>
                <div className='card-description'>3-layer runtime protection live before every tx hits the chain.</div>
              </div>
            </div>
          </div>
        </div>

        {/* Status bar */}
        <div className='status-bar animate-in animate-in-status'>
          <div className='status-item'>
            <div className='status-dot-green'/>
            <span className='status-bar-text'>PROTECTING 0 AGENTS</span>
          </div>
          <span className='status-bar-text'>$0 SECURED</span>
          <span className='status-bar-text'>0 EXPLOITS BLOCKED</span>
        </div>

      </div>
    </PageTransition>
  );
};
