# User guide

Live app: [offbook-eight.vercel.app/app](https://offbook-eight.vercel.app/app)

## Before you start

- A browser wallet such as MetaMask or Coinbase Wallet.
- BNB Smart Chain Testnet selected (chain id 97, RPC `https://bsc-testnet-rpc.publicnode.com`, explorer `https://testnet.bscscan.com`).
- A little tBNB for gas from the [BNB Chain testnet faucet](https://www.bnbchain.org/en/testnet-faucet).

## 1. Connect

Click **Connect** and choose your wallet. If the wallet is on another network, OffBook asks you to switch to BSC Testnet.

![Wallet picker](assets/screens/wallet-connect.png)

## 2. Get test tokens

In **Testnet faucet & approvals**:

1. **Mint 10 cWBNB**: test collateral.
2. **Approve Vault Operator**: lets the vault move your confidential cWBNB and cUSDCMock.
3. **Get 1,000 cUSDCMock**: test stablecoins used to repay.

![Connected vault with faucet bar](assets/screens/journey-connected.png)

## 3. Deposit and borrow

Open **Deposit & Borrow**. Enter the cWBNB to deposit and the cUSDCMock to borrow. Depositing moves your cWBNB from your wallet into the vault contract, which holds it under its own rules; no company controls it. The form previews your projected LTV and liquidation price before encrypting. Keep the LTV at or below 75%.

If you try to borrow more than 75%, the transaction still succeeds but borrows nothing. The app tells you the request was not filled.

![Deposit and borrow preview](assets/screens/journey-deposit-borrow-preview.png)

## 4. Track your loan on the Personal Dashboard (`/dashboard`)

Open **Dashboard** from the top menu (or press `⌘K` / `Ctrl+K` to jump anywhere). Click **Reveal My Numbers** and approve the gasless wallet signature to view your private collateral, borrowed debt, available borrow capacity, estimated liquidation price, and Loan Health gauge in browser memory. Below your loan summary, browse your personal vault history with category filters and one-click CSV export alongside live BNB Chain Testnet protocol stats. Click **Lock Numbers** at any time to clear your decrypted balances from memory.

![Personal Dashboard](assets/screens/dashboard.png)

## 5. See your private position in the Vault

Open **Split Dashboard** and decrypt. Your wallet asks you to sign a message; this is not a transaction and costs no gas. Your collateral, debt, LTV and liquidation price appear on the left. The right side shows the public representation of those position values: locked ciphertext. Your wallet address, the types of actions you take and published liquidation results remain public.

![Private view versus public view](assets/screens/journey-private-vs-public.png)

## 6. Repay and withdraw

Open **Repay & Withdraw**. Repay part or all of your debt; repaying more than you owe only takes what is owed. Withdraw collateral as long as the remaining loan stays within 75% LTV. An unsafe withdrawal succeeds but returns nothing.

![Partial repay](assets/screens/journey-repay.png)

## 7. Blind liquidation

Open **Blind Liquidation**. Enter a borrower address (or keep your own). Use the testnet-only oracle buttons to simulate a price drop, then:

1. **Check**: starts a blind check.
2. **Reveal**: fetches the yes/no result.
3. **Settle**: settles the check; if the result is yes, the position is liquidated.

While a check is pending, the borrower's other vault actions are paused until it is settled.

![Liquidation settled](assets/screens/journey-liquidation-settled.png)

## Troubleshooting

- **"Request is being rate limited".** Your wallet's own BSC Testnet RPC is throttling requests, not the contract. Click **Switch Wallet to Fast RPC** to route through OffBook's failover RPC, then retry.
- **Transaction rejected.** You cancelled in the wallet. Nothing was sent.
- **Amounts with more than 6 decimals** are rejected rather than rounded.

## Notes

- The whole `/app` workspace, including the faucet bar, dashboard, forms, validation, transaction results and error messages, follows the EN / 中文 switch.
- Everything uses testnet tokens with no real value.
