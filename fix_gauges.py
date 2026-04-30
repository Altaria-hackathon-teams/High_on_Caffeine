"""fix_gauges.py - adds IDLE state to LayerStatusRow"""
path = r"AgentGuard Frontend/src/components/Gauges.tsx"

with open(path, encoding='utf-8') as f:
    src = f.read()

# Find and replace the status logic block
if "const isSkipped = status" in src and "const isIdle" not in src:
    # Replace the isSkipped + color + label lines and the full JSX return
    src = src.replace(
        "  const isSkipped = status === 'skipped' || displayName === 'NOT RUN';",
        "  const isSkipped = status === 'skipped' || displayName === 'NOT RUN';\n  const isIdle = status === 'pending';"
    )
    src = src.replace(
        "  const color = isSkipped ? '#334050' : status === 'pass' ? '#00FF88' : status === 'fail' ? '#FF3B3B' : '#FFAA00';",
        "  const color = isSkipped ? '#334050' : isIdle ? '#445060' : status === 'pass' ? '#00FF88' : '#FF3B3B';"
    )
    src = src.replace(
        "  const label = isSkipped ? 'NOT RUN' : status.toUpperCase();",
        "  const label = isSkipped ? 'NOT RUN' : isIdle ? 'IDLE' : status.toUpperCase();"
    )
    # Update the opacity and color conditionals
    src = src.replace(
        "color: isSkipped ? '#445060' : '#FFFFFF'",
        "color: (isSkipped || isIdle) ? '#445060' : '#FFFFFF'"
    )
    # Replace the lastRunMs display
    src = src.replace(
        "{lastRunMs > 0 ? `${lastRunMs}ms` : '\u2014'}",
        "{(isSkipped || isIdle || lastRunMs === 0) ? '\u2014' : `${lastRunMs}ms`}"
    )
    print("Gauges.tsx: IDLE state added successfully")
else:
    if "const isIdle" in src:
        print("Gauges.tsx: isIdle already present")
    else:
        print("WARNING: isSkipped not found")

with open(path, 'w', encoding='utf-8') as f:
    f.write(src)

print(f"File saved. Length: {len(src)}")
