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
