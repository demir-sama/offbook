# Contributing

Thanks for your interest in OffBook.

## Setup

Requirements: Node.js 22.23.4 or newer, npm 10+.

```bash
git clone https://github.com/demir-sama/offbook.git
cd offbook

cd contracts && npm ci && npx hardhat build && npx hardhat test
cd ../web && npm ci && npm run dev
```

## Before opening a pull request

Run the same checks as CI:

```bash
cd contracts && npm run lint:ts && npx hardhat build && npx hardhat test
cd ../web && npm run typecheck && npm run lint && npx tsx scripts/unit-tests.mjs && npm run build
```

## Guidelines

- Keep pull requests focused and describe what changed and how you tested it.
- Do not commit `.env` files, private keys or API tokens.
- Contract changes must keep the privacy properties described in [docs/security-and-privacy.md](docs/security-and-privacy.md): no position handle publicly decryptable, and no revert-based leaks of LTV.
- Update the docs in `docs/` when behavior changes.

## Reporting bugs

Use the bug report template in **Issues**. For security issues, follow [SECURITY.md](SECURITY.md) instead.
