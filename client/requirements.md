## Packages
recharts | Visualization for network health, TPS history, and block time distribution
framer-motion | High-fidelity animations for page transitions, modals, and micro-interactions
date-fns | Precise timestamp formatting for block times and transaction logs
clsx | Utility for constructing className strings conditionally
tailwind-merge | Utility for merging Tailwind CSS classes without conflicts

## Notes
Tailwind Config - extend fontFamily:
fontFamily: {
  sans: ["Inter", "sans-serif"],
  mono: ["JetBrains Mono", "monospace"],
}

Integration assumptions:
- Auth is handled via Replit Auth (/api/auth/user)
- Wallet creation is a distinct step after login
- Faucet endpoint is available for testing
