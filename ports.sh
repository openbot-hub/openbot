cd /Users/sniezka/.t3/worktrees/openbot/t3-55d9e698-61c96060b1aeff8c
bun scripts/dev-stack.ts status | python3 -c "
import json,sys
t=sys.stdin.read(); d=json.loads(t[t.index('{'):])
for s in d['stacks']:
  if 't3-55d9e698' in s['projectRoot']: print(' '.join(f\"{p['name']}={p['port']}\" for p in s['ports']))"
