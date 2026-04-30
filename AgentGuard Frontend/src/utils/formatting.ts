// Utility functions for formatting and helpers

export const truncateAddress = (address: string, chars = 6): string => {
  if (!address) return '';
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
};

export const formatETH = (value: number, decimals = 4): string => {
  return `${value.toFixed(decimals)} ETH`;
};

export const formatTimestamp = (date: Date): string => {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
};

export const formatUptime = (seconds: number): string => {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

export const getRiskScoreColor = (score: number): string => {
  if (score < 20) return '#00FF88'; // Safe - green
  if (score < 50) return '#FFAA00'; // Warning - amber
  if (score < 80) return '#FF6B00'; // Danger - orange
  return '#FF3B3B'; // Critical - red
};

export const getSeverityBadgeColor = (severity: string): string => {
  switch (severity) {
    case 'critical':
    case 'high':
      return '#FF3B3B';
    case 'medium':
      return '#FFAA00';
    case 'low':
      return '#00FF88';
    default:
      return '#3B9EFF';
  }
};

export const copyToClipboard = async (text: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    console.error('Failed to copy to clipboard');
  }
};

export const formatElapsedTime = (date: Date): string => {
  const now = new Date();
  const elapsed = now.getTime() - date.getTime();
  const seconds = Math.floor(elapsed / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (seconds < 60) return `${seconds}s ago`;
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString();
};
