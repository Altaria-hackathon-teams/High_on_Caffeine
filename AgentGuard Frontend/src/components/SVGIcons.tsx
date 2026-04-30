import React from 'react';

// Shield icon with hexagonal design
export const ShieldIcon: React.FC<{ className?: string }> = ({ className = "w-6 h-6" }) => {
  return (
    <svg
      className={className}
      viewBox="0 0 32 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Hexagonal shield outline */}
      <path
        d="M16 2 L26 7 L26 18 C26 27 16 34 16 34 C16 34 6 27 6 18 L6 7 Z"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          strokeDasharray: '60',
          strokeDashoffset: '60',
          animation: 'draw-shield 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      />
      {/* Center circle accent */}
      <circle
        cx="16"
        cy="16"
        r="6"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
        style={{
          opacity: 0,
          animation: 'fade-in 0.3s ease-out 0.4s forwards',
        }}
      />
    </svg>
  );
};

// Hexagonal grid pattern
export const HexGridBackground: React.FC = () => {
  return (
    <svg
      className="fixed inset-0 w-full h-full pointer-events-none opacity-[3%]"
      style={{ filter: 'url(#hexgrid-filter)' }}
    >
      <defs>
        <pattern id="hexgrid" x="0" y="0" width="60" height="60" patternUnits="userSpaceOnUse">
          {/* Hexagon outlines */}
          <path
            d="M30 0 L52 15 L52 45 L30 60 L8 45 L8 15 Z"
            stroke="#00FF88"
            strokeWidth="0.5"
            fill="none"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hexgrid)" />
    </svg>
  );
};

// Agent brain node graph icon
export const AgentBrainIcon: React.FC<{ className?: string }> = ({ className = "w-8 h-8" }) => {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Three nodes */}
      <circle cx="16" cy="8" r="3" fill="currentColor" />
      <circle cx="8" cy="20" r="3" fill="currentColor" />
      <circle cx="24" cy="20" r="3" fill="currentColor" />
      
      {/* Connecting lines */}
      <line x1="16" y1="11" x2="8" y2="17" stroke="currentColor" strokeWidth="1.5" />
      <line x1="16" y1="11" x2="24" y2="17" stroke="currentColor" strokeWidth="1.5" />
      <line x1="8" y1="23" x2="24" y2="23" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
};

// Contract diamond icon
export const ContractDiamondIcon: React.FC<{ className?: string }> = ({ className = "w-8 h-8" }) => {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Diamond shape */}
      <path
        d="M16 2 L28 10 L28 16 L16 26 L4 16 L4 10 Z"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
      />
      {/* Center accent */}
      <path
        d="M16 10 L22 14 L16 18 L10 14 Z"
        stroke="currentColor"
        strokeWidth="1"
        fill="none"
      />
    </svg>
  );
};

// Checkmark icon with animation
export const AnimatedCheckmark: React.FC<{ className?: string }> = ({ className = "w-8 h-8" }) => {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M6 16 L12 24 L26 8"
        stroke="#00FF88"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        style={{
          strokeDasharray: '32',
          strokeDashoffset: '32',
          animation: 'draw-checkmark 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      />
    </svg>
  );
};
