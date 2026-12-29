# Security policy

OffBook is a hackathon project deployed on **BNB Smart Chain Testnet** only. It uses test tokens with no real value and has not been independently audited. Do not use it with real funds.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report privately through GitHub's private vulnerability reporting on this repository (**Security** tab → **Report a vulnerability**), or contact the maintainer, Daniel Ocheli ([@demir-sama](https://github.com/demir-sama)), through GitHub.

Please include:

- the affected part (contracts, web app, or API route);
- steps to reproduce;
- the impact you observed.

## Scope

- `contracts/contracts/OffBookVault.sol`, `CWBNB.sol`, `TestnetDemoOracle.sol`
- `web/src` including the API routes under `web/src/app/api`

Known design limitations are documented in [docs/security-and-privacy.md](docs/security-and-privacy.md), including that a liquidator does not repay the debt and that a permissionless liquidation check can temporarily lock a position.

## Secrets

Never commit private keys or API tokens. Deployer keys are read from environment variables only.
