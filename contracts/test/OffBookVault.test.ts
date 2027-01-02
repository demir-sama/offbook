import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { network } from 'hardhat';
import { parseEventLogs, zeroHash, type Address, type Hex } from 'viem';

// Local FHEVM cleartext mock (chain 31337).
const UNIT = 1_000_000n; // 6 decimals
const PRICE_600 = 600_000_000n; // $600.00, 6 decimals
const MAX_UINT48 = 281_474_976_710_655;

void describe('OffBook Day 2-3', async function () {
  const { fhevm, viem } = await network.create();
  const publicClient = await viem.getPublicClient();
  const [deployer, alice, bob, keeper, funder] = await viem.getWalletClients();

  let cwbbb: Awaited<ReturnType<typeof viem.deployContract<'CWBNB'>>>;
  let cusdc: Awaited<ReturnType<typeof viem.deployContract<'MockCUSDC'>>>;
  let oracle: Awaited<ReturnType<typeof viem.deployContract<'TestnetDemoOracle'>>>;
  let vault: Awaited<ReturnType<typeof viem.deployContract<'OffBookVault'>>>;

  const encFor = async (contract: Address, user: Address, value: bigint) => {
    const e = await fhevm.helpers.encryptUint64({ value, contractAddress: contract, userAddress: user });
    return [e.externalEuint64, e.inputProof] as const;
  };

  const decryptAs = async (handle: Hex, contract: Address, user: Address) =>
    fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: contract, userAddress: user });

  const position = async (user: Address) => {
    const [c, d] = await vault.read.getPositionHandles([user]);
    const collateral = c === zeroHash ? 0n : await decryptAs(c, vault.address, user);
    const debt = d === zeroHash ? 0n : await decryptAs(d, vault.address, user);
    return { collateral, debt, cHandle: c, dHandle: d };
  };

  const tokenBalance = async (token: typeof cwbbb | typeof cusdc, user: Address) => {
    const h = await token.read.confidentialBalanceOf([user]);
    return h === zeroHash ? 0n : decryptAs(h, token.address, user);
  };

  async function mintCollateral(user: typeof alice, amount: bigint) {
    await cwbbb.write.faucetMint([user.account.address, amount], { account: user.account });
  }

  async function deposit(user: typeof alice, amount: bigint) {
    const args = await encFor(vault.address, user.account.address, amount);
    return vault.write.deposit([...args], { account: user.account });
  }

  async function borrow(user: typeof alice, amount: bigint) {
    const args = await encFor(vault.address, user.account.address, amount);
    return vault.write.borrow([...args], { account: user.account });
  }

  async function repay(user: typeof alice, amount: bigint) {
    const args = await encFor(vault.address, user.account.address, amount);
    return vault.write.repay([...args], { account: user.account });
  }

  async function withdraw(user: typeof alice, amount: bigint) {
    const args = await encFor(vault.address, user.account.address, amount);
    return vault.write.withdraw([...args], { account: user.account });
  }

  async function fundVault(amount: bigint) {
    await cusdc.write.mint([funder.account.address, amount], { account: funder.account });
    await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: funder.account });
    const args = await encFor(vault.address, funder.account.address, amount);
    await vault.write.fundLiquidity([...args], { account: funder.account });
  }

  /// Open a position: mint + approve + deposit collateral, then borrow.
  async function openPosition(user: typeof alice, collateral: bigint, debt: bigint) {
    await mintCollateral(user, collateral);
    await cwbbb.write.setOperator([vault.address, MAX_UINT48], { account: user.account });
    await deposit(user, collateral);
    if (debt > 0n) await borrow(user, debt);
  }

  async function requestCheck(borrower: Address, caller = keeper) {
    const hash = await vault.write.checkLiquidation([borrower], { account: caller.account });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    const logs = parseEventLogs({ abi: vault.abi, logs: receipt.logs, eventName: 'LiquidationCheckRequested' });
    assert.equal(logs.length, 1);
    const ev = logs[0].args as { requestId: bigint; flagHandle: Hex; oraclePrice: bigint };
    return { requestId: ev.requestId, flagHandle: ev.flagHandle, oraclePrice: ev.oraclePrice, receipt };
  }

  async function publicFlag(flagHandle: Hex) {
    return fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: flagHandle });
  }

  beforeEach(async function () {
    cwbbb = await viem.deployContract('CWBNB');
    cusdc = await viem.deployContract('MockCUSDC');
    oracle = await viem.deployContract('TestnetDemoOracle');
    vault = await viem.deployContract('OffBookVault', [cwbbb.address, cusdc.address, oracle.address]);
    await fundVault(1_000_000n * UNIT);
  });

  // ---------------------------------------------------------------- tokens & oracle
  void describe('CWBNB faucet and TestnetDemoOracle', function () {
    void it('mints test cWBNB with 6 decimals and caps each faucet call', async function () {
      assert.equal(await cwbbb.read.symbol(), 'cWBNB');
      assert.equal(await cwbbb.read.decimals(), 6);
      await cwbbb.write.faucetMint([alice.account.address, 100n * UNIT], { account: bob.account });
      assert.equal(await tokenBalance(cwbbb, alice.account.address), 100n * UNIT);
      await assert.rejects(cwbbb.write.faucetMint([alice.account.address, 1_000n * UNIT + 1n]));
      await assert.rejects(cwbbb.write.faucetMint([alice.account.address, 0n]));
    });

    void it('starts at $600 and supports -10%, -25%, -40% and Reset from any wallet', async function () {
      assert.deepEqual(await oracle.read.getPrice(), [PRICE_600, 6]);
      await oracle.write.dropPriceBps([1000], { account: bob.account });
      assert.equal(await oracle.read.currentPrice(), 540_000_000n);
      await oracle.write.resetPrice({ account: keeper.account });
      await oracle.write.dropPriceBps([2500], { account: bob.account });
      assert.equal(await oracle.read.currentPrice(), 450_000_000n);
      await oracle.write.resetPrice({ account: keeper.account });
      await oracle.write.dropPriceBps([4000], { account: bob.account });
      assert.equal(await oracle.read.currentPrice(), 360_000_000n);
      await oracle.write.resetPrice({ account: keeper.account });
      assert.equal(await oracle.read.currentPrice(), PRICE_600);
      await assert.rejects(oracle.write.setPrice([0n]));
      await assert.rejects(oracle.write.dropPriceBps([10_000]));
    });

    void it('exposes transparent risk parameters', async function () {
      assert.equal(await vault.read.MAX_LTV_BPS(), 7500n);
      assert.equal(await vault.read.LIQUIDATION_LTV_BPS(), 8000n);
      assert.equal((await vault.read.collateralToken()).toLowerCase(), cwbbb.address.toLowerCase());
      assert.equal((await vault.read.debtToken()).toLowerCase(), cusdc.address.toLowerCase());
    });

    void it('rejects tokens whose decimals are not 6 and zero addresses', async function () {
      const bad = await viem.deployContract('MockBadDecimalsToken');
      await assert.rejects(viem.deployContract('OffBookVault', [bad.address, cusdc.address, oracle.address]));
      await assert.rejects(
        viem.deployContract('OffBookVault', [
          cwbbb.address,
          cusdc.address,
          '0x0000000000000000000000000000000000000000',
        ]),
      );
    });

    void it('rejects an invalid oracle price or decimals when used', async function () {
      const mock = await viem.deployContract('MockPriceOracle', [PRICE_600, 8]);
      const v = await viem.deployContract('OffBookVault', [cwbbb.address, cusdc.address, mock.address]);
      await assert.rejects(v.write.checkLiquidation([alice.account.address]));
      await mock.write.set([0n, 6]);
      await assert.rejects(v.write.checkLiquidation([alice.account.address]));
      await mock.write.set([1_000_000_000_001n, 6]);
      await assert.rejects(v.write.checkLiquidation([alice.account.address]));
    });
  });

  // ---------------------------------------------------------------- F1
  void describe('F1 confidential deposit and borrow', function () {
    void it('lets the borrower decrypt collateral and debt, and refuses a second wallet', async function () {
      await openPosition(alice, 10n * UNIT, 3_000n * UNIT); // 3,000 / 6,000 = 50% LTV

      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 10n * UNIT);
      assert.equal(pos.debt, 3_000n * UNIT);
      assert.equal(await tokenBalance(cusdc, alice.account.address), 3_000n * UNIT);
      assert.equal(await tokenBalance(cwbbb, alice.account.address), 0n);

      await assert.rejects(decryptAs(pos.cHandle, vault.address, bob.account.address));
      await assert.rejects(decryptAs(pos.dHandle, vault.address, bob.account.address));
      await assert.rejects(decryptAs(pos.cHandle, vault.address, keeper.account.address));
    });

    void it('credits only what actually moved when the depositor lacks the balance', async function () {
      await mintCollateral(alice, 1n * UNIT);
      await cwbbb.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });
      await deposit(alice, 5n * UNIT); // ERC-7984 moves encrypted zero
      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 0n);
    });

    void it('requires operator approval on cWBNB before deposit', async function () {
      await mintCollateral(alice, 1n * UNIT);
      await assert.rejects(deposit(alice, 1n * UNIT));
    });

    void it('borrows at 74.9% LTV', async function () {
      await openPosition(alice, 1n * UNIT, 449_400_000n);
      const pos = await position(alice.account.address);
      assert.equal(pos.debt, 449_400_000n);
      assert.equal(await tokenBalance(cusdc, alice.account.address), 449_400_000n);
    });

    void it('borrows at exactly 75.0% LTV', async function () {
      await openPosition(alice, 1n * UNIT, 450_000_000n);
      const pos = await position(alice.account.address);
      assert.equal(pos.debt, 450_000_000n);
      assert.equal(await tokenBalance(cusdc, alice.account.address), 450_000_000n);
    });

    void it('turns a 75.1% LTV borrow into a branchless no-op without reverting', async function () {
      await openPosition(alice, 1n * UNIT, 0n);
      const hash = await borrow(alice, 450_600_000n);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      assert.equal(receipt.status, 'success');
      const pos = await position(alice.account.address);
      assert.equal(pos.debt, 0n);
      assert.equal(await tokenBalance(cusdc, alice.account.address), 0n);
    });

    void it('applies the 75% guard to cumulative debt', async function () {
      await openPosition(alice, 1n * UNIT, 400_000_000n);
      await borrow(alice, 50_000_000n); // exactly 75.0%
      assert.equal((await position(alice.account.address)).debt, 450_000_000n);
      await borrow(alice, 1n); // would exceed 75%
      assert.equal((await position(alice.account.address)).debt, 450_000_000n);
      assert.equal(await tokenBalance(cusdc, alice.account.address), 450_000_000n);
    });

    void it('does not create debt when the vault has no cUSDCMock liquidity', async function () {
      const empty = await viem.deployContract('OffBookVault', [cwbbb.address, cusdc.address, oracle.address]);
      await mintCollateral(alice, 1n * UNIT);
      await cwbbb.write.setOperator([empty.address, MAX_UINT48], { account: alice.account });
      let args = await encFor(empty.address, alice.account.address, 1n * UNIT);
      await empty.write.deposit([...args], { account: alice.account });
      args = await encFor(empty.address, alice.account.address, 100n * UNIT);
      await empty.write.borrow([...args], { account: alice.account });
      const [, d] = await empty.read.getPositionHandles([alice.account.address]);
      assert.equal(await decryptAs(d, empty.address, alice.account.address), 0n);
    });
  });

  // ---------------------------------------------------------------- F2
  void describe('F2 blind liquidation check', function () {
    void it('returns false for a healthy 70% LTV position and leaves it untouched', async function () {
      await openPosition(alice, 1n * UNIT, 420_000_000n);
      const { requestId, flagHandle } = await requestCheck(alice.account.address);
      assert.equal(await vault.read.pendingLiquidationCheck([alice.account.address]), true);

      const res = await publicFlag(flagHandle);
      assert.equal(res.clearValue, false);

      await vault.write.settleLiquidation(
        [alice.account.address, requestId, false, res.checkSignaturesArgs.decryptionProof],
        { account: keeper.account },
      );
      assert.equal(await vault.read.pendingLiquidationCheck([alice.account.address]), false);
      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 1n * UNIT);
      assert.equal(pos.debt, 420_000_000n);
    });

    void it('keeps a 75% LTV position healthy before any price drop', async function () {
      await openPosition(alice, 1n * UNIT, 450_000_000n);
      const { requestId, flagHandle } = await requestCheck(alice.account.address);
      const res = await publicFlag(flagHandle);
      assert.equal(res.clearValue, false);
      await vault.write.settleLiquidation([
        alice.account.address,
        requestId,
        false,
        res.checkSignaturesArgs.decryptionProof,
      ]);
    });

    void it('returns true after a -10% demo drop on a 75% LTV position and liquidates it', async function () {
      await openPosition(alice, 1n * UNIT, 450_000_000n);
      await oracle.write.dropPriceBps([1000], { account: bob.account }); // $540, LTV = 83.33%

      const { requestId, flagHandle, oraclePrice } = await requestCheck(alice.account.address);
      assert.equal(oraclePrice, 540_000_000n);
      const res = await publicFlag(flagHandle);
      assert.equal(res.clearValue, true);

      const liquidatorBefore = await tokenBalance(cwbbb, keeper.account.address);
      const hash = await vault.write.settleLiquidation(
        [alice.account.address, requestId, true, res.checkSignaturesArgs.decryptionProof],
        { account: keeper.account },
      );
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const liq = parseEventLogs({ abi: vault.abi, logs: receipt.logs, eventName: 'VaultLiquidated' });
      assert.equal(liq.length, 1);

      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 0n);
      assert.equal(pos.debt, 0n);
      assert.equal((await tokenBalance(cwbbb, keeper.account.address)) - liquidatorBefore, 1n * UNIT);
      assert.equal(await vault.read.pendingLiquidationCheck([alice.account.address]), false);
    });

    void it('returns true after a -25% demo drop on a 70% LTV position', async function () {
      await openPosition(alice, 1n * UNIT, 420_000_000n);
      await oracle.write.dropPriceBps([2500]); // $450, LTV = 93.33%
      const { flagHandle } = await requestCheck(alice.account.address);
      assert.equal((await publicFlag(flagHandle)).clearValue, true);
    });

    void it('keeps a 70% LTV position healthy after a -10% drop (77.78% < 80%)', async function () {
      await openPosition(alice, 1n * UNIT, 420_000_000n);
      await oracle.write.dropPriceBps([1000]);
      const { flagHandle } = await requestCheck(alice.account.address);
      assert.equal((await publicFlag(flagHandle)).clearValue, false);
    });

    void it('never liquidates an account with zero debt, even with zero collateral', async function () {
      const { flagHandle } = await requestCheck(bob.account.address);
      assert.equal((await publicFlag(flagHandle)).clearValue, false);
    });

    void it('treats exactly 80.00% LTV as healthy and 80% plus one unit as liquidatable', async function () {
      // 1 cWBNB * $600 * 80% = 480 USDC
      await openPosition(alice, 1n * UNIT, 450_000_000n);
      // raise debt to exactly 480 by... cannot exceed 75% borrow. Instead move price: 450 / price = 80% => price = 562.5
      await oracle.write.setPrice([562_500_000n]);
      let chk = await requestCheck(alice.account.address);
      let res = await publicFlag(chk.flagHandle);
      assert.equal(res.clearValue, false);
      await vault.write.settleLiquidation([
        alice.account.address,
        chk.requestId,
        false,
        res.checkSignaturesArgs.decryptionProof,
      ]);

      await oracle.write.setPrice([562_499_999n]);
      chk = await requestCheck(alice.account.address);
      res = await publicFlag(chk.flagHandle);
      assert.equal(res.clearValue, true);
    });
  });

  // ---------------------------------------------------------------- security
  void describe('Security: lock, proofs, replay', function () {
    void it('blocks checkLiquidation, deposit, borrow, repay and withdraw while a check is pending', async function () {
      await openPosition(alice, 1n * UNIT, 300_000_000n);
      await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });
      await requestCheck(alice.account.address);

      await assert.rejects(vault.write.checkLiquidation([alice.account.address], { account: bob.account }));
      await assert.rejects(deposit(alice, 1n));
      await assert.rejects(borrow(alice, 1n));
      await assert.rejects(repay(alice, 1n));
      await assert.rejects(withdraw(alice, 1n));

      // Other borrowers are not affected by alice's lock.
      await vault.write.checkLiquidation([bob.account.address], { account: keeper.account });
    });

    void it('rejects a forged cleartext that flips false to true', async function () {
      await openPosition(alice, 1n * UNIT, 300_000_000n);
      const { requestId, flagHandle } = await requestCheck(alice.account.address);
      const res = await publicFlag(flagHandle);
      assert.equal(res.clearValue, false);
      await assert.rejects(
        vault.write.settleLiquidation([
          alice.account.address,
          requestId,
          true,
          res.checkSignaturesArgs.decryptionProof,
        ]),
      );
      assert.equal(await vault.read.pendingLiquidationCheck([alice.account.address]), true);
    });

    void it('rejects a forged cleartext that flips true to false', async function () {
      await openPosition(alice, 1n * UNIT, 450_000_000n);
      await oracle.write.dropPriceBps([4000]);
      const { requestId, flagHandle } = await requestCheck(alice.account.address);
      const res = await publicFlag(flagHandle);
      assert.equal(res.clearValue, true);
      await assert.rejects(
        vault.write.settleLiquidation([
          alice.account.address,
          requestId,
          false,
          res.checkSignaturesArgs.decryptionProof,
        ]),
      );
    });

    void it('rejects a wrong request id and a settlement with no pending check', async function () {
      await openPosition(alice, 1n * UNIT, 300_000_000n);
      await assert.rejects(vault.write.settleLiquidation([alice.account.address, 1n, false, '0x']));
      const { requestId, flagHandle } = await requestCheck(alice.account.address);
      const res = await publicFlag(flagHandle);
      await assert.rejects(
        vault.write.settleLiquidation([
          alice.account.address,
          requestId + 1n,
          false,
          res.checkSignaturesArgs.decryptionProof,
        ]),
      );
      await vault.write.settleLiquidation([
        alice.account.address,
        requestId,
        false,
        res.checkSignaturesArgs.decryptionProof,
      ]);
    });

    void it('rejects replay of settleLiquidation with the same request id', async function () {
      await openPosition(alice, 1n * UNIT, 450_000_000n);
      await oracle.write.dropPriceBps([1000]);
      const { requestId, flagHandle } = await requestCheck(alice.account.address);
      const res = await publicFlag(flagHandle);
      await vault.write.settleLiquidation(
        [alice.account.address, requestId, true, res.checkSignaturesArgs.decryptionProof],
        { account: keeper.account },
      );
      await assert.rejects(
        vault.write.settleLiquidation(
          [alice.account.address, requestId, true, res.checkSignaturesArgs.decryptionProof],
          { account: bob.account },
        ),
      );
      // A new check gets a fresh request id, and the old proof cannot settle it.
      const next = await requestCheck(alice.account.address);
      assert.notEqual(next.requestId, requestId);
      await assert.rejects(
        vault.write.settleLiquidation([
          alice.account.address,
          requestId,
          true,
          res.checkSignaturesArgs.decryptionProof,
        ]),
      );
    });

    void it('does not make collateral or debt publicly decryptable', async function () {
      await openPosition(alice, 1n * UNIT, 300_000_000n);
      const pos = await position(alice.account.address);
      await assert.rejects(fhevm.helpers.decryptPublicUint64({ euint64: pos.cHandle }));
      await assert.rejects(fhevm.helpers.decryptPublicUint64({ euint64: pos.dHandle }));
    });
  });

  // ---------------------------------------------------------------- F3
  void describe('F3 confidential repay and withdraw', function () {
    beforeEach(async function () {
      await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });
    });

    void it('repays partially', async function () {
      await openPosition(alice, 1n * UNIT, 400_000_000n);
      await repay(alice, 150_000_000n);
      const pos = await position(alice.account.address);
      assert.equal(pos.debt, 250_000_000n);
      assert.equal(await tokenBalance(cusdc, alice.account.address), 250_000_000n);
    });

    void it('caps an over-repay at the outstanding debt via FHE.min', async function () {
      await openPosition(alice, 1n * UNIT, 400_000_000n);
      // Alice holds 400 USDC of borrowed funds plus 100 extra minted to her.
      await cusdc.write.mint([alice.account.address, 100n * UNIT], { account: alice.account });
      await repay(alice, 450_000_000n);
      const pos = await position(alice.account.address);
      assert.equal(pos.debt, 0n);
      assert.equal(await tokenBalance(cusdc, alice.account.address), 100n * UNIT);
    });

    void it('withdraws collateral safely after repayment', async function () {
      await openPosition(alice, 2n * UNIT, 400_000_000n);
      await withdraw(alice, 1n * UNIT); // remaining 1 cWBNB backs 400 USDC at 66.7%
      let pos = await position(alice.account.address);
      assert.equal(pos.collateral, 1n * UNIT);
      assert.equal(await tokenBalance(cwbbb, alice.account.address), 1n * UNIT);

      await repay(alice, 400_000_000n);
      await withdraw(alice, 1n * UNIT);
      pos = await position(alice.account.address);
      assert.equal(pos.collateral, 0n);
      assert.equal(await tokenBalance(cwbbb, alice.account.address), 2n * UNIT);
    });

    void it('turns an unsafe withdraw (LTV would exceed 75%) into a branchless no-op', async function () {
      await openPosition(alice, 2n * UNIT, 800_000_000n); // 800 / 1200 = 66.7%
      const hash = await withdraw(alice, 1n * UNIT); // remaining 1 cWBNB -> 133% LTV
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      assert.equal(receipt.status, 'success');
      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 2n * UNIT);
      assert.equal(await tokenBalance(cwbbb, alice.account.address), 0n);
    });

    void it('turns a withdraw larger than the collateral into a branchless no-op', async function () {
      await openPosition(alice, 1n * UNIT, 0n);
      const hash = await withdraw(alice, 2n * UNIT);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      assert.equal(receipt.status, 'success');
      assert.equal((await position(alice.account.address)).collateral, 1n * UNIT);
    });

    void it('allows a withdraw that lands exactly at 75.0% LTV and refuses one unit more', async function () {
      // 2 cWBNB, debt 450 USDC. Withdrawing 1 leaves 1 cWBNB => exactly 75.0%.
      await openPosition(alice, 2n * UNIT, 450_000_000n);
      await withdraw(alice, 1n * UNIT);
      assert.equal((await position(alice.account.address)).collateral, 1n * UNIT);

      await openPosition(bob, 2n * UNIT, 450_000_001n);
      await withdraw(bob, 1n * UNIT);
      assert.equal((await position(bob.account.address)).collateral, 2n * UNIT);
    });

    void it('handles zero-amount deposit, borrow, repay, and withdraw cleanly as no-ops', async function () {
      await openPosition(alice, 2n * UNIT, 400_000_000n);
      await deposit(alice, 0n);
      await borrow(alice, 0n);
      await repay(alice, 0n);
      await withdraw(alice, 0n);
      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 2n * UNIT);
      assert.equal(pos.debt, 400_000_000n);
    });

    void it('keeps pending liquidation check price snapshot consistent even if oracle moves before settlement', async function () {
      // Open at 75% LTV ($600 -> 1 cWBNB, $450 debt). Start check at $600 (healthy).
      await openPosition(alice, 1n * UNIT, 450_000_000n);
      await vault.write.checkLiquidation([alice.account.address], { account: keeper.account });
      const reqId = await vault.read.pendingRequestId([alice.account.address]);
      const flagHandle = await vault.read.pendingLiquidationFlag([alice.account.address]);
      // Oracle crashes AFTER check was requested, before settlement
      await oracle.write.dropPriceBps([2500], { account: keeper.account });
      const res = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: flagHandle });
      await vault.write.settleLiquidation(
        [alice.account.address, reqId, false, res.checkSignaturesArgs.decryptionProof],
        { account: keeper.account },
      );
      assert.equal(await vault.read.pendingLiquidationCheck([alice.account.address]), false);
      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 1n * UNIT);
      assert.equal(pos.debt, 450_000_000n);
    });
  });

  void describe('Boundary guards, repay approvals and multi-user isolation', function () {
    void it('rejects zero address, zero amount and over-cap calls on CWBNB.faucetMint', async function () {
      const zeroAddr = '0x0000000000000000000000000000000000000000' as const;
      await assert.rejects(cwbbb.write.faucetMint([zeroAddr, 1n * UNIT], { account: alice.account }));
      await assert.rejects(cwbbb.write.faucetMint([alice.account.address, 0n], { account: alice.account }));
      const maxMint = await cwbbb.read.MAX_FAUCET_MINT();
      await assert.rejects(
        cwbbb.write.faucetMint([alice.account.address, maxMint + 1n], { account: alice.account }),
      );
    });

    void it('enforces TestnetDemoOracle bounds and floors dropPriceBps at 1', async function () {
      await assert.rejects(oracle.write.dropPriceBps([0], { account: alice.account }));
      await assert.rejects(oracle.write.dropPriceBps([10_000], { account: alice.account }));
      await assert.rejects(oracle.write.setPrice([0n], { account: alice.account }));
      const maxPrice = await oracle.read.MAX_PRICE();
      await assert.rejects(oracle.write.setPrice([maxPrice + 1n], { account: alice.account }));

      // Set price to 1 and drop by 50%: must floor at 1, never reach 0.
      await oracle.write.setPrice([1n], { account: alice.account });
      await oracle.write.dropPriceBps([5000], { account: alice.account });
      assert.equal(await oracle.read.currentPrice(), 1n);
    });

    void it('evaluates checkLiquidation(address(0)) as healthy and rejects unmatched settleLiquidation', async function () {
      const zeroAddr = '0x0000000000000000000000000000000000000000' as const;
      // Rejects settlement when no check is pending for address(0)
      await assert.rejects(
        vault.write.settleLiquidation([zeroAddr, 1n, false, '0x'], { account: keeper.account }),
      );
      // Deployed vault has no zero-address revert on checkLiquidation; verify it safely evaluates healthy (0 debt)
      await vault.write.checkLiquidation([zeroAddr], { account: keeper.account });
      const reqId = await vault.read.pendingRequestId([zeroAddr]);
      const flag = await vault.read.pendingLiquidationFlag([zeroAddr]);
      const res = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: flag });
      await vault.write.settleLiquidation([zeroAddr, reqId, false, res.checkSignaturesArgs.decryptionProof], {
        account: keeper.account,
      });
      assert.equal(await vault.read.pendingLiquidationCheck([zeroAddr]), false);
    });

    void it('requires operator approval on cUSDC before repay', async function () {
      await openPosition(alice, 1n * UNIT, 200_000_000n);
      // Without setOperator on cUSDC, repay reverts with ERC7984UnauthorizedSpender
      await assert.rejects(repay(alice, 50_000_000n));
    });

    void it('leaves debt unchanged when repay caller has zero cUSDC balance (branchless no-op)', async function () {
      await openPosition(alice, 1n * UNIT, 200_000_000n);
      await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });
      // Transfer all borrowed cUSDC away to bob so alice has 0 cUSDC balance
      const [encHandle, encProof] = await encFor(cusdc.address, alice.account.address, 200_000_000n);
      await cusdc.write.confidentialTransfer([bob.account.address, encHandle, encProof], {
        account: alice.account,
      });
      await repay(alice, 100_000_000n);
      const pos = await position(alice.account.address);
      assert.equal(pos.debt, 200_000_000n);
    });

    void it('isolates concurrent multi-user positions and closes cleanly back to zero', async function () {
      await openPosition(alice, 2n * UNIT, 400_000_000n);
      await openPosition(bob, 1n * UNIT, 150_000_000n);
      await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });

      // Alice repays in full and withdraws everything; Bob must remain untouched.
      await repay(alice, 400_000_000n);
      await withdraw(alice, 2n * UNIT);

      const posAlice = await position(alice.account.address);
      const posBob = await position(bob.account.address);
      assert.equal(posAlice.collateral, 0n);
      assert.equal(posAlice.debt, 0n);
      assert.equal(posBob.collateral, 1n * UNIT);
      assert.equal(posBob.debt, 150_000_000n);
    });

    void it('handles 1-unit dust deposit, borrow, repay, and withdraw cleanly', async function () {
      // At $600 BNB, 1 raw unit (1e-6 cWBNB) has value $0.0006 -> max borrow at 75% LTV is 450 raw units of cUSDC.
      await cwbbb.write.faucetMint([alice.account.address, 10n], { account: alice.account });
      await cwbbb.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });
      await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });

      await deposit(alice, 1n);
      await borrow(alice, 1n);
      let pos = await position(alice.account.address);
      assert.equal(pos.collateral, 1n);
      assert.equal(pos.debt, 1n);

      // Borrowing 450 more (total 451 > 450 max) must be a branchless no-op
      await borrow(alice, 450n);
      pos = await position(alice.account.address);
      assert.equal(pos.debt, 1n);

      await repay(alice, 1n);
      await withdraw(alice, 1n);
      pos = await position(alice.account.address);
      assert.equal(pos.collateral, 0n);
      assert.equal(pos.debt, 0n);
    });

    void it('blocks borrow and withdraw during an oracle drop and restores them when oracle recovers', async function () {
      // 1 cWBNB ($600), 420 cUSDC debt (70% LTV)
      await openPosition(alice, 1n * UNIT, 420_000_000n);

      // Drop oracle -25% -> $450 (LTV becomes 93.33% > 75% max)
      await oracle.write.dropPriceBps([2500], { account: keeper.account });
      await borrow(alice, 10_000_000n);
      await withdraw(alice, 100_000n);
      let pos = await position(alice.account.address);
      assert.equal(pos.collateral, 1n * UNIT);
      assert.equal(pos.debt, 420_000_000n);

      // Recover oracle back to $600 -> LTV is 70% again, so borrowing +20 cUSDC (73.3%) works and checkLiquidation is healthy
      await oracle.write.resetPrice({ account: keeper.account });
      await borrow(alice, 20_000_000n);
      pos = await position(alice.account.address);
      assert.equal(pos.debt, 440_000_000n);

      await vault.write.checkLiquidation([alice.account.address], { account: keeper.account });
      const reqId = await vault.read.pendingRequestId([alice.account.address]);
      const flag = await vault.read.pendingLiquidationFlag([alice.account.address]);
      const res = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: flag });
      await vault.write.settleLiquidation([alice.account.address, reqId, false, res.checkSignaturesArgs.decryptionProof], {
        account: keeper.account,
      });
      assert.equal(await vault.read.pendingLiquidationCheck([alice.account.address]), false);
    });

    void it('restores withdraw ability under a lower oracle price after partial repay', async function () {
      // 1 cWBNB ($600), 360 cUSDC debt (60% LTV)
      await openPosition(alice, 1n * UNIT, 360_000_000n);
      await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });

      // Drop oracle -25% -> $450 (LTV becomes 80.0% > 75% max); withdraw must be a branchless no-op
      await oracle.write.dropPriceBps([2500], { account: keeper.account });
      await withdraw(alice, 100_000n);
      let pos = await position(alice.account.address);
      assert.equal(pos.collateral, 1n * UNIT);

      // Repay 120 cUSDC -> debt = 240, LTV = 240 / 450 = 53.33% < 75%; withdrawing 0.2 cWBNB leaves 0.8 * $450 = $360 (LTV 66.67% <= 75%)
      await repay(alice, 120_000_000n);
      await withdraw(alice, 200_000n);
      pos = await position(alice.account.address);
      assert.equal(pos.debt, 240_000_000n);
      assert.equal(pos.collateral, 800_000n);
    });

    void it('rejects deposit and repay when operator approval is expired and restores after re-approval', async function () {
      await openPosition(alice, 1n * UNIT, 100_000_000n);
      await cwbbb.write.faucetMint([alice.account.address, 1n * UNIT], { account: alice.account });

      // Set expired operator timestamp (1 second after epoch)
      await cwbbb.write.setOperator([vault.address, 1], { account: alice.account });
      await cusdc.write.setOperator([vault.address, 1], { account: alice.account });

      await assert.rejects(deposit(alice, 500_000n));
      await assert.rejects(repay(alice, 50_000_000n));

      // Re-approve operators -> deposit and repay succeed
      await cwbbb.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });
      await cusdc.write.setOperator([vault.address, MAX_UINT48], { account: alice.account });
      await deposit(alice, 500_000n);
      await repay(alice, 50_000_000n);
      const pos = await position(alice.account.address);
      assert.equal(pos.collateral, 1_500_000n);
      assert.equal(pos.debt, 50_000_000n);
    });

    void it('releases lock after healthy settlement so borrower can borrow more and later be liquidated on a crash', async function () {
      await openPosition(alice, 1n * UNIT, 400_000_000n);

      // First check at $600 -> healthy (66.67%)
      await vault.write.checkLiquidation([alice.account.address], { account: keeper.account });
      const req1 = await vault.read.pendingRequestId([alice.account.address]);
      const flag1 = await vault.read.pendingLiquidationFlag([alice.account.address]);
      const res1 = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: flag1 });
      await vault.write.settleLiquidation([alice.account.address, req1, false, res1.checkSignaturesArgs.decryptionProof], {
        account: keeper.account,
      });

      // Lock released: borrower can immediately borrow another 40 cUSDC (total 440 -> 73.33% LTV)
      await borrow(alice, 40_000_000n);
      let pos = await position(alice.account.address);
      assert.equal(pos.debt, 440_000_000n);

      // Crash -25% ($450 -> LTV 97.78% > 80%): second check liquidates cleanly
      await oracle.write.dropPriceBps([2500], { account: keeper.account });
      await vault.write.checkLiquidation([alice.account.address], { account: keeper.account });
      const req2 = await vault.read.pendingRequestId([alice.account.address]);
      const flag2 = await vault.read.pendingLiquidationFlag([alice.account.address]);
      const res2 = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: flag2 });
      await vault.write.settleLiquidation([alice.account.address, req2, true, res2.checkSignaturesArgs.decryptionProof], {
        account: keeper.account,
      });
      pos = await position(alice.account.address);
      assert.equal(pos.collateral, 0n);
      assert.equal(pos.debt, 0n);
    });

  });

  void it('uses the deployer account only as a label', function () {
    assert.ok(deployer.account.address);
  });
});
