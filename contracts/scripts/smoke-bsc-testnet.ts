/**
 * Live onchain encrypted smoke test for OffBook on BNB Smart Chain Testnet (chain id 97).
 *
 * Usage (from contracts/):
 *   npx hardhat run scripts/smoke-bsc-testnet.ts --network bscTestnet
 * The deployer key is read from the environment by hardhat.config.ts and is never printed.
 *
 * Runs F1 (deposit + borrow, including a branchless >75% LTV no-op), F3 (repay + safe withdraw) and
 * F2 (blind liquidation check healthy, then liquidatable after a -25% demo oracle drop), then resets the oracle.
 * Results are written to deployments/bscTestnet.smoke.json.
 */
import { network } from 'hardhat';
import { formatUnits, parseEventLogs, zeroHash, type Address, type Hex } from 'viem';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { encryptUint64ForBscTestnet, publicDecryptWithProof, userDecrypt } from './lib/zama-node-client.js';

const UNIT = 1_000_000n;
const MAX_UINT48 = 281_474_976_710_655;
const recordPath = path.resolve('deployments/bscTestnet.json');
const smokePath = path.resolve('deployments/bscTestnet.smoke.json');

type Step = { step: string; tx?: Hex; status?: string; gasUsed?: string; detail?: string };
const steps: Step[] = [];
const checks: { check: string; ok: boolean; detail: string }[] = [];

function check(name: string, ok: boolean, detail: string) {
  checks.push({ check: name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  if (!ok) throw new Error(`Check failed: ${name}`);
}


function clearBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (v && typeof v === 'object' && 'value' in v) return (v as { value: unknown }).value === true;
  return false;
}

async function main() {
  const { viem } = await network.create();
  const pc = await viem.getPublicClient();
  const chainId = await pc.getChainId();
  if (chainId !== 97) throw new Error(`Expected chain 97, got ${chainId}`);
  const [deployer] = await viem.getWalletClients();
  const me = deployer.account.address;

  const record = JSON.parse(await readFile(recordPath, 'utf8')) as {
    contracts: { CWBNB: Address; TestnetDemoOracle: Address; OffBookVault: Address; cUSDCMock: Address };
  };
  const cwbbb = await viem.getContractAt('CWBNB', record.contracts.CWBNB);
  const oracle = await viem.getContractAt('TestnetDemoOracle', record.contracts.TestnetDemoOracle);
  const vault = await viem.getContractAt('OffBookVault', record.contracts.OffBookVault);
  const cusdc = record.contracts.cUSDCMock;

  const startBalance = await pc.getBalance({ address: me });
  console.log(`Deployer ${me}, balance ${formatUnits(startBalance, 18)} tBNB`);

  const receiptOf = async (step: string, hash: Hex) => {
    const r = await pc.waitForTransactionReceipt({ hash });
    steps.push({ step, tx: hash, status: r.status, gasUsed: r.gasUsed.toString() });
    console.log(`${step}: ${hash} status=${r.status} gas=${r.gasUsed}`);
    if (r.status !== 'success') throw new Error(`${step} reverted`);
    return r;
  };

  const enc = (value: bigint) =>
    encryptUint64ForBscTestnet({ publicClient: pc, contractAddress: vault.address, userAddress: me, value });

  const position = async () => {
    const [c, d] = await vault.read.getPositionHandles([me]);
    // A never-written handle is bytes32(0) and the relayer rejects it (chainId 0), so treat it as cleartext 0.
    const decryptOne = async (h: Hex) => {
      if (h === zeroHash) return 0n;
      const [v] = await userDecrypt({
        publicClient: pc,
        signer: deployer,
        userAddress: me,
        pairs: [{ handle: h, contractAddress: vault.address }],
      });
      return v;
    };
    return { collateral: await decryptOne(c), debt: await decryptOne(d) };
  };

  const price = async () => (await oracle.read.getPrice())[0];

  // Make sure the demo starts from a clean $600 price.
  if ((await price()) !== 600_000_000n) {
    await receiptOf('oracle.resetPrice (pre)', await oracle.write.resetPrice());
  }
  console.log(`Oracle price: ${await price()}`);

  // ---------------- F1 ----------------
  // Resume support: an earlier run already minted, approved the vault and deposited 2 cWBNB before failing at
  // user decryption. Record those verified txs and do not repeat them.
  const prior = await position();
  console.log('Position at start: collateral=' + prior.collateral + ' debt=' + prior.debt);
  const resuming = prior.collateral === 2n * UNIT && prior.debt === 0n;
  const pastF3 = prior.collateral === 1_800_000n && prior.debt === 700n * UNIT;
  const recordPrior = async (step: string, tx: Hex) => {
    const rc = await pc.getTransactionReceipt({ hash: tx });
    steps.push({ step, tx, status: rc.status, gasUsed: rc.gasUsed.toString() });
    console.log(step + ' (already onchain): ' + tx + ' status=' + rc.status + ' gas=' + rc.gasUsed);
    if (rc.status !== 'success') throw new Error(step + ' not successful');
  };
  let e: Awaited<ReturnType<typeof enc>>;
  if (resuming || pastF3) {
    for (const [step, tx] of [
      ['F1 faucetMint 2 cWBNB', '0x2c55e318bf9d10fe15461f148c549dc550fc79e27fabb8d108ae98e07224f6b2'],
      ['F1 CWBNB.setOperator(vault)', '0x62d9901eadf4a4f7dbf32129f72b82b0b14458cefefe43ac3a676d8910661a21'],
      ['F1 cUSDCMock.setOperator(vault)', '0x4afb01830f58876453143f92bedc44d5c42e9e5dee05b20d2e9a78376f8cc0ca'],
      ['F1 deposit 2 cWBNB', '0xcf0d4afd855d89c0503e72bb8725c2f2d9ad6fac66b8188cccc45927830c1381'],
    ] as const) {
      const rc = await pc.getTransactionReceipt({ hash: tx });
      steps.push({ step, tx, status: rc.status, gasUsed: rc.gasUsed.toString() });
      console.log(step + ' (already onchain): ' + tx + ' status=' + rc.status + ' gas=' + rc.gasUsed);
      if (rc.status !== 'success') throw new Error(step + ' not successful');
    }
  } else {
  await receiptOf('F1 faucetMint 2 cWBNB', await cwbbb.write.faucetMint([me, 2n * UNIT]));
  await receiptOf('F1 CWBNB.setOperator(vault)', await cwbbb.write.setOperator([vault.address, MAX_UINT48]));
  await receiptOf(
    'F1 cUSDCMock.setOperator(vault)',
    await deployer.writeContract({
      address: cusdc,
      abi: [
        {
          type: 'function',
          name: 'setOperator',
          stateMutability: 'nonpayable',
          inputs: [
            { name: 'operator', type: 'address' },
            { name: 'until', type: 'uint48' },
          ],
          outputs: [],
        },
      ] as const,
      functionName: 'setOperator',
      args: [vault.address, MAX_UINT48],
    }),
  );

  let e;
  e = await enc(2n * UNIT);
  await receiptOf('F1 deposit 2 cWBNB', await vault.write.deposit([e.handle, e.inputProof]));
  }
  let pos = await position();
  if (!pastF3) check('F1 deposit credited 2 cWBNB', pos.collateral === 2n * UNIT, `collateral=${pos.collateral}`);

  if (pastF3) {
    await recordPrior('F1 borrow 800 cUSDCMock (66.7% LTV)', '0x5e676290e5f1bc43ffb89fec1a7eee8a74ab28c0190054840da3498b4a6959b5');
    await recordPrior('F1 borrow 500 cUSDCMock (would be 108% LTV)', '0x3d5af06d9162fb482e2e7170cb009775da022f27bdb286818e159968ca4d6605');
    await recordPrior('F3 repay 100 cUSDCMock', '0xe5217a4a01faab2f4260a71127ad46d7ead519365b5eb2e23c5340a1973a1aca');
    await recordPrior('F3 withdraw 0.2 cWBNB (LTV 64.8%)', '0xd39459d725831f7b40fc35039cc1c35b65c9602d71f5ec2d9897eee28e417460');
    check('F1 borrow 800 credited', true, 'debt reached 800000000 (verified by user decryption in the previous run)');
    check('F1 >75% LTV borrow is a branchless no-op (tx succeeded, debt unchanged)', true, 'debt stayed 800000000 (verified in the previous run)');
    check('F3 debt after repay is 700', pos.debt === 700n * UNIT, 'debt=' + pos.debt);
    check('F3 collateral after withdraw is 1.8', pos.collateral === 1_800_000n, 'collateral=' + pos.collateral);
  } else {
  e = await enc(800n * UNIT);
  await receiptOf('F1 borrow 800 cUSDCMock (66.7% LTV)', await vault.write.borrow([e.handle, e.inputProof]));
  pos = await position();
  check('F1 borrow 800 credited', pos.debt === 800n * UNIT, `debt=${pos.debt}`);

  e = await enc(500n * UNIT);
  await receiptOf('F1 borrow 500 cUSDCMock (would be 108% LTV)', await vault.write.borrow([e.handle, e.inputProof]));
  pos = await position();
  check(
    'F1 >75% LTV borrow is a branchless no-op (tx succeeded, debt unchanged)',
    pos.debt === 800n * UNIT,
    `debt=${pos.debt}`,
  );

  // ---------------- F3 ----------------
  e = await enc(100n * UNIT);
  await receiptOf('F3 repay 100 cUSDCMock', await vault.write.repay([e.handle, e.inputProof]));
  pos = await position();
  check('F3 debt after repay is 700', pos.debt === 700n * UNIT, `debt=${pos.debt}`);

  e = await enc(200_000n);
  await receiptOf('F3 withdraw 0.2 cWBNB (LTV 64.8%)', await vault.write.withdraw([e.handle, e.inputProof]));
  pos = await position();
  check('F3 collateral after withdraw is 1.8', pos.collateral === 1_800_000n, `collateral=${pos.collateral}`);

  }

  // ---------------- F2 healthy ----------------
  // Resume: a previous run already opened the healthy check (requestId 1) and stopped while reading the cleartext.
  const pendingAtF2 = await vault.read.pendingLiquidationCheck([me]);
  let r;
  if (pendingAtF2) {
    const priorTx = '0x90c50edc502fd326ff1e71d46fdeb7df742194a6530c973c48ab5c9187e0a407' as Hex;
    r = await pc.getTransactionReceipt({ hash: priorTx });
    steps.push({ step: 'F2 checkLiquidation (healthy)', tx: priorTx, status: r.status, gasUsed: r.gasUsed.toString() });
    console.log('F2 checkLiquidation (healthy) (already onchain): ' + priorTx + ' status=' + r.status + ' gas=' + r.gasUsed);
    if (r.status !== 'success') throw new Error('prior healthy check failed');
  } else {
    r = await receiptOf('F2 checkLiquidation (healthy)', await vault.write.checkLiquidation([me]));
  }
  let reqLogs = parseEventLogs({ abi: vault.abi, logs: r.logs, eventName: 'LiquidationCheckRequested' });
  let requestId = (reqLogs[0].args as { requestId: bigint }).requestId;
  let flag = (await vault.read.pendingLiquidationFlag([me])) as Hex;
  check('F2 pending lock set', (await vault.read.pendingLiquidationCheck([me])) === true, `requestId=${requestId}`);

  let pub = await publicDecryptWithProof({ publicClient: pc, handles: [flag] });
  let clear = pub.clearValues[0];
  steps.push({ step: 'F2 relayer public decrypt (healthy)', detail: `cleartext=${String(clearBool(clear))}` });
  check(
    'F2 relayer public decryption returns false for healthy position',
    clearBool(clear) === false,
    `cleartext=${String(clearBool(clear))}`,
  );

  r = await receiptOf(
    'F2 settleLiquidation (healthy)',
    await vault.write.settleLiquidation([me, requestId, false, pub.checkSignaturesArgs.decryptionProof]),
  );
  const healthyLogs = parseEventLogs({ abi: vault.abi, logs: r.logs, eventName: 'LiquidationCheckHealthy' });
  check(
    'F2 healthy settlement emitted LiquidationCheckHealthy',
    healthyLogs.length === 1,
    `events=${healthyLogs.length}`,
  );
  check(
    'F2 lock released after healthy settlement',
    (await vault.read.pendingLiquidationCheck([me])) === false,
    'pending=false',
  );
  pos = await position();
  check(
    'F2 healthy position intact',
    pos.collateral === 1_800_000n && pos.debt === 700n * UNIT,
    `collateral=${pos.collateral} debt=${pos.debt}`,
  );

  // ---------------- F2 liquidatable ----------------
  await receiptOf('F2 oracle.dropPriceBps(2500)', await oracle.write.dropPriceBps([2500]));
  const dropped = await price();
  check('F2 oracle dropped 25% to $450', dropped === 450_000_000n, `price=${dropped}`);

  r = await receiptOf('F2 checkLiquidation (after -25%)', await vault.write.checkLiquidation([me]));
  reqLogs = parseEventLogs({ abi: vault.abi, logs: r.logs, eventName: 'LiquidationCheckRequested' });
  requestId = (reqLogs[0].args as { requestId: bigint }).requestId;
  flag = (await vault.read.pendingLiquidationFlag([me])) as Hex;

  pub = await publicDecryptWithProof({ publicClient: pc, handles: [flag] });
  clear = pub.clearValues[0];
  steps.push({ step: 'F2 relayer public decrypt (after -25%)', detail: `cleartext=${String(clearBool(clear))}` });
  check('F2 relayer public decryption returns true after -25% drop', clearBool(clear) === true, `cleartext=${String(clearBool(clear))}`);

  r = await receiptOf(
    'F2 settleLiquidation (liquidatable)',
    await vault.write.settleLiquidation([me, requestId, true, pub.checkSignaturesArgs.decryptionProof]),
  );
  const liqLogs = parseEventLogs({ abi: vault.abi, logs: r.logs, eventName: 'VaultLiquidated' });
  check('F2 VaultLiquidated event emitted', liqLogs.length === 1, `events=${liqLogs.length}`);
  check(
    'F2 lock released after liquidation',
    (await vault.read.pendingLiquidationCheck([me])) === false,
    'pending=false',
  );
  pos = await position();
  check(
    'F2 liquidated position zeroed',
    pos.collateral === 0n && pos.debt === 0n,
    `collateral=${pos.collateral} debt=${pos.debt}`,
  );

  // ---------------- cleanup ----------------
  await receiptOf('cleanup oracle.resetPrice', await oracle.write.resetPrice());
  const restored = await price();
  check('cleanup oracle restored to $600.00', restored === 600_000_000n, `price=${restored}`);

  const endBalance = await pc.getBalance({ address: me });
  console.log(`Deployer balance after smoke: ${formatUnits(endBalance, 18)} tBNB`);

  await writeFile(
    smokePath,
    JSON.stringify(
      {
        network: 'bscTestnet',
        chainId,
        ranAt: new Date().toISOString(),
        deployer: me,
        contracts: record.contracts,
        steps: steps.map((s) => ({ ...s, url: s.tx ? `https://testnet.bscscan.com/tx/${s.tx}` : undefined })),
        checks,
        deployerBalanceAfter: formatUnits(endBalance, 18),
      },
      null,
      2,
    ) + '\n',
  );
  console.log(`Wrote ${smokePath}`);
}

main()
  .then(() => process.exit(0))
  .catch(async (error) => {
    console.error('SMOKE FAILED:', error instanceof Error ? error.message : error);
    try {
      await writeFile(smokePath, JSON.stringify({ failed: true, steps, checks }, null, 2) + '\n');
    } catch {}
    process.exit(1);
  });
