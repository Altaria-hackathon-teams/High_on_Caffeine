import React from 'react';

interface StatusPillProps {
  status: 'operating' | 'flagged' | 'pending';
  text?: string;
  animate?: boolean;
}

export const StatusPill: React.FC<StatusPillProps> = ({ status, text, animate = true }) => {
  const statusClasses = {
    operating: 'status-operating',
    flagged: 'status-flagged',
    pending: 'status-pending',
  };

  const labelMap = {
    operating: 'OPERATING',
    flagged: 'FLAGGED',
    pending: 'PENDING',
  };

  return (
    <div className={`${statusClasses[status]} ${animate ? 'animate-pulse' : ''}`}>
      <div
        className={`w-2 h-2 rounded-full ${
          status === 'operating'
            ? 'bg-accent-safe'
            : status === 'flagged'
              ? 'bg-accent-fail'
              : 'bg-accent-warning'
        }`}
      />
      <span>{text || labelMap[status]}</span>
    </div>
  );
};

interface SeverityBadgeProps {
  severity: 'critical' | 'high' | 'medium' | 'low';
}

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity }) => {
  const bgColors = {
    critical: 'bg-accent-fail/10 text-accent-fail border-accent-fail/30',
    high: 'bg-accent-fail/10 text-accent-fail border-accent-fail/30',
    medium: 'bg-accent-warning/10 text-accent-warning border-accent-warning/30',
    low: 'bg-accent-safe/10 text-accent-safe border-accent-safe/30',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-1 text-xs font-mono rounded border ${bgColors[severity]} uppercase`}
    >
      {severity}
    </span>
  );
};

interface DataRowProps {
  label: string;
  value: string | React.ReactNode;
  mono?: boolean;
  highlighted?: boolean;
}

export const DataRow: React.FC<DataRowProps> = ({ label, value, mono = false, highlighted = false }) => {
  return (
    <div className={`py-2 border-b border-border-default last:border-0 ${highlighted ? 'bg-bg-primary/50' : ''}`}>
      <div className="data-label">{label}</div>
      <div className={`mt-1 ${mono ? 'data-value' : 'text-text-primary'}`}>
        {value}
      </div>
    </div>
  );
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  children,
  className = '',
  ...props
}) => {
  const baseClasses = {
    sm: 'px-3 py-1 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  const variantClasses = {
    primary: 'btn-primary',
    secondary: 'btn-secondary',
    danger: 'btn-danger',
  };

  return (
    <button
      className={`${variantClasses[variant]} ${baseClasses[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

interface CardProps {
  children: React.ReactNode;
  hover?: boolean;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, hover = false, className = '' }) => {
  return (
    <div className={`${hover ? 'card-hover' : 'card'} ${className}`}>
      {children}
    </div>
  );
};
