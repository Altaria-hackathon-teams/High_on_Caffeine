<div align="center">
  <img src="https://img.shields.io/badge/AGENTGUARD-SECURITY_SUITE-00FF88?style=for-the-badge&logoColor=black" alt="AgentGuard" />
  <h1>🛡️ AgentGuard & PhantomAudit</h1>
  <p><b>The First End-to-End Security Operations Center (SOC) for Web3 AI Agents</b></p>
</div>

<br/>

AI Agents are gaining autonomy. They hold private keys, execute trades, and interact with smart contracts. But AI models hallucinate, fall victim to prompt injection, and blindly interact with vulnerable smart contracts. 

**AgentGuard** is an intelligent security middleware that acts as a firewall between your AI Agent and the blockchain. Paired with **PhantomAudit**, our static-analysis engine, the suite automatically discovers smart contract vulnerabilities and translates them into strict, enforceable rules that prevent your AI from making catastrophic mistakes.

---

## 🌟 The Core Innovation: "Audit-to-Constitution" Bridge

Currently, smart contract audits and AI guardrails are disconnected. 

**AgentGuard** bridges this gap:
1. **PhantomAudit** scans a target smart contract (using Slither) and identifies vulnerabilities (e.g., *Reentrancy in `withdraw()`, Missing Access Control in `setOwner()`*).
2. These findings are passed to the **AgentGuard Bridge**.
3. **AgentGuard** automatically generates a rigid **Constitution** for the AI Agent:
   - *"Agent may NEVER call `withdraw()` on this contract."*
   - *"Agent may NEVER call `setOwner()`."*
   - *"If attempted → Risk Score spikes to 100 instantly, and the transaction is jailed."*

Your AI is automatically prevented from interacting with vulnerable attack vectors *before* it even makes the transaction.

---

## 🏗️ Architecture & Features

The repository consists of three interconnected systems:

### 1. AgentGuard Middleware (`/agentguard`)
The core interception layer. Every LangChain tool call or Web3 transaction attempt is routed through a 3-layer security gauntlet.
* **Layer 1: Hard Rules (The Constitution)** 📜
  Enforces deterministic rules (e.g., *Max 0.0249 ETH per transaction*, *Only interact with whitelisted protocols*, *No calling vulnerable functions discovered by PhantomAudit*).
* **Layer 2: Anomaly Detection** 🔍
  Heuristics engine monitoring for unverified contracts, extreme volume spikes, and unusual behavioral patterns.
* **Layer 3: LLM Intent Classification** 🧠
  Powered by `Llama 3.3` (via Groq), this layer cross-references the AI's internal "thought process" with the actual transaction parameters. It detects social engineering, prompt injections, and logical mismatches.
* **Universal HITL (Human-in-the-Loop):** Safe transactions are auto-approved and sent on-chain. Flagged transactions are thrown into the "Alert Jail" pending human review.

### 2. PhantomAudit Backend (`/phantom_audit`)
The smart contract auditing engine.
* **Static Analysis:** Uses Slither to find Reentrancy, Overflow, Access Control, and other vulnerabilities in Solidity code.
* **AI Exploit Narratives:** Uses Groq to translate raw vulnerability data into human-readable, step-by-step "Exploit Stories".
* **Blockchain Certification:** Safe contracts are issued an on-chain "Audit Certificate" on the Sepolia Testnet.
* **PDF Reports:** Generates professional PDF security audit reports.

### 3. AgentGuard SOC Dashboard (`/AgentGuard Frontend`)
A high-fidelity, dramatic frontend built with React, Vite, and Tailwind CSS.
* **Security Operations Center:** Monitor your AI agent in real-time.
* **Transaction Feed:** Watch auto-approved safe transactions execute seamlessly.
* **Alert Jail:** Review, approve, or reject flagged attacks.
* **Loss Metrics:** Track "ETH Secured" (capital saved by rejecting malicious transactions) in real-time.

---

## 🚀 Getting Started

### Prerequisites
* Python 3.10+
* Node.js 18+
* A Groq API Key (`GROQ_API_KEY`)
* (Optional) An Alchemy Sepolia RPC URL and Private Key for on-chain certification.

### 1. Start PhantomAudit Backend
```bash
cd phantom_audit/backend
python -m venv venv
source venv/Scripts/activate  # Or venv\Scripts\activate on Windows
pip install -r requirements.txt
uvicorn main:app --port 8002
```

### 2. Start AgentGuard Middleware
```bash
cd agentguard
python -m venv venv
source venv/Scripts/activate
pip install -r requirements.txt
# Copy .env.example to .env and add your keys
uvicorn api.api:app --port 8001
```

### 3. Start the Frontend Dashboard
```bash
cd "AgentGuard Frontend"
npm install
npm run dev
```
Navigate to `http://localhost:5173` in your browser.

---

## 💡 How to Test the System

1. **The Audit Flow:** 
   Open the Frontend, go to the Upload page, and submit a vulnerable smart contract (e.g., `ExploitTest.sol`). Watch PhantomAudit generate the vulnerability report and exploit stories.
2. **The Constitution Review:** 
   View the auto-generated AgentGuard Constitution derived from the vulnerabilities.
3. **The SOC Dashboard:**
   Click **Safe Demo** — Watch the agent execute a safe swap that auto-approves and flows into the Transaction Feed.
   Click **Attack Demo** — Watch the agent attempt to drain funds or interact with a vulnerable function. The middleware will intercept it, flag it in Red, and throw it into the Alert Jail for your manual rejection.

---

## 🛠️ Built With

* **Frontend:** React, Vite, TypeScript, Framer Motion
* **Backend:** FastAPI, Python, Web3.py
* **AI Models:** Llama 3.3 70B (via Groq API)
* **Security Tooling:** Slither

<br/>
<div align="center">
  <i>"Shield Your Agent. Secure Your Assets."</i>
</div>
