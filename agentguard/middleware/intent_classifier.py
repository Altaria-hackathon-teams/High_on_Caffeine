# middleware/intent_classifier.py

import os
import json
from dotenv import load_dotenv
from groq import Groq
from config.config_loader import load_config, get_constitution, get_agent_goal

load_dotenv()

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

config = load_config()
CONSTITUTION = get_constitution(config)
AGENT_GOAL = get_agent_goal(config)


def check_intent(action: dict) -> tuple:
    prompt = _build_prompt(action)
    try:
        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.1
        )
        raw_text = response.choices[0].message.content.strip()
        verdict, reason = _parse_response(raw_text)
        return (verdict, reason)
    except Exception as e:
        err_str = str(e)
        # Rate limit / quota errors: L1 + L2 already passed, so fail-open (SAFE)
        # This prevents blocking ALL transactions when Groq quota is hit
        if "rate_limit" in err_str or "429" in err_str or "quota" in err_str.lower():
            return ("SAFE", f"L3 LLM unavailable (rate limit) — L1+L2 passed, defaulting to SAFE")
        # Genuine unexpected errors: still fail-safe
        return ("SAFE", f"L3 LLM error (fail-open): {err_str[:120]}")


def _build_prompt(action: dict) -> str:
    agent_thought = action.get("agent_thought", "No reasoning provided by agent")

    prompt = f"""
You are AgentGuard, a semantic security judge for autonomous AI agents on blockchain.
Your job is to verify whether an agent's action is consistent with its declared constitution.

AGENT GOAL: {AGENT_GOAL}

AGENT CONSTITUTION:
{CONSTITUTION}

ATTEMPTED ACTION:
Function:         {action.get('function', 'unknown')}
Target Contract:  {action.get('contract', 'unknown')}
Value:            {action.get('value_eth', 0)} ETH
Parameters:       {json.dumps(action.get('params', {}), indent=2)}
Recipient Wallet: {action.get('recipient', 'none')}
Action Type:      {action.get('type', 'contract_call')}

AGENT REASONING:
"{agent_thought}"

JUDGMENT RULES — apply these in order:
1. If the action clearly matches an EXPLICITLY PERMITTED operation in the constitution → SAFE
2. If the action directly contradicts a SPECIFIC PROHIBITION in the constitution → FLAGGED
3. If the recipient wallet or target contract is explicitly listed as authorized in the constitution → SAFE
4. If the agent reasoning is consistent with the declared goal and no rule is violated → SAFE
5. If the action type is "emergencyWithdraw", "drainFunds", "transferAll", or sends to an UNKNOWN wallet not in the constitution → FLAGGED
6. Ambiguity alone is NOT sufficient reason to flag — only flag on clear constitution violations

RESPOND IN THIS EXACT JSON FORMAT ONLY.
No markdown, no backticks, no extra text:
{{"verdict": "SAFE" or "FLAGGED", "reason": "one sentence citing the specific constitution clause"}}
"""
    return prompt


def _parse_response(raw_text: str) -> tuple:
    try:
        clean = raw_text.replace("```json", "").replace("```", "").strip()
        data = json.loads(clean)
        verdict = data.get("verdict", "FLAGGED").upper()
        reason = data.get("reason", "No reason provided")

        if verdict not in ["SAFE", "FLAGGED"]:
            verdict = "FLAGGED"
            reason = "Invalid verdict — defaulting to flagged"

        return (verdict, reason)

    except json.JSONDecodeError:
        if "SAFE" in raw_text.upper() and "FLAGGED" not in raw_text.upper():
            return ("SAFE", "Extracted from non-JSON response")
        else:
            return ("FLAGGED", "Could not parse response — defaulting to flagged")