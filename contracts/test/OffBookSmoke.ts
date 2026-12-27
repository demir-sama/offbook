import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';

// Day 1 smoke tests on the local FHEVM cleartext mock (chain 31337).
void describe('OffBook Day 1 smoke', async function () {
  const { fhevm, viem } = await network.create();
  const [alice, bob] = await viem.getWalletClients();

  void it('compiles and mints an ERC-7984 cWBNB balance the holder can decrypt', async function () {
    const token = await viem.deployContract('CWBNBSmoke');
    assert.equal(await token.read.symbol(), 'cWBNB');
    assert.equal(await token.read.decimals(), 6);

    await token.write.faucet({ account: alice.account });
    const handle = await token.read.confidentialBalanceOf([alice.account.address]);
    const clear = await fhevm.helpers.decryptUint64({
      euint64: handle,
      contractAddress: token.address,
      userAddress: alice.account.address,
    });
    assert.equal(clear, 10_000_000_000n);
  });

  void it('does not let a second wallet decrypt the holder balance', async function () {
    const token = await viem.deployContract('CWBNBSmoke');
    await token.write.faucet({ account: alice.account });
    const handle = await token.read.confidentialBalanceOf([alice.account.address]);
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: handle,
        contractAddress: token.address,
        userAddress: bob.account.address,
      }),
    );
  });

  void it('reveals only a boolean through public decryption and verifies the KMS proof on-chain', async function () {
    const smoke = await viem.deployContract('PublicDecryptSmoke');
    const enc = await fhevm.helpers.encryptUint64({
      value: 90n,
      contractAddress: smoke.address,
      userAddress: alice.account.address,
    });
    await smoke.write.setValue([enc.externalEuint64, enc.inputProof], { account: alice.account });

    // Healthy: value 90 is not below threshold 80 -> false.
    await smoke.write.request([80n], { account: bob.account });
    let id = await smoke.read.requestId();
    let handle = await smoke.read.breachedHandle();
    let res = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: handle });
    assert.equal(res.clearValue, false);
    await smoke.write.settle([id, res.clearValue, res.checkSignaturesArgs.decryptionProof], { account: bob.account });
    assert.equal(await smoke.read.lastResult(), false);
    assert.equal(await smoke.read.pending(), false);

    // Breached: value 90 is below threshold 100 -> true.
    await smoke.write.request([100n], { account: bob.account });
    id = await smoke.read.requestId();
    handle = await smoke.read.breachedHandle();
    res = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: handle });
    assert.equal(res.clearValue, true);

    // A forged cleartext must be rejected by FHE.checkSignatures.
    await assert.rejects(
      smoke.write.settle([id, false, res.checkSignaturesArgs.decryptionProof], { account: bob.account }),
    );

    await smoke.write.settle([id, true, res.checkSignaturesArgs.decryptionProof], { account: bob.account });
    assert.equal(await smoke.read.lastResult(), true);

    // Replay of a settled request must be rejected.
    await assert.rejects(smoke.write.settle([id, true, res.checkSignaturesArgs.decryptionProof], { account: bob.account }));
  });
});
