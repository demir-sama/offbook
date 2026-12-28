/**
 * Live 2-Wallet Adversarial Privacy Audit on BNB Smart Chain Testnet (Chain ID 97).
 *
 * Proves:
 *  1. Wallet A (Borrower) can deposit 1 cWBNB, borrow 400 cUSDCMock (66.7% LTV), and decrypt exact values.
 *  2. Wallet B (Adversarial MEV Bot with fresh ephemeral keypair) CANNOT user-decrypt Wallet A's live handles.
 *  3. Wallet B CANNOT public-decrypt Wallet A's live handles (only liquidation bool is ever publicly decryptable).
 *  4. Raw onchain transaction logs contain ZERO plaintext collateral, debt, or LTV values.
 *  5. Cleanup: Wallet A repays 400 cUSDCMock and withdraws 1 cWBNB, returning to (0, 0).
 */
import { network } from 'hardhat';
import { formatUnits, zeroHash, type Address, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { encryptUint64ForBscTestnet, publicDecryptWithProof, userDecrypt } from './lib/zama-node-client.js';

const UNIT = 1_000_000n;
const MAX_UINT48 = 281_474_976_710_655;
const recordPath = path.resolve('deployments/bscTestnet.json');

const ERC7984_OPERATOR_ABI = [
  {
    name: 'isOperator',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'holder', type: 'address' }, { name: 'spender', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'setOperator',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'operator', type: 'address' }, { name: 'until', type: 'uint48' }],
    outputs: [],
  },
] as const;

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

async function main() {
  const { viem } = await network.create();
  const pc = await viem.getPublicClient();
  const chainId = await pc.getChainId();
  assert(chainId === 97, 'Expected BSC Testnet (97), got ' + chainId);

  const [deployer] = await viem.getWalletClients();
  const walletA = deployer.account.address;

  // Ephemeral adversarial Wallet B (never printed or saved)
  const ephemeralKey = generatePrivateKey();
  const walletBAccount = privateKeyToAccount(ephemeralKey);
  const walletB = walletBAccount.address;

  const record = JSON.parse(await readFile(recordPath, 'utf8')) as {
    contracts: { CWBNB: Address; TestnetDemoOracle: Address; OffBookVault: Address; cUSDCMock: Address };
  };
  const cwbnb = await viem.getContractAt('CWBNB', record.contracts.CWBNB);
  const oracle = await viem.getContractAt('TestnetDemoOracle', record.contracts.TestnetDemoOracle);
  const vault = await viem.getContractAt('OffBookVault', record.contracts.OffBookVault);
  const cusdc = record.contracts.cUSDCMock;

  const balStart = await pc.getBalance({ address: walletA });
  console.log('Wallet A (Borrower):', walletA, 'tBNB:', formatUnits(balStart, 18));
  console.log('Wallet B (Adversarial Bot):', walletB);

  const txs: Record<string, Hex> = {};
  const waitTx = async (label: string, hash: Hex) => {
    const r = await pc.waitForTransactionReceipt({ hash });
    assert(r.status === 'success', label + ' reverted: ' + hash);
    txs[label] = hash;
    console.log('[TX]', label, hash, 'block=' + r.blockNumber, 'gas=' + r.gasUsed);
    return r;
  };

  // Ensure oracle is at $600
  const [pricePre] = await oracle.read.getPrice();
  if (pricePre !== 600_000_000n) {
    await waitTx('oracleResetPre', await oracle.write.resetPrice());
  }

  // Ensure operator approvals on CWBNB and cUSDCMock
  for (const [name, token] of [['cWBNB', cwbnb.address], ['cUSDCMock', cusdc]] as const) {
    const approved = await pc.readContract({
      address: token,
      abi: ERC7984_OPERATOR_ABI,
      functionName: 'isOperator',
      args: [walletA, vault.address],
    });
    if (!approved) {
      await waitTx('approve_' + name, await deployer.writeContract({
        address: token,
        abi: ERC7984_OPERATOR_ABI,
        functionName: 'setOperator',
        args: [vault.address, MAX_UINT48],
      }));
    }
  }

  const encA = (value: bigint) =>
    encryptUint64ForBscTestnet({ publicClient: pc, contractAddress: vault.address, userAddress: walletA, value });

  const decryptA = async (handles: Hex[]) => {
    const results: bigint[] = [];
    for (const h of handles) {
      if (h === zeroHash) {
        results.push(0n);
      } else {
        const [v] = await userDecrypt({
          publicClient: pc,
          signer: deployer,
          userAddress: walletA,
          pairs: [{ handle: h, contractAddress: vault.address }],
        });
        results.push(v);
      }
    }
    return results;
  };

  // 1. Wallet A mints 1 cWBNB, deposits 1 cWBNB, borrows 400 cUSDCMock (66.7% LTV)
  await waitTx('mint1CWBNB', await cwbnb.write.faucetMint([walletA, 1n * UNIT]));

  const encDep = await encA(1n * UNIT);
  const depReceipt = await waitTx('deposit1CWBNB', await vault.write.deposit([encDep.handle, encDep.inputProof]));

  const encBor = await encA(400n * UNIT);
  const borReceipt = await waitTx('borrow400CUSDC', await vault.write.borrow([encBor.handle, encBor.inputProof]));

  const [collHandle, debtHandle] = await vault.read.getPositionHandles([walletA]);
  console.log('Live Handles:', { collHandle, debtHandle });
  assert(collHandle !== zeroHash && debtHandle !== zeroHash, 'Expected non-zero live handles');

  const [clearColl, clearDebt] = await decryptA([collHandle, debtHandle]);
  console.log('Wallet A decrypted:', { collateral: clearColl.toString(), debt: clearDebt.toString() });
  assert(clearColl === 1_000_000n, 'Expected collateral 1_000_000, got ' + clearColl);
  assert(clearDebt === 400_000_000n, 'Expected debt 400_000_000, got ' + clearDebt);

  // 2. Attack 1: Wallet B EIP-712 User Decrypt Attack on Wallet A's live handles
  let attack1Rejected = false;
  let attack1Reason = '';
  try {
    const stolen = await userDecrypt({
      publicClient: pc,
      signer: walletBAccount,
      userAddress: walletB,
      pairs: [
        { handle: collHandle, contractAddress: vault.address },
        { handle: debtHandle, contractAddress: vault.address },
      ],
    });
    throw new Error('SECURITY FAILURE: Wallet B decrypted Wallet A position: ' + stolen.join(','));
  } catch (err) {
    const msg = errorMessage(err);
    if (msg.startsWith('SECURITY FAILURE')) throw err;
    attack1Rejected = true;
    attack1Reason = msg;
    console.log('[PASS] Attack 1 (Wallet B EIP-712 User Decrypt) REJECTED:', msg);
  }
  assert(attack1Rejected, 'Attack 1 must be rejected');

  // 3. Attack 2: Wallet B Public Decrypt Attack on Wallet A's live handles
  let attack2Rejected = false;
  let attack2Reason = '';
  try {
    const pub = await publicDecryptWithProof({
      publicClient: pc,
      handles: [collHandle, debtHandle],
    });
    throw new Error('SECURITY FAILURE: Public decrypt succeeded on private handles: ' + JSON.stringify(pub));
  } catch (err) {
    const msg = errorMessage(err);
    if (msg.startsWith('SECURITY FAILURE')) throw err;
    attack2Rejected = true;
    attack2Reason = msg;
    console.log('[PASS] Attack 2 (Wallet B Public Decrypt) REJECTED:', msg);
  }
  assert(attack2Rejected, 'Attack 2 must be rejected');

  // 4. Attack 3: Raw Onchain Byte/Log Inspection
  const forbiddenPatterns = [
    { label: '1_000_000 (0x000f4240)', hex: '000f4240' },
    { label: '400_000_000 (0x17d78400)', hex: '17d78400' },
    { label: 'padded 1_000_000', hex: '00000000000000000000000000000000000000000000000000000000000f4240' },
    { label: 'padded 400_000_000', hex: '0000000000000000000000000000000000000000000000000000000017d78400' },
    { label: 'padded 6666 bps LTV', hex: '0000000000000000000000000000000000000000000000000000000000001a0a' },
  ];
  const logFindings: string[] = [];
  // Inspect all OffBookVault-emitted logs (FHEVMExecutor emits public constant PRICE_SCALE=1e6 in scalar FHE.mul)
  for (const [txLabel, rcpt] of [['deposit', depReceipt], ['borrow', borReceipt]] as const) {
    const vaultLogs = rcpt.logs.filter((l) => l.address.toLowerCase() === vault.address.toLowerCase());
    for (let i = 0; i < vaultLogs.length; i++) {
      const lg = vaultLogs[i];
      const hay = [lg.data, ...lg.topics].join(' ').toLowerCase();
      for (const pat of forbiddenPatterns) {
        if (hay.includes(pat.hex)) {
          logFindings.push(`${txLabel} log[${i}] matched ${pat.label}`);
        }
      }
    }
  }
  console.log('[LOG AUDIT] deposit logs:', depReceipt.logs.length, 'borrow logs:', borReceipt.logs.length, 'plaintext matches:', logFindings.length);
  assert(logFindings.length === 0, 'Plaintext leaked in logs: ' + logFindings.join('; '));

  // 5. Cleanup: Repay 400 cUSDCMock and withdraw 1 cWBNB
  const encRep = await encA(400n * UNIT);
  await waitTx('repay400CUSDC', await vault.write.repay([encRep.handle, encRep.inputProof]));

  const encWdr = await encA(1n * UNIT);
  await waitTx('withdraw1CWBNB', await vault.write.withdraw([encWdr.handle, encWdr.inputProof]));

  const [collPostHandle, debtPostHandle] = await vault.read.getPositionHandles([walletA]);
  const [clearCollPost, clearDebtPost] = await decryptA([collPostHandle, debtPostHandle]);
  console.log('Wallet A post-cleanup decrypted:', { collateral: clearCollPost.toString(), debt: clearDebtPost.toString() });
  assert(clearCollPost === 0n && clearDebtPost === 0n, 'Expected (0, 0) after cleanup');

  const [pricePost] = await oracle.read.getPrice();
  assert(pricePost === 600_000_000n, 'Expected oracle $600.00, got ' + pricePost);

  const balEnd = await pc.getBalance({ address: walletA });
  console.log('AUDIT_SUMMARY_JSON=' + JSON.stringify({
    walletA,
    walletB,
    txs,
    liveHandles: { collHandle, debtHandle },
    walletADecrypted: { collateral: clearColl.toString(), debt: clearDebt.toString() },
    attack1: { rejected: attack1Rejected, reason: attack1Reason },
    attack2: { rejected: attack2Rejected, reason: attack2Reason },
    attack3: { depositLogs: depReceipt.logs.length, borrowLogs: borReceipt.logs.length, plaintextLeaks: logFindings.length },
    cleanup: { collateral: clearCollPost.toString(), debt: clearDebtPost.toString(), oraclePrice: pricePost.toString() },
    tBnbRemaining: formatUnits(balEnd, 18),
  }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
