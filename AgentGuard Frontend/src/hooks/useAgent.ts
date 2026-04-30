import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { Transaction } from '../types';

export const useAgentStatus = () => {
  const { currentAgent, updateRiskScore } = useApp();
  const [localRiskScore, setLocalRiskScore] = useState(currentAgent?.riskScore || 0);

  useEffect(() => {
    if (currentAgent) {
      setLocalRiskScore(currentAgent.riskScore);
    }
  }, [currentAgent?.riskScore]);

  const updateScore = (newScore: number) => {
    setLocalRiskScore(newScore);
    updateRiskScore(newScore);
  };

  return {
    riskScore: localRiskScore,
    updateScore,
    agent: currentAgent,
  };
};

// Simulate transaction feed with WebSocket-like updates
export const useTransactionFeed = () => {
  const { addTransaction, transactions } = useApp();
  const [isLive, setIsLive] = useState(false);

  const simulateNewTransaction = (transaction: Transaction) => {
    addTransaction(transaction);
  };

  return {
    transactions,
    addTransaction: simulateNewTransaction,
    isLive,
    setIsLive,
  };
};

export const useAlertQueue = () => {
  const { alerts, addAlert, updateAlertStatus } = useApp();

  return {
    alerts,
    addAlert,
    updateAlertStatus,
    pendingAlerts: alerts.filter((a) => a.status === 'pending'),
  };
};
