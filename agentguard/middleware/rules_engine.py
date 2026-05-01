# middleware/rules_engine.py

from config.config_loader import load_config, get_hard_rules
from datetime import datetime, timedelta

# load config once at startup
config = load_config()
rules = get_hard_rules(config)

# tracks transaction timestamps for rate limiting
_transaction_timestamps = []


def check_hard_rules(action: dict) -> tuple:
    """
    Main function called by middleware.
    Receives an action dictionary and checks it against
    all hard rules from config.

    Returns a tuple:
        ("PASS", "All hard rules cleared")
        or
        ("BLOCKED", "reason why it was blocked")
    """

    # AUTO-GENERATED RULE — PhantomAudit blocked functions
    # This check runs before all other rules
    try:
        blocked = (
            config.get("blocked_functions", []) or
            config.get("hard_rules", {}).get(
                "blocked_functions", []
            ) or
            config.get("rules", {}).get(
                "blocked_functions", []
            )
        )
        
        action_function = action.get("function", "")
        
        if blocked and action_function in blocked:
            return (
                "BLOCKED",
                f"{action_function}() is permanently blocked. "
                f"PhantomAudit detected a critical vulnerability "
                f"in this function. Auto-generated rule from "
                f"security scan."
            )
    except Exception:
        pass
    # END AUTO-GENERATED RULE

    # ── Rule 1: Value Cap ──────────────────────────────
    # check if transaction value exceeds the maximum allowed
    value = action.get("value_eth", 0)
    max_value = rules["max_transaction_value_eth"]

    if value > max_value:
        return (
            "BLOCKED",
            f"Transaction value {value} ETH exceeds hard limit of {max_value} ETH — requires human approval"
        )

    # ── Rule 2: Contract Allowlist (case-insensitive) ─────────────────────
    target_contract = action.get("contract", "").lower().strip()
    allowed_contracts = [c.lower().strip() for c in rules["allowed_contracts"]]

    if target_contract and target_contract not in allowed_contracts:
        return (
            "BLOCKED",
            f"Contract {action.get('contract')} is not in the approved contract allowlist"
        )

    # ── Rule 3: Recipient Wallet Allowlist (case-insensitive) ──────────────────
    recipient = action.get("recipient", "").lower().strip()
    allowed_wallets = [w.lower().strip() for w in rules["allowed_recipient_wallets"]]

    if recipient and recipient not in allowed_wallets:
        return (
            "BLOCKED",
            f"Recipient wallet {action.get('recipient')} is not in the approved wallet allowlist"
        )

    # ── Rule 4: Contract Deployment Block ──────────────
    # block any attempt to deploy a new contract
    if action.get("type") == "deploy_contract":
        if not rules["allow_contract_deployment"]:
            return (
                "BLOCKED",
                "Contract deployment is not permitted for this agent"
            )

    # ── Rule 5: Rate Limiter ───────────────────────────
    # check how many transactions happened in the last minute
    now = datetime.now()
    one_minute_ago = now - timedelta(minutes=1)

    # remove timestamps older than 1 minute
    global _transaction_timestamps
    _transaction_timestamps = [
        t for t in _transaction_timestamps if t > one_minute_ago
    ]

    max_per_minute = rules["max_transactions_per_minute"]

    if len(_transaction_timestamps) >= max_per_minute:
        return (
            "BLOCKED",
            f"Rate limit exceeded — more than {max_per_minute} transactions per minute"
        )

    # all rules passed — record this timestamp
    _transaction_timestamps.append(now)

    # ── All Rules Passed ───────────────────────────────
    return ("PASS", "All hard rules cleared")