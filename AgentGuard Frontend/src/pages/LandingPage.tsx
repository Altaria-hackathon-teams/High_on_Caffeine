import React, { useRef, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';
import type { Agent } from '../types';

/* ─── Stat data ──────────────────────────────────────────── */
const STATS = [
  { value: '$3.2B', label: 'lost to DeFi exploits in 2024', sub: 'across 197 documented incidents' },
  { value: '90%', label: 'of on-chain AI agents unaudited', sub: 'operating without any security review' },
  { value: '0', label: 'automated mitigation tools exist', sub: 'until now — AgentGuard changes that' },
];

/* ─── Cycling words for headline ────────────────────────── */
const CYCLING_WORDS = ['AGENT', 'CONTRACT', 'PROTOCOL', 'FUTURE', 'ASSETS'];

/* ─── Icons ──────────────────────────────────────────────── */
const AgentBrainIcon = () => (
  <svg width="52" height="52" viewBox="0 0 36 36" fill="none">
    <circle cx="18" cy="7" r="3.5" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="7" cy="28" r="3.5" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="29" cy="28" r="3.5" stroke="currentColor" strokeWidth="1.5" />
    <line x1="15.1" y1="9.9" x2="9.9" y2="24.9" stroke="currentColor" strokeWidth="1.2" />
    <line x1="20.9" y1="9.9" x2="26.1" y2="24.9" stroke="currentColor" strokeWidth="1.2" />
    <line x1="10.5" y1="28" x2="25.5" y2="28" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

const DiamondIcon = () => (
  <svg width="52" height="52" viewBox="0 0 36 36" fill="none">
    <path d="M18 3 L33 18 L18 33 L3 18 Z" stroke="currentColor" strokeWidth="1.5" />
    <path d="M18 3 L18 33" stroke="currentColor" strokeWidth="0.75" strokeDasharray="2,2.5" />
    <path d="M3 18 L33 18" stroke="currentColor" strokeWidth="0.75" strokeDasharray="2,2.5" />
  </svg>
);

const ShieldIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <path d="M12 2L4 5.5V12c0 4.5 3.2 8.5 8 9.8C16.8 20.5 20 16.5 20 12V5.5L12 2z"
      stroke="url(#shieldGrad)" strokeWidth="1.5" fill="none" />
    <path d="M9 12l2 2 4-4" stroke="url(#shieldGrad)" strokeWidth="1.5" strokeLinecap="round" />
    <defs>
      <linearGradient id="shieldGrad" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F59E0B" />
        <stop offset="1" stopColor="#EF4444" />
      </linearGradient>
    </defs>
  </svg>
);

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M3 8l3 3 7-7" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const UploadIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"
      stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* ─── Upload Zone ─────────────────────────────────────────── */
function UploadZone({ label, sublabel, accept, file, onFileChange, icon }: {
  label: string; sublabel: string; accept: string; file: File | null;
  onFileChange: (f: File | null) => void; icon: React.ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputId = `upload-${label.replace(/\s/g, '-')}`;
  const active = hovered || dragging || !!file;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onFileChange(f);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => (document.getElementById(inputId) as HTMLInputElement)?.click()}
      style={{
        position: 'relative',
        cursor: 'pointer',
        borderRadius: '16px',
        padding: '40px 32px',
        textAlign: 'center',
        transition: 'all 0.3s ease',
        background: file
          ? 'linear-gradient(135deg, rgba(245,158,11,0.08), rgba(239,68,68,0.05))'
          : active
            ? 'rgba(245,158,11,0.05)'
            : 'rgba(255,255,255,0.02)',
        border: file
          ? '1.5px solid rgba(245,158,11,0.5)'
          : active
            ? '1.5px solid rgba(245,158,11,0.3)'
            : '1.5px solid rgba(255,255,255,0.07)',
        boxShadow: file
          ? '0 0 30px rgba(245,158,11,0.08), inset 0 0 30px rgba(245,158,11,0.03)'
          : active
            ? '0 0 20px rgba(245,158,11,0.06)'
            : 'none',
      }}
    >
      <input id={inputId} type="file" accept={accept} style={{ display: 'none' }}
        onChange={e => { if (e.target.files?.[0]) onFileChange(e.target.files[0]); }} />

      {/* Corner accents */}
      {[
        { top: 8, left: 8, borderTop: '2px solid', borderLeft: '2px solid' },
        { top: 8, right: 8, borderTop: '2px solid', borderRight: '2px solid' },
        { bottom: 8, left: 8, borderBottom: '2px solid', borderLeft: '2px solid' },
        { bottom: 8, right: 8, borderBottom: '2px solid', borderRight: '2px solid' },
      ].map((s, i) => (
        <div key={i} style={{
          position: 'absolute', width: 14, height: 14,
          borderColor: file ? 'rgba(245,158,11,0.6)' : 'rgba(255,255,255,0.1)',
          transition: 'border-color 0.3s', ...s
        }} />
      ))}

      {/* Icon */}
      <div style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 80, height: 80, borderRadius: '50%', marginBottom: 20,
        background: file
          ? 'linear-gradient(135deg, rgba(245,158,11,0.15), rgba(239,68,68,0.1))'
          : 'rgba(255,255,255,0.04)',
        border: file ? '1px solid rgba(245,158,11,0.3)' : '1px solid rgba(255,255,255,0.06)',
        color: file ? '#F59E0B' : active ? 'rgba(245,158,11,0.6)' : 'rgba(255,255,255,0.25)',
        transition: 'all 0.3s ease',
      }}>
        {icon}
      </div>

      {/* File state */}
      {file ? (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 6 }}>
            <CheckIcon />
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: '#10B981', letterSpacing: '0.05em' }}>
              FILE LOADED
            </span>
          </div>
          <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: '#F59E0B', letterSpacing: '0.03em', marginBottom: 4 }}>
            {file.name.length > 28 ? file.name.slice(0, 25) + '...' : file.name}
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', fontFamily: "'JetBrains Mono', monospace" }}>
            {(file.size / 1024).toFixed(1)} KB · click to replace
          </div>
        </div>
      ) : (
        <div>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.85)', letterSpacing: '0.08em', marginBottom: 6, textTransform: 'uppercase' }}>
            {label}
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.04em' }}>
            {sublabel}
          </div>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 16,
            padding: '7px 14px', borderRadius: 6,
            background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.15)',
            color: 'rgba(245,158,11,0.7)', fontSize: 11,
            fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.06em',
            transition: 'all 0.2s',
          }}>
            <UploadIcon />
            BROWSE OR DROP
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Step Indicator ─────────────────────────────────────── */
function StepIndicator({ current }: { current: number }) {
  const steps = ['UPLOAD', 'AUDIT', 'DEPLOY'];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 48 }}>
      {steps.map((s, i) => (
        <React.Fragment key={s}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              background: i === current
                ? 'linear-gradient(135deg, #F59E0B, #EF4444)'
                : i < current
                  ? 'rgba(245,158,11,0.15)'
                  : 'rgba(255,255,255,0.04)',
              border: i === current
                ? 'none'
                : i < current
                  ? '1px solid rgba(245,158,11,0.3)'
                  : '1px solid rgba(255,255,255,0.08)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 13, fontWeight: 700,
              color: i === current ? '#000' : i < current ? '#F59E0B' : 'rgba(255,255,255,0.3)',
              transition: 'all 0.3s',
              boxShadow: i === current ? '0 0 20px rgba(245,158,11,0.4)' : 'none',
            }}>
              {i < current ? '✓' : i + 1}
            </div>
            <span style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
              letterSpacing: '0.12em',
              color: i === current ? '#F59E0B' : 'rgba(255,255,255,0.25)',
            }}>{s}</span>
          </div>
          {i < steps.length - 1 && (
            <div style={{
              flex: 1, height: 1, margin: '0 8px', marginBottom: 24,
              background: i < current
                ? 'linear-gradient(90deg, rgba(245,158,11,0.5), rgba(245,158,11,0.1))'
                : 'rgba(255,255,255,0.06)',
              transition: 'background 0.3s',
            }} />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

/* ─── Cycling Word Component ─────────────────────────────── */
function CyclingWord() {
  const [index, setIndex] = useState(0);
  const [animState, setAnimState] = useState<'visible' | 'exit' | 'enter'>('visible');

  useEffect(() => {
    const interval = setInterval(() => {
      // Start exit animation
      setAnimState('exit');
      setTimeout(() => {
        setIndex(i => (i + 1) % CYCLING_WORDS.length);
        setAnimState('enter');
        setTimeout(() => {
          setAnimState('visible');
        }, 400);
      }, 400);
    }, 2600);
    return () => clearInterval(interval);
  }, []);

  const getTransform = () => {
    if (animState === 'exit') return 'translateY(-100%) skewY(-4deg)';
    if (animState === 'enter') return 'translateY(60%) skewY(4deg)';
    return 'translateY(0) skewY(0deg)';
  };

  const getOpacity = () => {
    if (animState === 'visible') return 1;
    return 0;
  };

  return (
    <span style={{
      display: 'inline-block',
      overflow: 'hidden',
      verticalAlign: 'bottom',
      position: 'relative',
    }}>
      <span style={{
        display: 'inline-block',
        background: 'linear-gradient(135deg, #F59E0B 0%, #EF4444 100%)',
        backgroundClip: 'text',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        transform: getTransform(),
        opacity: getOpacity(),
        transition: 'transform 0.4s cubic-bezier(0.76, 0, 0.24, 1), opacity 0.4s ease',
        willChange: 'transform, opacity',
      }}>
        {CYCLING_WORDS[index]}
      </span>
    </span>
  );
}

/* ─── Main Page ──────────────────────────────────────────── */
export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { setAgentData, setSolFileContent, setTargetAmountETH } = useApp();
  const [loading, setLoading] = useState(false);
  const [pythonFile, setPythonFile] = useState<File | null>(null);
  const [solFile, setSolFile] = useState<File | null>(null);
  const [currentStat, setCurrentStat] = useState(0);
  const [mounted, setMounted] = useState(false);
  const orb1Ref = useRef<HTMLDivElement>(null);
  const orb2Ref = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const statTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isFormComplete = pythonFile && solFile;

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 50);
    return () => clearTimeout(t);
  }, []);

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

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!orb1Ref.current || !orb2Ref.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const ox = (e.clientX - cx) * 0.02;
      const oy = (e.clientY - cy) * 0.02;
      orb1Ref.current.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
      orb2Ref.current.style.transform = `translate(calc(-50% + ${-ox * 0.6}px), calc(-50% + ${-oy * 0.6}px))`;
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = 'auto'; };
  }, []);

  const handleDeploy = async (forceFail: boolean = false): Promise<void> => {
    if (!pythonFile || !solFile) return;
    setLoading(true);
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
    } catch { setSolFileContent(''); }
    setTargetAmountETH(0.0000001);
    const agent: Agent = {
      id: 'agent-' + Math.random().toString(36).substring(2, 9),
      name: 'agent-alpha',
      pythonFile: pythonFile.name,
      solFile: solFile.name,
      goal: 'Optimize liquidity provision on Uniswap v3',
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
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&family=Bebas+Neue&display=swap');
 
        .landing-root {
          min-height: 100vh;
          background: #080A0E;
          color: #E2E8F0;
          overflow: hidden;
          position: relative;
        }
 
        /* Grid background */
        .landing-root::before {
          content: '';
          position: fixed;
          inset: 0;
          background-image:
            linear-gradient(rgba(245,158,11,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(245,158,11,0.03) 1px, transparent 1px);
          background-size: 60px 60px;
          pointer-events: none;
          z-index: 0;
        }
 
        .orb {
          position: fixed;
          border-radius: 50%;
          pointer-events: none;
          z-index: 0;
          will-change: transform;
        }
 
        .fade-in {
          opacity: 0;
          transform: translateY(16px);
          transition: opacity 0.6s ease, transform 0.6s ease;
        }
        .fade-in.visible { opacity: 1; transform: translateY(0); }
        .fade-in.d1 { transition-delay: 0.1s; }
        .fade-in.d2 { transition-delay: 0.2s; }
        .fade-in.d3 { transition-delay: 0.35s; }
        .fade-in.d4 { transition-delay: 0.5s; }
        .fade-in.d5 { transition-delay: 0.65s; }
 
        .stat-card-new {
          animation: stat-fade 0.5s ease;
        }
        @keyframes stat-fade {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
 
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
 
        .deploy-btn {
          width: 100%;
          padding: 18px 32px;
          border: none;
          border-radius: 12px;
          cursor: pointer;
          font-family: 'JetBrains Mono', monospace;
          font-size: 14px;
          font-weight: 700;
          letter-spacing: 0.12em;
          color: #000;
          position: relative;
          overflow: hidden;
          transition: all 0.3s ease;
          background: linear-gradient(135deg, #F59E0B 0%, #EF4444 100%);
          box-shadow: 0 0 30px rgba(245,158,11,0.25), 0 4px 20px rgba(0,0,0,0.4);
        }
        .deploy-btn::before {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, #FBBF24 0%, #F87171 100%);
          opacity: 0;
          transition: opacity 0.3s;
        }
        .deploy-btn:hover::before { opacity: 1; }
        .deploy-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 0 50px rgba(245,158,11,0.4), 0 8px 30px rgba(0,0,0,0.5);
        }
        .deploy-btn:active { transform: translateY(0px); }
        .deploy-btn:disabled {
          opacity: 0.35;
          cursor: not-allowed;
          transform: none;
          box-shadow: none;
        }
        .deploy-btn:disabled::before { opacity: 0; }
        .deploy-btn span { position: relative; z-index: 1; }
 
        .process-card-new {
          background: rgba(255,255,255,0.02);
          border: 1px solid rgba(255,255,255,0.06);
          border-radius: 12px;
          padding: 24px;
          flex: 1;
          transition: all 0.3s ease;
          position: relative;
          overflow: hidden;
        }
        .process-card-new::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 2px;
          background: linear-gradient(90deg, #F59E0B, #EF4444);
          transform: scaleX(0);
          transition: transform 0.3s ease;
          transform-origin: left;
        }
        .process-card-new:hover::before { transform: scaleX(1); }
        .process-card-new:hover {
          background: rgba(245,158,11,0.03);
          border-color: rgba(245,158,11,0.15);
          transform: translateY(-3px);
        }
 
        .stat-dot-new {
          width: 6px; height: 6px;
          border-radius: 50%;
          cursor: pointer;
          transition: all 0.2s;
          background: rgba(255,255,255,0.15);
        }
        .stat-dot-new.active {
          background: linear-gradient(135deg, #F59E0B, #EF4444);
          box-shadow: 0 0 8px rgba(245,158,11,0.5);
        }
 
        .divider-gradient {
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(245,158,11,0.15), rgba(239,68,68,0.1), transparent);
          margin: 32px 0;
        }
 
        .file-ready-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 4px 10px;
          border-radius: 20px;
          background: rgba(16,185,129,0.1);
          border: 1px solid rgba(16,185,129,0.2);
          font-size: 10px;
          font-family: 'JetBrains Mono', monospace;
          color: #10B981;
          letter-spacing: 0.06em;
          margin-left: 8px;
        }
      `}</style>

      <div ref={containerRef} className="landing-root">

        {/* Ambient orbs */}
        <div ref={orb1Ref} className="orb" style={{
          left: '20%', top: '15%', width: 600, height: 600,
          background: 'radial-gradient(circle, rgba(245,158,11,0.06) 0%, transparent 70%)',
          filter: 'blur(80px)',
        }} />
        <div ref={orb2Ref} className="orb" style={{
          right: '10%', bottom: '10%', width: 500, height: 500,
          background: 'radial-gradient(circle, rgba(239,68,68,0.05) 0%, transparent 70%)',
          filter: 'blur(80px)',
        }} />

        {/* Diagonal accent line */}
        <div style={{
          position: 'fixed', top: 0, right: '35%', width: 1, height: '100vh',
          background: 'linear-gradient(180deg, transparent, rgba(245,158,11,0.06), transparent)',
          pointerEvents: 'none', zIndex: 0,
        }} />

        {/* ── Navbar ─────────────────────────────────── */}
        <nav style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 40px', height: 60,
          background: 'rgba(8,10,14,0.85)',
          borderBottom: '1px solid rgba(255,255,255,0.05)',
          backdropFilter: 'blur(12px)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldIcon />
            <span style={{
              fontFamily: "'Space Grotesk', sans-serif", fontSize: 16,
              fontWeight: 700, letterSpacing: '0.08em', color: '#E2E8F0',
            }}>AgentGuard</span>
          </div>
        </nav>

        {/* ── Main layout ───────────────────────────── */}
        <div style={{
          display: 'flex', minHeight: '100vh', paddingTop: 60,
          position: 'relative', zIndex: 1,
        }}>

          {/* LEFT sidebar */}
          <div style={{
            width: 300, flexShrink: 0,
            borderRight: '1px solid rgba(255,255,255,0.04)',
            padding: '48px 32px',
            display: 'flex', flexDirection: 'column', gap: 0,
          }}>
            <div style={{
              fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
              letterSpacing: '0.2em', color: 'rgba(255,255,255,0.25)',
              marginBottom: 24,
            }}>WHY THIS MATTERS</div>

            {/* Stat card */}
            <div key={currentStat} className="stat-card-new" style={{
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid rgba(255,255,255,0.06)',
              borderRadius: 12, padding: '28px 24px',
              position: 'relative', overflow: 'hidden',
            }}>
              {/* Top fire accent */}
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, height: 2,
                background: 'linear-gradient(90deg, #F59E0B, #EF4444)',
              }} />
              <div style={{
                fontFamily: "'Bebas Neue', sans-serif", fontSize: 52,
                color: 'transparent',
                backgroundImage: 'linear-gradient(135deg, #F59E0B, #EF4444)',
                backgroundClip: 'text', WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                lineHeight: 1, marginBottom: 10,
              }}>{stat.value}</div>
              <div style={{
                fontFamily: "'Space Grotesk', sans-serif", fontSize: 13,
                fontWeight: 600, color: 'rgba(255,255,255,0.8)', marginBottom: 8,
                lineHeight: 1.4,
              }}>{stat.label}</div>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                color: 'rgba(255,255,255,0.3)', lineHeight: 1.5,
              }}>{stat.sub}</div>
            </div>

            {/* Stat dots */}
            <div style={{ display: 'flex', gap: 6, marginTop: 16 }}>
              {STATS.map((_, i) => (
                <div key={i} onClick={() => setCurrentStat(i)}
                  className={`stat-dot-new ${i === currentStat ? 'active' : ''}`} />
              ))}
            </div>
          </div>

          {/* RIGHT main form */}
          <div style={{
            flex: 1, padding: '48px 60px',
            display: 'flex', flexDirection: 'column',
            maxWidth: 900,
          }}>

            {/* Step indicator */}
            <div className={`fade-in d1 ${mounted ? 'visible' : ''}`}>
              <StepIndicator current={0} />
            </div>

            {/* Headline */}
            <div className={`fade-in d2 ${mounted ? 'visible' : ''}`} style={{ marginBottom: 48 }}>
              <div style={{
                display: 'inline-block',
                fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                letterSpacing: '0.2em', color: '#F59E0B',
                padding: '5px 12px', marginBottom: 16,
                border: '1px solid rgba(245,158,11,0.2)',
                borderRadius: 4,
                background: 'rgba(245,158,11,0.06)',
              }}>
                UPLOAD YOUR FILES
              </div>
              <h1 style={{
                fontFamily: "'Bebas Neue', sans-serif",
                fontSize: 'clamp(48px, 6vw, 80px)',
                lineHeight: 0.95, letterSpacing: '0.02em',
                margin: 0, marginBottom: 16,
                background: 'linear-gradient(135deg, #F1F5F9 0%, rgba(241,245,249,0.6) 100%)',
                backgroundClip: 'text', WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}>
                SHIELD YOUR<br />
                <CyclingWord />
              </h1>
              <p style={{
                fontFamily: "'Space Grotesk', sans-serif", fontSize: 16,
                color: 'rgba(255,255,255,0.4)', margin: 0,
                letterSpacing: '0.04em',
              }}>
                Before it touches the chain. Upload your agent and contract files below.
              </p>
              {/* Underline */}
              <div style={{
                marginTop: 20, height: 2, width: 80,
                background: 'linear-gradient(90deg, #F59E0B, #EF4444)',
                borderRadius: 1,
              }} />
            </div>

            {/* Upload grid */}
            <div className={`fade-in d3 ${mounted ? 'visible' : ''}`}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
                <div>
                  <div style={{
                    display: 'flex', alignItems: 'center', marginBottom: 10,
                  }}>
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                      letterSpacing: '0.15em', color: 'rgba(255,255,255,0.4)',
                    }}>AGENT FILE</span>
                    {pythonFile && (
                      <span className="file-ready-badge">✓ READY</span>
                    )}
                  </div>
                  <UploadZone
                    label="Upload Your Agent File"
                    sublabel="Drop your .py agent file here"
                    accept=".py"
                    file={pythonFile}
                    onFileChange={setPythonFile}
                    icon={<AgentBrainIcon />}
                  />
                </div>
                <div>
                  <div style={{
                    display: 'flex', alignItems: 'center', marginBottom: 10,
                  }}>
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                      letterSpacing: '0.15em', color: 'rgba(255,255,255,0.4)',
                    }}>CONTRACT FILE</span>
                    {solFile && (
                      <span className="file-ready-badge">✓ READY</span>
                    )}
                  </div>
                  <UploadZone
                    label="Upload Your Sol File"
                    sublabel="Drop your .sol Solidity file here"
                    accept=".sol"
                    file={solFile}
                    onFileChange={setSolFile}
                    icon={<DiamondIcon />}
                  />
                </div>
              </div>
            </div>

            {/* File readiness bar */}
            {(pythonFile || solFile) && (
              <div className={`fade-in d4 ${mounted ? 'visible' : ''}`} style={{
                display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20,
                padding: '12px 16px', borderRadius: 8,
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.05)',
              }}>
                <div style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', borderRadius: 2,
                    width: pythonFile && solFile ? '100%' : '50%',
                    background: 'linear-gradient(90deg, #F59E0B, #EF4444)',
                    transition: 'width 0.5s ease',
                  }} />
                </div>
                <span style={{
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                  color: 'rgba(255,255,255,0.3)', letterSpacing: '0.08em',
                  whiteSpace: 'nowrap',
                }}>
                  {pythonFile && solFile ? '2 / 2 FILES READY' : '1 / 2 FILES READY'}
                </span>
              </div>
            )}

            {/* Deploy button */}
            <div className={`fade-in d4 ${mounted ? 'visible' : ''}`}>
              <button
                onClick={() => handleDeploy(false)}
                disabled={!isFormComplete || loading}
                className="deploy-btn"
              >
                <span>{loading ? '⚡ INITIALIZING SHIELD...' : '⚡ DEPLOY SHIELD'}</span>
              </button>
            </div>

            {/* Demo fail link */}
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button
                onClick={() => { if (isFormComplete && !loading) handleDeploy(true); }}
                style={{
                  background: 'none', border: 'none',
                  fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                  color: 'rgba(255,255,255,0.15)', cursor: 'pointer',
                  letterSpacing: '0.1em', transition: 'color 0.2s',
                }}
                onMouseEnter={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
                onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.15)'; }}
              >
                demo: test audit fail path
              </button>
            </div>

            {/* Divider */}
            <div className="divider-gradient" />

            {/* What happens next */}
            <div className={`fade-in d5 ${mounted ? 'visible' : ''}`}>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace", fontSize: 9,
                letterSpacing: '0.2em', color: 'rgba(255,255,255,0.25)',
                marginBottom: 16,
              }}>WHAT HAPPENS NEXT</div>
              <div style={{ display: 'flex', gap: 12 }}>
                {[
                  { num: '01', title: 'PHANTOM AUDIT RUNS', desc: 'Slither + Mythril scan for 90+ vulnerabilities. LLM writes the exploit story.' },
                  { num: '02', title: 'CONSTITUTION REVIEW', desc: 'Auto-generated safety rules shown for your approval before anything locks in.' },
                  { num: '03', title: 'MIDDLEWARE LIVE', desc: '3-layer runtime protection active before every transaction hits the chain.' },
                ].map(card => (
                  <div key={card.num} className="process-card-new">
                    <div style={{
                      fontFamily: "'Bebas Neue', sans-serif", fontSize: 28,
                      color: 'transparent',
                      backgroundImage: 'linear-gradient(135deg, rgba(245,158,11,0.4), rgba(239,68,68,0.3))',
                      backgroundClip: 'text', WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      marginBottom: 8,
                    }}>{card.num}</div>
                    <div style={{
                      fontFamily: "'Space Grotesk', sans-serif", fontSize: 11,
                      fontWeight: 700, letterSpacing: '0.1em',
                      color: 'rgba(255,255,255,0.75)', marginBottom: 8,
                    }}>{card.title}</div>
                    <div style={{
                      fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
                      color: 'rgba(255,255,255,0.3)', lineHeight: 1.6,
                    }}>{card.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

      </div>
    </PageTransition>
  );
};