export interface Agent {
  id: string;
  name: string;
  pythonFile: string;
  solFile: string;
  goal: string;
  status: 'operating' | 'flagged' | 'pending';
  riskScore: number;
  uptime: number;
  transactionsProcessed: number;
  contractAddress: string;
  deployed: boolean;
}

export interface Transaction {
  id: string;
  timestamp: Date;
  actionType: string;
  targetContract: string;
  value: number;
  status: 'pass' | 'flagged' | 'blocked';
  riskScore: number;
  protocol: string;
}

export interface SecurityLayer {
  layer: 1 | 2 | 3;
  name: string;
  shortName: string;
  lastCheck: Date;
  status: 'pass' | 'fail' | 'pending';
  description: string;
  lastRunMs: number;
}

export interface Vulnerability {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  name: string;
  description: string;
  exploitStory: string;
  attackSteps: string[];
  estimatedLossETH: number;
  estimatedLossUSD: number;
  affectedFunction: string;
  location?: string;
}

export interface Alert {
  id: string;
  transactionId: string;
  layer: 1 | 2 | 3;
  riskScore: number;
  reasoning: string;
  llmReasoning?: string;
  action: string;
  valueETH: number;
  targetContract: string;
  timestamp: Date;
  expiresAt: Date;
  status: 'pending' | 'approved' | 'rejected';
  alertType: 'safe' | 'flagged';
  recipient?: string;
}

export interface Constitution {
  agentId: string;
  rules: ConstitutionRule[];
  narrative: string;
}

export interface ConstitutionRule {
  id: string;
  type: 'value-cap' | 'allowlist' | 'rate-limit' | 'anomaly' | 'custom';
  name: string;
  value: string;
  description: string;
  enabled: boolean;
}

export interface AuditReport {
  agentId: string;
  timestamp: Date;
  passed: boolean;
  vulnerabilities: Vulnerability[];
  certificateId?: string;
  txHash?: string;
  tools: string[];
}

export interface ScanProgress {
  slither: number;
  agentParsing: number;
  logs: string[];
  complete: boolean;
  passed: boolean;
}
