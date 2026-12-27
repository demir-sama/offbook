# OffBook — Day 1 verification (Dec 27, 2026)

BNB Chain Privacy Hackathon, Zama "Confidential Onchain Finance" track. Network: BNB Smart Chain Testnet (chain id 97).

## Sources
- Zama protocol registry (source of truth): https://raw.githubusercontent.com/zama-ai/protocol-registry/main/testnet.json
- Docs: https://docs.zama.org/protocol/addresses/testnet/core and /apps
- HackQuest track resources: https://hackquest.io/en/hackathons/BNB-Privacy-Hackathon
- Zama SDK `bscTestnet` preset in `@zama-fhe/sdk@3.10.0` (`@zama-fhe/sdk/chains`)
- `@fhevm/solidity@0.14.9` `config/ZamaConfig.sol` (`_getBscTestnetConfig`)

## RPC (all answered `eth_chainId` = `0x61`)
- https://bsc-testnet-rpc.publicnode.com (used in hardhat.config.ts)
- https://data-seed-prebsc-1-s1.bnbchain.org:8545
- https://bsc-testnet.bnbchain.org (SDK preset default)

## Zama protocol contracts on BSC Testnet (97) — code verified on-chain
| Contract | Address |
| --- | --- |
| ACL (BNB_ACL_HOST) | 0x9Adac873Ae2f737AF011f0778305Cff0B220ac36 |
| FHEVMExecutor / coprocessor (BNB_FHEVM_EXECUTOR) | 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08 |
| KMSVerifier (BNB_KMS_VERIFIER) | 0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB |
| InputVerifier (BNB_INPUT_VERIFIER) | 0xDd378841F0125656b97818d9d371e1027Df4c424 |
| HCULimit (BNB_HCU_LIMIT) | 0x7bDfa66E82659de3e47C6bc69E97B82f7142441E |
| ProtocolConfig (BNB_PROTOCOL_CONFIG) | 0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED |
| Confidential bridge | 0x09564bb4558A45422e467050f7a5939468542FcD |
| Wrappers registry | 0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43 |

Gateway (testnet gateway chain id 10901, not on BSC): Decryption 0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478, InputVerification 0x483b9dE06E4E4C7D35CCf5837A1668487406D955.

Solidity config: inherit `ZamaBscConfig` (or `ZamaMultiChainConfig`) from `@fhevm/solidity/config/ZamaConfig.sol`. Do not hard-code host addresses.

## Tokens on BSC Testnet (97)
| Token | Address | Notes |
| --- | --- | --- |
| cUSDCMock (ERC-7984 wrapper) | 0xbD875FBC6048461f703691793049Da082CeF9e78 | symbol() = cUSDCMock, decimals 6, rate 1, ERC-1967 proxy impl 0xc2200ccdb8900a7678f0223528536332c2496795 |
| USDCMock (underlying ERC-20) | 0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC | name "USD Coin (Mock)", symbol USDCMock, decimals 6; public `mint(address,uint256)` (eth_call simulation from a random address succeeds) |

No cWBNB exists on BSC testnet in the registry/token list, so Day 2 deploys a mintable test cWBNB (ERC-7984).
To get cUSDCMock: mint USDCMock, approve the wrapper, then wrap (shield).

## Relayer
- https://relayer.testnet.zama.org (shared testnet relayer, no API key). `/v2/keyurl` returned 200 with FHE public key + CRS.

## Packages (npm, checked Dec 27, 2026)
| Package | Version used | Note |
| --- | --- | --- |
| hardhat | 3.25.0 | Hardhat 3 (ESM). Template scripts use `hardhat build`. |
| @fhevm/hardhat-plugin-v3 | 0.14.1 | Hardhat 3 plugin with local cleartext mock. `@fhevm/hardhat-plugin` (latest 0.4.2) is the old Hardhat 2 plugin. |
| @fhevm/sdk | 0.14.9 | peer of the plugin; npm `latest` tag still says 0.13.9 |
| @fhevm/solidity | 0.14.9 | npm `latest` tag still says 0.13.4; install `^0.14.9` explicitly |
| @openzeppelin/confidential-contracts | 0.5.3 | ERC7984 import: `@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol`. Peer-declares @fhevm/solidity 0.11.1, hence `.npmrc` legacy-peer-deps=true plus explicit toolbox peers. Compiles and passes against 0.14.9. |
| @zama-fhe/sdk | 3.10.0 (latest) | Frontend SDK; `bscTestnet` preset. `@zama-fhe/relayer-sdk` 0.4.5 is the legacy low-level SDK. |
| @fhevm/forge | 0.14.2 | Foundry testing library; Foundry is officially supported too (zama-ai/fhevm-foundry-template). |

Framework: Hardhat 3, from zama-ai/fhevm-hardhat-template (commit 6243e61, Dec 16 2026).

## Decryption mechanism (F2)
`FHE.requestDecryption` no longer exists in @fhevm/solidity 0.14.9. The supported flow is public decryption with a KMS proof:
1. Contract computes the `ebool` on ciphertext, calls `FHE.makePubliclyDecryptable(flag)`, stores request id, sets `pendingLiquidationCheck = true`, emits the handle.
2. Anyone (keeper or UI) calls the relayer through the Zama SDK: `sdk.decryption.decryptPublicValues([handle])` (React: `useDecryptPublicValues`), which returns `clearValues`, `abiEncodedClearValues`, `decryptionProof`.
3. Anyone calls `settleLiquidation(requestId, clearFlag, decryptionProof)`; the contract checks `pending` + request id, calls `FHE.checkSignatures([handle], abi.encode(clearFlag), decryptionProof)`, clears pending before settling (replay guard), and liquidates only if `clearFlag == true`.

There is no protocol push callback, so the UI "callback polling" becomes polling for the settle tx / `pendingLiquidationCheck == false`.
`makePubliclyDecryptable` is permanent, so only ever mark the boolean flag, never collateral, debt, or LTV handles.

Borrower view (F1/F3): user decryption via `FHE.allow(handle, borrower)` + SDK `decryptValues` with a signed permit (the SDK manages the EIP-712 permit).

Local tests: `fhevm.helpers.decryptPublicBoolWithSignatures({ ebool })` returns `{ clearValue, checkSignaturesArgs: { handlesList, abiEncodedCleartexts, decryptionProof } }`.

## Layout
- `contracts/` Hardhat 3 + FHEVM project (smoke contracts in `contracts/smoke/`, tests in `test/`)
- `web/` reserved for the Next.js app (Day 4)
- `docs/DAY1.md` this file

## Commands
```
cd contracts
npm ci            # .npmrc sets legacy-peer-deps=true
npx hardhat build
npx hardhat test
```
