# middleware/anomaly_detector.py

from config.config_loader import load_config, get_anomaly_settings
from middleware.transaction_history import (
    get_history,
    get_recent,
    get_average_value,
    get_known_contracts
)

# load config once at startup
config = load_config()
anomaly_settings = get_anomaly_settings(config)


def check_anomaly(action: dict) -> tuple:
    """
    Main function called by middleware.
    Calculates a risk score for the incoming action
    based on four behavioral checks.

    Returns a tuple:
        ("PASS", risk_score)
        or
        ("FLAGGED", risk_score)
    """

    history = get_history()
    risk_score = 0
    reasons = []

    # ── Check 1: Value Spike ───────────────────────────
    # is this transaction value much higher than average?
    avg_value = get_average_value()
    current_value = action.get("value_eth", 0)
    spike_multiplier = anomaly_settings["value_spike_multiplier"]

    if avg_value > 0 and current_value > avg_value * spike_multiplier:
        risk_score += 40
        reasons.append(
            f"Value spike detected — {current_value} ETH is "
            f"{round(current_value/avg_value, 1)}x the average {round(avg_value, 3)} ETH"
        )

    # ── Check 2: Unknown Contract ──────────────────────
    # is the agent interacting with a contract it has never used?
    known_contracts = get_known_contracts()
    target_contract = action.get("contract", "").lower()

    if history and target_contract and target_contract not in [
        c.lower() for c in known_contracts
    ]:
        risk_score += 30
        reasons.append(
            f"Unknown contract interaction — "
            f"{target_contract} has never been used by this agent before"
        )

    # ── Check 3: Looping Behavior ──────────────────────
    # is the agent calling the same function repeatedly in a tight loop?
    recent = get_recent(5)
    current_function = action.get("function", "")

    if len(recent) >= 5:
        all_same = all(
            t["function"] == current_function for t in recent
        )
        if all_same:
            risk_score += 20
            reasons.append(
                f"Looping behavior detected — "
                f"agent called {current_function} 5 times in a row"
            )

    # ── Check 4: Abnormal Gas ──────────────────────────
    # is the gas limit unusually high compared to history?
    current_gas = action.get("gas_limit", 0)

    if history and current_gas > 0:
        avg_gas = sum(
            t.get("gas_limit", 0) for t in history
        ) / len(history)

        if avg_gas > 0 and current_gas > avg_gas * 2:
            risk_score += 10
            reasons.append(
                f"Abnormal gas limit — "
                f"{current_gas} is more than 2x the average {round(avg_gas)}"
            )

    # ── Final Verdict ──────────────────────────────────
    threshold = anomaly_settings["risk_score_threshold"]

    if risk_score >= threshold:
        reason_text = " | ".join(reasons) if reasons else "Anomaly threshold exceeded"
        return ("FLAGGED", risk_score, reason_text)

    return ("PASS", risk_score, "Behavioral patterns normal")