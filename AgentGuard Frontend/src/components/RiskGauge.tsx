import React, { useState, useEffect } from 'react';

interface RiskGaugeProps {
  score: number; // 0-100
  animated?: boolean;
}

/**
 * High-performance SVG risk gauge using stroke-dashoffset.
 * Never animates width/height/top/left. Uses transform + opacity only.
 */
export const RiskGauge: React.FC<RiskGaugeProps> = ({ score, animated = true }) => {
  const [displayScore, setDisplayScore] = useState(score);

  useEffect(() => {
    if (!animated) {
      setDisplayScore(score);
      return;
    }

    // Animate number update
    const duration = 600;
    const startTime = Date.now();
    const startScore = displayScore;

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const newScore = Math.round(startScore + (score - startScore) * progress);
      setDisplayScore(newScore);

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }, [score, displayScore, animated]);

  // Determine color zone
  let zoneColor = '#7FDB7F'; // green
  if (displayScore >= 70) {
    zoneColor = '#FF3B3B'; // red
  } else if (displayScore >= 40) {
    zoneColor = '#FFAA00'; // amber
  }

  // SVG dimensions
  const radius = 90;
  const strokeWidth = 8;
  const circumference = Math.PI * radius * 2; // semi-circle
  const strokeDashoffset = circumference - (displayScore / 100) * circumference;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '12px',
      }}
    >
      {/* SVG Gauge */}
      <svg width="200" height="120" viewBox="0 0 200 120" style={{ overflow: 'visible' }}>
        {/* Background arc (gray) */}
        <path
          d="M 20 100 A 90 90 0 0 1 180 100"
          fill="none"
          stroke="#1A2520"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />

        {/* Animated arc */}
        <path
          d="M 20 100 A 90 90 0 0 1 180 100"
          fill="none"
          stroke={zoneColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{
            transition: animated ? 'stroke-dashoffset 0.6s ease-out, stroke 0.3s ease-out' : 'none',
            willChange: 'stroke-dashoffset',
          }}
        />
      </svg>

      {/* Score number */}
      <div
        style={{
          fontFamily: 'JetBrains Mono',
          fontSize: '36px',
          fontWeight: 700,
          color: zoneColor,
          transition: 'color 0.3s ease-out',
        }}
      >
        {displayScore}
      </div>

      {/* Label */}
      <div
        style={{
          fontFamily: 'JetBrains Mono',
          fontSize: '10px',
          color: '#445060',
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
        }}
      >
        RISK SCORE
      </div>
    </div>
  );
};
