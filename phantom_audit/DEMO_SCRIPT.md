# PhantomAudit Demo Script

## Before the demo (30 minutes before)
- `cd backend && uvicorn main:app --port 8000`
- Open `frontend/index.html` in Chrome
- Verify `/health` returns `blockchain_connected: true`
- Open Sepolia Etherscan in a second tab: https://sepolia.etherscan.io

## The demo flow

**1.** Click **"Load Demo Contract"** — the DAO vault loads in the editor.

**2.** Point at the `withdraw()` function:
> "This looks like a normal bank withdrawal. Let me show you why it isn't."

**3.** Click **"Scan Contract"** and start your timer.

**4.** While loading:
> "Our AI is reading every line right now, thinking like a hacker."

**5.** Results appear — point to the red CRITICAL badge:
> "One critical vulnerability detected in under 10 seconds."

**6.** Click the vulnerability card to expand the exploit story. Read aloud:
> "Listen to this — [read THE DAMAGE section]. That's real money, gone in seconds."

**7.** Pause for effect, then:
> "A traditional security firm charges $50,000–$150,000 and takes 4–6 weeks. This took 8 seconds."

**8.** Click **"Certify on Blockchain"**.

**9.** While waiting:
> "We're writing this audit result to the Ethereum blockchain right now. Permanently."

**10.** Certificate appears — click the Etherscan link:
> "This transaction now exists on thousands of computers worldwide. No one can delete it, alter it, or fake it."

---

## If something breaks

| Problem | Fix |
|---------|-----|
| Backend down | Show screenshot of previous scan results |
| Blockchain slow | Paste a previous tx hash into Etherscan to demo the certificate lookup |
| API error (Claude) | Swap to `overflow_vulnerable.sol` and retry |
| Blank results | Check `/health` endpoint — confirm `ANTHROPIC_API_KEY` is set |

## Key talking points
- **Speed**: 8 seconds vs 4-6 weeks
- **Cost**: API credits vs $50k–$150k audit fees  
- **Permanence**: Blockchain certificate cannot be forged or altered
- **Democratisation**: Any developer can audit their code before launch
