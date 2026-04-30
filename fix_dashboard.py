"""fix_dashboard.py - fixes DashboardPage.tsx in-place"""
import re

path = r"AgentGuard Frontend/src/pages/DashboardPage.tsx"

with open(path, encoding='utf-8') as f:
    src = f.read()

# ── FIX 1: Replace the entire handleSafeDemo function (whatever state it's in)
# Find from "const handleSafeDemo" to the closing "};" of that function
pattern = r'const handleSafeDemo = async \(\) => \{.*?\n  \};'
replacement = '''const handleSafeDemo = async () => {
    setLoadingDemo('safe');
    try {
      const demoValue = targetAmountETH && targetAmountETH > 0 ? targetAmountETH : 0.0000001;
      await fetch(`${AGENTGUARD_API}/demo/safe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value_eth: demoValue }),
      });
    } catch { /* backend offline */ }
    finally { setLoadingDemo(null); }
  };'''

new_src, count = re.subn(pattern, replacement, src, count=1, flags=re.DOTALL)
print(f"handleSafeDemo replacement: {count} substitution(s)")

# ── FIX 2: Remove reset button from JSX (look for the reset button element)
# Pattern: the button with RESET / resetting text
reset_btn_pattern = r'\s*\{/\*[^}]*reset[^}]*\*/\}\s*|\s*<button[^>]*handleReset[^>]*>.*?</button>'
# More targeted: find the button with "RESET" text
reset_btn_pattern2 = r'<button[^>]*onClick=\{[^}]*handleReset[^}]*\}[^>]*>.*?</button>'
new_src2, count2 = re.subn(reset_btn_pattern2, '', new_src, count=1, flags=re.DOTALL)
print(f"Reset button removal: {count2} substitution(s)")

# ── FIX 3: Remove timer from navbar JSX — look for the span containing uptimeRef
timer_pattern = r'\s*<span[^>]*ref=\{uptimeRef\}[^>]*>.*?</span>'
new_src3, count3 = re.subn(timer_pattern, '', new_src2, count=1, flags=re.DOTALL)
print(f"Timer span removal: {count3} substitution(s)")

with open(path, 'w', encoding='utf-8') as f:
    f.write(new_src3)

print("Dashboard fixes applied.")
print(f"File length: {len(new_src3)} chars")
