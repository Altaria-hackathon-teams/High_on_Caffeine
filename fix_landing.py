"""fix_landing.py - removes ETH amount input from LandingPage.tsx"""

path = r"AgentGuard Frontend/src/pages/LandingPage.tsx"

with open(path, encoding='utf-8') as f:
    src = f.read()

import re

# ── FIX 1: Remove the ETH amount state declaration
src = src.replace(
    "  const [targetAmountInput, setTargetAmountInput] = useState('');\n",
    ""
)
print("Removed targetAmountInput state" if "targetAmountInput" not in src.split("const [")[0] else "Check state removal")

# ── FIX 2: Remove the ETH_THRESHOLD and parsedAmount lines
src = src.replace(
    "  const ETH_THRESHOLD = 0.0249973007485029175;\n  const parsedAmount = parseFloat(targetAmountInput);\n  const amountValid = targetAmountInput === '' || (!isNaN(parsedAmount) && parsedAmount > 0);\n  const isFormComplete = pythonFile && solFile && agentGoal.trim().length >= 10 && amountValid;\n",
    "  const isFormComplete = pythonFile && solFile && agentGoal.trim().length >= 10;\n"
)

# ── FIX 3: Remove the setTargetAmountETH call in handleDeploy
src = src.replace(
    "    // Store the target ETH amount for the demo to use\n    const amountETH = parseFloat(targetAmountInput);\n    setTargetAmountETH(!isNaN(amountETH) && amountETH > 0 ? amountETH : 0.01);\n",
    "    // Default to micro-amount for safe demo\n    setTargetAmountETH(0.0000001);\n"
)

# ── FIX 4: Remove the entire ETH amount input block from JSX
eth_input_block = r'\s*\{/\* ETH amount input \*/\}.*?\{/\* Deploy button \*/\}'
# Try a more specific match
eth_block_start = "              {/* ETH amount input */}"
eth_block_end = "              {/* Deploy button */}"

start_idx = src.find(eth_block_start)
end_idx = src.find(eth_block_end)

if start_idx != -1 and end_idx != -1:
    src = src[:start_idx] + "\n" + " " * 14 + eth_block_end[14:] + src[end_idx + len(eth_block_end):]
    print(f"ETH input block removed (chars {start_idx} to {end_idx})")
else:
    print(f"ETH block start found: {start_idx != -1}, end found: {end_idx != -1}")
    # Try alternate approach
    if "TARGET TRANSACTION AMOUNT" in src:
        # Remove from the div containing TARGET TRANSACTION AMOUNT to next }
        pattern = r'\n\s*\{/\* ETH amount input \*/\}\s*\n\s*<div[^>]*>.*?</div>\s*\n'
        new_src, n = re.subn(pattern, '\n', src, count=1, flags=re.DOTALL)
        if n > 0:
            src = new_src
            print("ETH block removed via regex")
        else:
            print("WARNING: Could not remove ETH block via regex either")

with open(path, 'w', encoding='utf-8') as f:
    f.write(src)

print(f"Landing page saved. Length: {len(src)} chars")

# Verify
if "TARGET TRANSACTION AMOUNT" in src:
    print("WARNING: ETH input still in file!")
else:
    print("OK: ETH amount input removed from LandingPage")
