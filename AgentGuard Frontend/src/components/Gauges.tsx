import { memo, useRef, useEffect } from 'react';

interface RiskGaugeProps { score: number; }

export const RiskScoreGauge = memo(({ score }: RiskGaugeProps) => {
  const R = 80;
  const circ = Math.PI * R; // semicircle
  const clamp = Math.max(0, Math.min(100, score));
  const offset = circ * (1 - clamp / 100);
  const color = clamp < 40 ? '#00FF88' : clamp < 70 ? '#FFAA00' : '#FF3B3B';
  const cx = 100, cy = 100;

  return (
    <div style={{ textAlign: 'center', padding: '8px 0' }}>
      <svg width="200" height="120" viewBox="0 0 200 120">
        {/* Track */}
        <path d={`M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy}`}
          fill="none" stroke="rgba(255, 255, 255, 0.1)" strokeWidth="10" strokeLinecap="round"/>
        {/* Fill — stroke-dashoffset only */}
        <path d={`M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy}`}
          fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.6s ease, stroke 0.4s ease' }}/>
        {/* Score */}
        <text x={cx} y={cy - 10} textAnchor="middle" fill={color}
          fontFamily="JetBrains Mono" fontSize="52" fontWeight="700">{clamp}</text>
        {/* Labels */}
        <text x={cx - R - 6} y={cy + 18} textAnchor="middle" fill="#00FF88"
          fontFamily="JetBrains Mono" fontSize="10" fontWeight="600">SAFE</text>
        <text x={cx + R + 8} y={cy + 18} textAnchor="middle" fill="#FF3B3B"
          fontFamily="JetBrains Mono" fontSize="10" fontWeight="600">CRIT</text>
      </svg>
    </div>
  );
});

interface LayerStatusRowProps {
  layer: number; shortName: string; name: string;
  status: 'pass' | 'fail' | 'pending'; lastRunMs: number;
}

export const LayerStatusRow = memo(({ layer, shortName, status, lastRunMs }: LayerStatusRowProps) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const prevStatus = useRef(status);

  useEffect(() => {
    if (prevStatus.current !== status && rowRef.current) {
      const cls = status === 'pass' ? 'flash-green' : 'flash-red';
      rowRef.current.classList.remove('flash-green', 'flash-red');
      void rowRef.current.offsetWidth; // reflow
      rowRef.current.classList.add(cls);
      const t = setTimeout(() => rowRef.current?.classList.remove(cls), 400);
      prevStatus.current = status;
      return () => clearTimeout(t);
    }
    prevStatus.current = status;
  }, [status]);

  const color = status === 'pass' ? '#00FF88' : status === 'fail' ? '#FF3B3B' : '#FFAA00';

  return (
    <div ref={rowRef} className="layer-row">
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: '#D0D8E0', fontWeight: 600, width: '24px' }}>L{layer}</span>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '13px', color: '#FFFFFF', flex: 1 }}>{shortName}</span>
      <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, flexShrink: 0 }}/>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '12px', color, fontWeight: 700 }}>
        {status.toUpperCase()}
      </span>
      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '11px', color: '#556070' }}>{lastRunMs}ms</span>
    </div>
  );
});
