# middleware/transaction_history.py

from datetime import datetime

# in-memory list — stores all past transactions this session
_history = []


def add_transaction(action: dict):
    """
    Called after a transaction successfully passes all layers
    and gets executed on blockchain.
    Stores it in history for future anomaly comparison.
    """
    record = {
        "timestamp": datetime.now().isoformat(),
        "contract": action.get("contract"),
        "function": action.get("function"),
        "value_eth": action.get("value_eth", 0),
        "params": action.get("params", {}),
        "status": "executed"
    }
    _history.append(record)


def get_history():
    """
    Returns the full transaction history list.
    Called by Layer 2 anomaly detector.
    """
    return _history


def get_recent(n: int = 5):
    """
    Returns last N transactions.
    Used to detect looping behavior.
    """
    return _history[-n:] if len(_history) >= n else _history


def get_average_value():
    """
    Returns average ETH value across all past transactions.
    Used by Layer 2 to detect value spikes.
    """
    if not _history:
        return 0
    total = sum(t["value_eth"] for t in _history)
    return total / len(_history)


def get_known_contracts():
    """
    Returns list of all contract addresses agent has
    previously interacted with.
    Used by Layer 2 to detect unknown contract interactions.
    """
    return list(set(t["contract"] for t in _history))


def clear_history():
    """
    Resets history. Useful for testing and demo resets.
    """
    global _history
    _history = []