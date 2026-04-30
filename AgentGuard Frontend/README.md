# AgentGuard v2 — Blockchain AI Agent Safety Middleware

**Pre-deployment and runtime safety middleware for blockchain-connected AI agents.**

A cybersecurity command center UI for auditing, constitutionalizing, and real-time monitoring of autonomous agents interacting with blockchain infrastructure.

## 🎯 Overview

AgentGuard v2 provides a comprehensive safety layer for AI agents operating on blockchain networks. The platform combines security audits, constitutional rule enforcement, and real-time anomaly detection through an industrial command-center interface.

### Key Features

- **Audit Report Screen** — Vulnerability detection with LLM-generated exploit narratives and on-chain certificate issuance
- **Constitution Review** — Editable safety rules engine with dramatic activation sequences
- **Runtime Dashboard** — Real-time transaction feed, risk assessment gauge, security layer status, and alert jail
- **Zero-Ambiguity Status** — Every pixel communicates operational state through color, severity badges, and real-time animations

## 🎨 Design Language

**Aesthetic:** Cybersecurity command center meets blockchain terminal  
**Visual Reference:** Nuclear power plant control room crossed with financial trading floor

### Color Palette

| Color | Value | Purpose |
|-------|-------|---------|
| Background Primary | `#0A0C0F` | Main surface |
| Background Secondary | `#111418` | Card backgrounds |
| Safe/Pass | `#00FF88` | Neon green accents |
| Fail/Alert | `#FF3B3B` | Critical alerts |
| Warning | `#FFAA00` | Pending states |
| Neutral Data | `#3B9EFF` | Information display |
| Text Primary | `#E8EDF2` | Body text |
| Text Muted | `#556070` | Secondary text |
| Monospace Text | `#7FDBCA` | Addresses, hashes, codes |

### Typography

- **Headings:** Syne or Space Mono (sharp, geometric, aggressive)
- **Body:** DM Sans or Neue Haas Grotesk (clean, functional)
- **Data/Code:** JetBrains Mono (wallet addresses, contract addresses, transaction hashes, risk scores)

## 📱 Screens

### 1. Landing / Onboarding
Three-input upload form with file drop zones for Agent .py file, Smart contract .sol file, and plain text input for agent goal. Single "Deploy Shield" CTA with animated hexagonal grid background.

### 2. PhantomAudit Report
**FAIL state:** Red alert banner, vulnerability cards with severity badges (CRITICAL/HIGH in red, MEDIUM in amber), expandable "Exploit Story" panels.  
**PASS state:** Green "AUDIT PASSED" banner, certificate card with glow effect, tools used as badges, on-chain status, "Proceed" CTA.

### 3. Constitution Review
Split layout with:
- **Left panel:** Editable rule cards (value cap, allowlist, rate limits)
- **Right panel:** Agent Constitution as styled legal document
- **Bottom:** "Approve & Activate Middleware" button with 3-second activation animation

### 4. Runtime Dashboard (Main Screen)
Command center with:
- **Top bar:** Agent name, status pill, uptime, transactions processed
- **Left column:** Risk score radial gauge (0–100, color-transitioning), Layer 1/2/3 status
- **Center column:** Live transaction feed with auto-scroll, each line showing timestamp, action type, target contract, value, status dot
- **Right column:** Alert Jail with flagged transactions, APPROVE/REJECT buttons, countdown timers
- **Bottom:** Deployment info card

### 5. Alert Detail Modal
Full-detail modal showing transaction payload, layer-by-layer verdict trail, constitution excerpt violated (highlighted), APPROVE/REJECT buttons with confirmation step.

## 🚀 Tech Stack

- **React 18** + TypeScript
- **Vite** — Fast build tooling
- **Tailwind CSS** + CSS Variables — Utility-first styling with custom design system
- **Framer Motion** — Dramatic animations and transitions
- **Recharts** — Radial gauge for risk score visualization
- **Lucide React** — Icon library

## 🔧 Installation & Setup

### Prerequisites
- Node.js 18+ 
- npm or yarn

### Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

Dev server runs on `http://localhost:5173/`

## 📦 Project Structure

```
src/
├── components/          # Reusable UI components
│   ├── UI.tsx          # Primitives: Button, Card, StatusPill, etc.
│   ├── Gauges.tsx      # Risk gauge, layer indicators
│   └── Feeds.tsx       # Transaction feed, alert jail
├── pages/              # Screen components
│   ├── LandingPage.tsx
│   ├── AuditReportPage.tsx
│   ├── ConstitutionReviewPage.tsx
│   └── DashboardPage.tsx
├── context/            # State management
│   └── AppContext.tsx  # Global app state
├── hooks/              # Custom React hooks
│   └── useAgent.ts     # Agent status, transaction feeds, alerts
├── types/              # TypeScript interfaces
│   └── index.ts        # Agent, Transaction, Alert, etc.
├── utils/              # Helper functions
│   └── formatting.ts   # truncateAddress, formatETH, getRiskScoreColor, etc.
└── index.css           # Global styles + Tailwind directives
```

## 🎮 Key Components

### RiskScoreGauge
Canvas-based radial gauge with smooth animations. Score 0–100 color-transitions from green → amber → red. Includes labels and center percentage display.

```tsx
<RiskScoreGauge score={agent.riskScore} animate />
```

### StatusPill
Status indicator with colored dot and label. States: OPERATING (green), FLAGGED (red, pulsing), PENDING (amber).

```tsx
<StatusPill status="operating" />
```

### LayerStatus
Security layer indicator (L1/L2/L3) with last check timestamp and pass/fail visual feedback.

### TransactionFeed
Scrolling log of agent transactions. Each entry shows timestamp (mono), action type, contract address, ETH value, status dot. Auto-scrolls with new entries sliding up.

### AlertJail
Displays pending flagged transactions with risk score, LLM reasoning, countdown timer, and APPROVE/REJECT buttons.

## 🎬 Motion & Interaction

- **Risk gauge** animates smoothly in real-time (not snapping)
- **New transaction entries** slide up with 200ms ease-in
- **Flagged alerts** pulse with subtle red glow border (CSS animation)
- **Approval/rejection** triggers "writing to blockchain..." spinner → "Confirmed on-chain ✓" flash
- **Layer status rows** briefly highlight on pass (green flash) / fail (red flash)
- **Constitution activation** shows dramatic 3-second sequence with rule card flashes and shield assembly
- **All addresses** truncated (0x1234...abcd) and copy-on-click

## 🔌 WebSocket / Real-Time (Extensible)

Current implementation uses React state with simulated transaction and alert generation. For production:

1. Replace mock data generators in hooks with WebSocket listeners
2. Implement `useEffect` in DashboardPage to connect to backend event stream
3. Dispatch to AppContext on incoming transactions/alerts
4. Example pattern in [useTransactionFeed](src/hooks/useAgent.ts)

## 📊 Mock Data

- Transaction types: swap, mint, burn, liquidity
- Risk scores: 0–100 randomly generated
- Alerts: 20% chance per transaction
- Security layers: Random pass/fail status
- Audit reports: 30% chance of failure on initial mock

To customize, edit mock data generators in:
- `App.tsx` (audit report generation)
- `DashboardPage.tsx` (transaction simulation)
- `ConstitutionReviewPage.tsx` (rules engine defaults)

## 🎨 Customization

### Colors
Edit CSS variables in `src/index.css`:
```css
:root {
  --color-bg-primary: #0A0C0F;
  --color-safe: #00FF88;
  /* ... etc */
}
```

Or update Tailwind config colors in `tailwind.config.js` under `extend.colors`.

### Typography
Update font families in `tailwind.config.js`:
```js
fontFamily: {
  heading: ["Syne", "Space Mono", "sans-serif"],
  body: ["DM Sans", "Neue Haas Grotesk", "sans-serif"],
  mono: ["JetBrains Mono", "monospace"],
}
```

### Animations
Add/edit keyframes in `src/index.css` or `tailwind.config.js`:
- `pulse`, `glow-red`, `glow-green`, `slide-up`, `slide-in-right`

## 🧪 Development Tips

1. **HMR in Vite** — Changes auto-reload instantly
2. **Mock flow** — To test all pages quickly, modify mock `passed` flag in `App.tsx`
3. **Tailwind IntelliSense** — Install VS Code extension for class autocomplete
4. **State debugging** — AppContext provides global state observable in React DevTools

## 📋 Future Enhancements

- [ ] Backend integration for real blockchain transactions
- [ ] WebSocket connection for live data streams
- [ ] Authentication & user sessions
- [ ] Multi-agent dashboard
- [ ] Historical analytics & risk trend graphs
- [ ] Custom constitution rule builder UI
- [ ] On-chain storage of audits & certificates
- [ ] Alert detail modal with full transaction payload
- [ ] Mobile responsive design refinements
- [ ] Dark/light theme toggle (currently dark-only)

## 📝 License

AgentGuard v2 © 2026. All rights reserved.

---

**Status:** ✅ MVP complete with all 5 screens, real-time mock data, and production-ready component library.

Built with precision for the most demanding blockchain security infrastructure.
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
