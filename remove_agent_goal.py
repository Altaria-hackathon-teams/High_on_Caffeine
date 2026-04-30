"""remove_agent_goal.py - removes agent goal from LandingPage.tsx"""

path = r"AgentGuard Frontend/src/pages/LandingPage.tsx"

with open(path, encoding='utf-8') as f:
    src = f.read()

import re

# 1. Remove state
src = src.replace("  const [agentGoal, setAgentGoal] = useState('');\n", "")

# 2. Update isFormComplete
src = src.replace(
    "  const isFormComplete = pythonFile && solFile && agentGoal.trim().length >= 10;",
    "  const isFormComplete = pythonFile && solFile;"
)

# 3. Update handleDeploy check
src = src.replace(
    "    if (!agentGoal.trim() || !pythonFile || !solFile) return;",
    "    if (!pythonFile || !solFile) return;"
)

# 4. Update agent object goal (hardcode a default)
src = src.replace(
    "      goal: agentGoal,",
    "      goal: 'Optimize liquidity provision on Uniswap v3',"
)

# 5. Remove JSX block
# Goal input block starts at {/* Goal input */} and ends before {/* Deploy button */} or just </div>.
# Pattern:
pattern = r'\s*\{/\* Goal input \*/\}\s*<div className=\'animate-in animate-in-input\'>\s*<label className=\'field-label\'>AGENT GOAL</label>.*?</div>\s*</div>'
# Let's use a simpler string replace since we know the exact text.
goal_jsx_start = "              {/* Goal input */}"
deploy_btn_start = "              {/* Deploy button */}"
idx1 = src.find(goal_jsx_start)
idx2 = src.find(deploy_btn_start)

if idx1 != -1 and idx2 != -1:
    src = src[:idx1] + " " * 14 + deploy_btn_start[14:] + src[idx2 + len(deploy_btn_start):]
    print("JSX block removed")
else:
    print("Failed to find JSX block with string find")
    # regex fallback
    src, n = re.subn(r'\s*\{/\* Goal input \*/\}.*?(?=\{/\* Deploy button \*/\})', '\n              ', src, flags=re.DOTALL)
    print(f"JSX block removed via regex: {n} substitutions")

with open(path, 'w', encoding='utf-8') as f:
    f.write(src)

print(f"File updated. New length: {len(src)}")
