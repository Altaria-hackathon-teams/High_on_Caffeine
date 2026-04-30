import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageTransition } from '../components/PageTransition';

const CERT_FIELDS = [
  { key: 'title', delay: 0 },
  { key: 'status', delay: 200 },
  { key: 'contract', delay: 400 },
  { key: 'timestamp', delay: 600 },
  { key: 'tools', delay: 800 },
  { key: 'findings', delay: 1000 },
  { key: 'onchain', delay: 1300 },
  { key: 'stamp', delay: 1600 },
];

export const AuditPassPage: React.FC = () => {
  const navigate = useNavigate();
  const { auditReport, agentData } = useApp();
  const [flashDone, setFlashDone] = useState(false);
  const [visibleFields, setVisibleFields] = useState<Set<string>>(new Set());

  // Flash then reveal
  useEffect(() => {
    const t = setTimeout(() => setFlashDone(true), 900);
    return () => clearTimeout(t);
  }, []);

  // Stagger field reveals
  useEffect(() => {
    if (!flashDone) return;
    CERT_FIELDS.forEach(({ key, delay }) => {
      setTimeout(() => setVisibleFields(s => new Set([...s, key])), delay);
    });
  }, [flashDone]);

  const cert = auditReport;
  const contractAddr = agentData?.contractAddress ?? '0x1234...abcd';
  const shortAddr = contractAddr.length > 20 ? contractAddr.slice(0, 10) + '...' + contractAddr.slice(-8) : contractAddr;

  const field = (key: string, content: React.ReactNode) => (
    <div key={key} style={{ opacity: visibleFields.has(key) ? 1 : 0, transform: visibleFields.has(key) ? 'none' : 'translateY(4px)', transition: 'opacity 0.4s ease, transform 0.4s ease' }}>
      {content}
    </div>
  );

  return (
    <PageTransition>
      <div style={{ minHeight: '100vh', background: '#060809', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', position: 'relative', overflow: 'hidden' }}>

        {/* Green flash overlay */}
        <div style={{ position: 'fixed', inset: 0, background: '#00FF88', pointerEvents: 'none', zIndex: 200, opacity: flashDone ? 0 : 0.9, transition: 'opacity 0.8s ease' }}/>

        {/* Background orb */}
        <div style={{ position: 'absolute', top: '30%', left: '50%', width: '500px', height: '500px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,255,136,0.06), transparent)', filter: 'blur(100px)', transform: 'translateX(-50%)', pointerEvents: 'none' }}/>

        {/* Certificate card */}
        <div style={{
          position: 'relative', width: '100%', maxWidth: '520px', background: '#080E0A',
          border: '1px solid #00FF88', borderRadius: '8px', padding: '40px',
          boxShadow: '0 0 40px rgba(0,255,136,0.1), 0 0 80px rgba(0,255,136,0.04)',
          backgroundImage: 'repeating-linear-gradient(135deg, transparent, transparent 30px, rgba(0,255,136,0.01) 30px, rgba(0,255,136,0.01) 31px)',
        }}>
          {/* Corner accents */}
          {[['top:0,left:0', 'top left'], ['top:0,right:0', 'top right'], ['bottom:0,left:0', 'bottom left'], ['bottom:0,right:0', 'bottom right']].map((_, i) => {
            const positions = [
              { top: 0, left: 0 }, { top: 0, right: 0 }, { bottom: 0, left: 0 }, { bottom: 0, right: 0 }
            ];
            const borders = [
              { borderTop: '2px solid #00FF88', borderLeft: '2px solid #00FF88' },
              { borderTop: '2px solid #00FF88', borderRight: '2px solid #00FF88' },
              { borderBottom: '2px solid #00FF88', borderLeft: '2px solid #00FF88' },
              { borderBottom: '2px solid #00FF88', borderRight: '2px solid #00FF88' },
            ];
            return <div key={i} style={{ position: 'absolute', width: '16px', height: '16px', ...positions[i], ...borders[i] }}/>;
          })}

          {field('title', <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#445060', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '24px', textAlign: 'center' }}>PHANTOMAUDIT CERTIFICATE</div>)}

          {field('status', <div className="animate-stamp" style={{ textAlign: 'center', marginBottom: '28px', opacity: visibleFields.has('stamp') ? 1 : 0 }}>
            <span style={{ fontFamily: 'JetBrains Mono', fontSize: '36px', fontWeight: 800, color: '#00FF88', letterSpacing: '0.05em' }}>✓ PASSED</span>
          </div>)}

          <div style={{ height: '1px', background: '#1A2520', marginBottom: '24px' }}/>

          {field('contract', <div style={{ marginBottom: '16px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>CONTRACT ADDRESS</div>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: '#7FDBCA' }}>{shortAddr}</div>
          </div>)}

          {field('timestamp', <div style={{ marginBottom: '16px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>SCAN TIMESTAMP</div>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: '#7FDBCA' }}>{cert?.timestamp.toISOString().replace('T', ' ').substring(0, 19)} UTC</div>
          </div>)}

          {field('tools', <div style={{ marginBottom: '16px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '8px' }}>TOOLS USED</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {(cert?.tools ?? ['Slither', 'Mythril']).map(t => (
                <span key={t} style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', padding: '3px 10px', border: '1px solid #3B9EFF44', color: '#3B9EFF', borderRadius: '4px', background: 'rgba(59,158,255,0.06)' }}>{t}</span>
              ))}
            </div>
          </div>)}

          {field('findings', <div style={{ marginBottom: '20px' }}>
            <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '8px' }}>FINDINGS</div>
            <div style={{ display: 'flex', gap: '16px' }}>
              {[['0', 'CRITICAL', '#FF3B3B'], ['0', 'HIGH', '#FF6B35'], ['0', 'MEDIUM', '#FFAA00'], ['2', 'LOW', '#7FDBCA']].map(([n, label, color]) => (
                <div key={label} style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: '20px', fontWeight: 700, color }}>{n}</div>
                  <div style={{ fontFamily: 'JetBrains Mono', fontSize: '8px', color: '#445060', letterSpacing: '0.05em' }}>{label}</div>
                </div>
              ))}
            </div>
          </div>)}

          <div style={{ height: '1px', background: '#1A2520', marginBottom: '16px' }}/>

          {field('onchain', <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '14px' }}>⛓</span>
            <div>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#00FF88', letterSpacing: '0.08em' }}>RECORDED ON-CHAIN</div>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#445060', marginTop: '2px', cursor: 'pointer', textDecoration: 'underline' }}>
                {cert?.txHash?.substring(0, 20)}...
              </div>
            </div>
          </div>)}
        </div>

        {/* CTA */}
        <div style={{ marginTop: '32px', textAlign: 'center', opacity: visibleFields.has('onchain') ? 1 : 0, transition: 'opacity 0.5s ease' }}>
          <button
            onClick={() => navigate('/constitution')}
            style={{ padding: '14px 32px', background: '#00FF88', color: '#000', border: 'none', borderRadius: '4px', fontFamily: 'JetBrains Mono', fontSize: '12px', fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', transition: 'opacity 0.2s ease, transform 0.15s ease' }}
            onMouseEnter={e => { e.currentTarget.style.opacity = '0.9'; e.currentTarget.style.transform = 'scale(1.02)'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'scale(1)'; }}
          >
            CONTINUE TO CONSTITUTION SETUP →
          </button>
          <div style={{ marginTop: '12px', fontFamily: 'JetBrains Mono', fontSize: '10px', color: '#1A2520' }}>Certificate ID: {cert?.certificateId}</div>
        </div>

      </div>
    </PageTransition>
  );
};
