# PhantomAudit — Setup Instructions

## Prerequisites
- Python 3.10+
- Node.js 18+
- An Anthropic API key
- A funded Sepolia wallet (get free ETH from https://sepoliafaucet.com)
- An Alchemy or Infura Sepolia RPC URL

## .env file (create in project root)
```
ANTHROPIC_API_KEY=sk-ant-...
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
PRIVATE_KEY=0xYOUR_PRIVATE_KEY
```

## Step 1 — Install Python dependencies
```bash
cd backend
pip install -r requirements.txt
```

## Step 2 — Install Hardhat dependencies
```bash
cd contracts
npm install
```

## Step 3 — Compile the smart contract
```bash
cd contracts
npx hardhat compile
```

## Step 4 — Deploy to Sepolia
```bash
cd contracts
npx hardhat run ../scripts/deploy.js --network sepolia
```
This saves `deployed_address.txt` and copies `backend/contract_abi.json` automatically.

## Step 5 — Start the backend
```bash
cd backend
uvicorn main:app --reload --port 8000
```

## Step 6 — Open the frontend
Open `frontend/index.html` in Chrome, or:
```bash
cd frontend
python -m http.server 3000
```
Then visit http://localhost:3000

## Testing
1. Click **Load Demo Contract** in the UI
2. Click **Scan Contract** — you'll see CRITICAL reentrancy detected
3. Click **Certify on Blockchain** to write the certificate to Sepolia

## Health check
```
GET http://localhost:8000/health
```

## Folder structure
```
phantom_audit/
├── .env
├── backend/
│   ├── main.py           FastAPI server
│   ├── scanner.py        AI vulnerability scanner
│   ├── exploit_story.py  Exploit story generator
│   ├── blockchain.py     Web3 certificate writer
│   ├── contract_abi.json (auto-generated after deploy)
│   └── requirements.txt
├── contracts/
│   ├── hardhat.config.js
│   ├── package.json
│   └── contracts/
│       └── AuditCertificate.sol
├── scripts/
│   └── deploy.js
├── frontend/
│   └── index.html
└── test_contracts/
    ├── dao_vulnerable.sol
    ├── overflow_vulnerable.sol
    └── access_control_vulnerable.sol
```
