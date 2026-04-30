import React, { createContext, useContext, useState, useCallback } from 'react';
import type { Agent, Alert, Transaction, SecurityLayer, Constitution, AuditReport } from '../types';

interface AppContextType {
  agentData: Agent | null;
  auditReport: AuditReport | null;
  transactions: Transaction[];
  alerts: Alert[];
  securityLayers: SecurityLayer[];
  constitution: Constitution | null;
  isConnected: boolean;
  // Integration state
  solFileContent: string | null;
  rawScanResult: Record<string, unknown> | null;
  certResult: Record<string, unknown> | null;
  targetAmountETH: number | null;
  setAgentData: (agent: Agent | null) => void;
  setAuditReport: (report: AuditReport | null) => void;
  addTransaction: (transaction: Transaction) => void;
  addAlert: (alert: Alert) => void;
  updateAlertStatus: (alertId: string, status: 'approved' | 'rejected') => void;
  setSecurityLayers: (layers: SecurityLayer[]) => void;
  setConstitution: (constitution: Constitution) => void;
  updateRiskScore: (score: number) => void;
  setIsConnected: (connected: boolean) => void;
  clearTransactions: () => void;
  setSolFileContent: (content: string | null) => void;
  setRawScanResult: (result: Record<string, unknown> | null) => void;
  setCertResult: (result: Record<string, unknown> | null) => void;
  setTargetAmountETH: (amount: number | null) => void;
  // legacy compat
  currentAgent: Agent | null;
  setCurrentAgent: (agent: Agent | null) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [agentData, setAgentData] = useState<Agent | null>(null);
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [securityLayers, setSecurityLayers] = useState<SecurityLayer[]>([]);
  const [constitution, setConstitution] = useState<Constitution | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [solFileContent, setSolFileContent] = useState<string | null>(null);
  const [rawScanResult, setRawScanResult] = useState<Record<string, unknown> | null>(null);
  const [certResult, setCertResult] = useState<Record<string, unknown> | null>(null);
  const [targetAmountETH, setTargetAmountETH] = useState<number | null>(null);

  const addTransaction = useCallback((transaction: Transaction) => {
    setTransactions((prev) => [transaction, ...prev].slice(0, 200));
  }, []);

  const addAlert = useCallback((alert: Alert) => {
    setAlerts((prev) => [alert, ...prev]);
  }, []);

  const updateAlertStatus = useCallback((alertId: string, status: 'approved' | 'rejected') => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, status } : a))
    );
  }, []);

  const updateRiskScore = useCallback((score: number) => {
    setAgentData((prev) => (prev ? { ...prev, riskScore: score } : null));
  }, []);

  const clearTransactions = useCallback(() => { setTransactions([]); }, []);

  const value: AppContextType = {
    agentData,
    auditReport,
    transactions,
    alerts,
    securityLayers,
    constitution,
    isConnected,
    solFileContent,
    rawScanResult,
    certResult,
    targetAmountETH,
    setAgentData,
    setAuditReport,
    addTransaction,
    addAlert,
    updateAlertStatus,
    setSecurityLayers,
    setConstitution,
    updateRiskScore,
    setIsConnected,
    clearTransactions,
    setSolFileContent,
    setRawScanResult,
    setCertResult,
    setTargetAmountETH,
    // legacy compat aliases
    currentAgent: agentData,
    setCurrentAgent: setAgentData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};
