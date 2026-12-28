/**
 * Deploy OffBook to BNB Smart Chain Testnet (chain id 97).
 *
 * Usage (from contracts/):
 *   BSC_TESTNET_PRIVATE_KEY=0x... npx hardhat run scripts/deploy-bsc-testnet.ts --network bscTestnet
 *
 * Optional environment variables:
 *   BSC_TESTNET_RPC_URL          RPC override (default https://bsc-testnet-rpc.publicnode.com)
 *   OFFBOOK_FUND_USDC            USDCMock amount (6 decimals) to mint, wrap and supply as vault liquidity.
 *                                Default 10000000000 = 10,000 USDC. Set to 0 to skip funding.
 *   OFFBOOK_REDEPLOY=1           Deploy fresh CWBNB, TestnetDemoOracle and OffBookVault even if a previous
 *                                deployment record exists.
 *
 * Idempotent: existing deployments recorded in deployments/bscTestnet.json are reused when the address still
 * has code and (for the vault) points at the recorded tokens and oracle. Funding only tops the vault up.
 *
 * The private key is read from the environment by hardhat.config.ts and is never printed or written.
 */
import { network } from 'hardhat';
import { formatUnits, getAddress, parseAbi, zeroAddress, type Abi, type Address, type Hex } from 'viem';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Live Zama contracts on BSC testnet (verified Day 1 against the Zama protocol registry).
const CUSDC_MOCK: Address = '0xbD875FBC6048461f703691793049Da082CeF9e78';
const USDC_MOCK: Address = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC';
const EXPECTED_CHAIN_ID = 97;
const MAX_UINT48 = 281_474_976_710_655;
const DEFAULT_FUND = 10_000_000_000n; // 10,000 USDC (6 decimals)

const erc20Abi = parseAbi([
  'function mint(address to, uint256 amount)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
]);

// cUSDCMock is an ERC-7984 ERC-20 wrapper. wrap(address,uint256) pulls USDCMock via transferFrom.
const wrapperAbi = parseAbi([
  'function wrap(address to, uint256 amount) returns (bytes32)',
  'function underlying() view returns (address)',
  'function rate() view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
]);

type DeploymentRecord = {
  network: string;
  chainId: number;
  updatedAt: string;
  deployer: Address;
  contracts: {
    CWBNB: Address;
    TestnetDemoOracle: Address;
    OffBookVault: Address;
    cUSDCMock: Address;
    USDCMock: Address;
  };
  params: {
    maxLtvBps: number;
    liquidationLtvBps: number;
    tokenDecimals: number;
    initialOraclePrice: string;
  };
  liquidity: {
    fundedByDeployer: boolean;
    note: string;
  };
  explorer: Record<string, string>;
  transactions: Record<string, Hex>;
};

const outDir = path.resolve('deployments');
const recordPath = path.join(outDir, 'bscTestnet.json');
const abiDir = path.join(outDir, 'abi');

async function readRecord(): Promise<DeploymentRecord | undefined> {
  try {
    return JSON.parse(await readFile(recordPath, 'utf8')) as DeploymentRecord;
  } catch {
    return undefined;
  }
}

async function main() {
  const connection = await network.create();
  const { viem } = connection;
  const publicClient = await viem.getPublicClient();
  const chainId = await publicClient.getChainId();
  if (chainId !== EXPECTED_CHAIN_ID) {
    throw new Error(`Expected BSC testnet chain id ${EXPECTED_CHAIN_ID}, got ${chainId}. Pass --network bscTestnet.`);
  }

  const wallets = await viem.getWalletClients();
  if (wallets.length === 0) {
    throw new Error('No deployer account. Set BSC_TESTNET_PRIVATE_KEY in the environment (testnet-only key).');
  }
  const deployer = wallets[0];
  const me = deployer.account.address;
  const balance = await publicClient.getBalance({ address: me });
  console.log(`Deployer ${me} balance ${formatUnits(balance, 18)} tBNB`);
  if (balance === 0n) throw new Error('Deployer has 0 tBNB. Fund it from a BSC testnet faucet first.');

  // Sanity-check the live debt token before deploying anything against it.
  const underlying = await publicClient.readContract({
    address: CUSDC_MOCK,
    abi: wrapperAbi,
    functionName: 'underlying',
  });
  const rate = await publicClient.readContract({ address: CUSDC_MOCK, abi: wrapperAbi, functionName: 'rate' });
  const cDecimals = await publicClient.readContract({ address: CUSDC_MOCK, abi: wrapperAbi, functionName: 'decimals' });
  if (getAddress(underlying) !== getAddress(USDC_MOCK))
    throw new Error(`Unexpected cUSDCMock underlying ${underlying}`);
  if (cDecimals !== 6) throw new Error(`Unexpected cUSDCMock decimals ${cDecimals}`);
  console.log(`cUSDCMock ${CUSDC_MOCK} underlying ${underlying} rate ${rate} decimals ${cDecimals}`);

  const redeploy = process.env.OFFBOOK_REDEPLOY === '1';
  const previous = redeploy ? undefined : await readRecord();
  const txs: Record<string, Hex> = { ...(previous?.transactions ?? {}) };

  const hasCode = async (address: Address | undefined) => {
    if (!address || address === zeroAddress) return false;
    const code = await publicClient.getCode({ address });
    return code !== undefined && code !== '0x';
  };

  // ---- CWBNB
  let cwbbb;
  if (await hasCode(previous?.contracts.CWBNB)) {
    cwbbb = await viem.getContractAt('CWBNB', previous!.contracts.CWBNB);
    console.log(`Reusing CWBNB ${cwbbb.address}`);
  } else {
    cwbbb = await viem.deployContract('CWBNB');
    console.log(`Deployed CWBNB ${cwbbb.address}`);
  }

  // ---- TestnetDemoOracle ($600.00)
  let oracle;
  if (await hasCode(previous?.contracts.TestnetDemoOracle)) {
    oracle = await viem.getContractAt('TestnetDemoOracle', previous!.contracts.TestnetDemoOracle);
    console.log(`Reusing TestnetDemoOracle ${oracle.address}`);
  } else {
    oracle = await viem.deployContract('TestnetDemoOracle');
    console.log(`Deployed TestnetDemoOracle ${oracle.address}`);
  }

  // ---- OffBookVault
  let vault;
  let vaultReused = false;
  if (await hasCode(previous?.contracts.OffBookVault)) {
    const candidate = await viem.getContractAt('OffBookVault', previous!.contracts.OffBookVault);
    const [c, d, o] = await Promise.all([
      candidate.read.collateralToken(),
      candidate.read.debtToken(),
      candidate.read.oracle(),
    ]);
    if (
      getAddress(c) === getAddress(cwbbb.address) &&
      getAddress(d) === getAddress(CUSDC_MOCK) &&
      getAddress(o) === getAddress(oracle.address)
    ) {
      vault = candidate;
      vaultReused = true;
      console.log(`Reusing OffBookVault ${vault.address}`);
    }
  }
  if (!vault) {
    vault = await viem.deployContract('OffBookVault', [cwbbb.address, CUSDC_MOCK, oracle.address]);
    console.log(`Deployed OffBookVault ${vault.address}`);
  }

  // ---- Liquidity: mint USDCMock -> approve -> wrap into cUSDCMock -> operator -> fundLiquidity
  const fundAmount = process.env.OFFBOOK_FUND_USDC !== undefined ? BigInt(process.env.OFFBOOK_FUND_USDC) : DEFAULT_FUND;
  let funded = false;
  const vaultCusdcHandle = await publicClient.readContract({
    address: CUSDC_MOCK,
    abi: wrapperAbi,
    functionName: 'confidentialBalanceOf',
    args: [vault.address],
  });
  const vaultAlreadyFunded = vaultReused && vaultCusdcHandle !== `0x${'0'.repeat(64)}`;

  if (fundAmount > 0n && !vaultAlreadyFunded) {
    const wait = (hash: Hex) => publicClient.waitForTransactionReceipt({ hash });

    // Resume support: if a previous run already wrapped the liquidity (e.g. it failed at encryption),
    // the deployer holds cUSDCMock and no USDCMock, so skip mint/approve/wrap instead of minting again.
    const deployerCusdc = await publicClient.readContract({
      address: CUSDC_MOCK,
      abi: wrapperAbi,
      functionName: 'confidentialBalanceOf',
      args: [me],
    });
    const deployerUsdc = await publicClient.readContract({
      address: USDC_MOCK,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [me],
    });
    const alreadyWrapped =
      previous?.transactions.wrapToCUSDCMock !== undefined &&
      deployerCusdc !== `0x${'0'.repeat(64)}` &&
      deployerUsdc < fundAmount;

    if (alreadyWrapped) {
      console.log('Deployer already holds wrapped cUSDCMock from a previous run; skipping mint/approve/wrap.');
    } else {
      txs.mintUSDCMock = await deployer.writeContract({
        address: USDC_MOCK,
        abi: erc20Abi,
        functionName: 'mint',
        args: [me, fundAmount],
      });
      await wait(txs.mintUSDCMock);

      txs.approveUSDCMock = await deployer.writeContract({
        address: USDC_MOCK,
        abi: erc20Abi,
        functionName: 'approve',
        args: [CUSDC_MOCK, fundAmount],
      });
      await wait(txs.approveUSDCMock);

      txs.wrapToCUSDCMock = await deployer.writeContract({
        address: CUSDC_MOCK,
        abi: wrapperAbi,
        functionName: 'wrap',
        args: [me, fundAmount],
      });
      await wait(txs.wrapToCUSDCMock);
    }

    const isOp = await publicClient.readContract({
      address: CUSDC_MOCK,
      abi: wrapperAbi,
      functionName: 'isOperator',
      args: [me, vault.address],
    });
    if (!isOp) {
      txs.setOperatorVault = await deployer.writeContract({
        address: CUSDC_MOCK,
        abi: wrapperAbi,
        functionName: 'setOperator',
        args: [vault.address, MAX_UINT48],
      });
      await wait(txs.setOperatorVault);
    }

    // Encrypt the liquidity amount for the vault. On a public network the Hardhat plugin helpers are local-only,
    // so use the Zama SDK node relayer.
    const { encryptUint64ForBscTestnet } = await import('./lib/zama-node-client.js');
    const encrypted = await encryptUint64ForBscTestnet({
      publicClient,
      contractAddress: vault.address,
      userAddress: me,
      value: fundAmount,
    });

    txs.fundLiquidity = await vault.write.fundLiquidity([encrypted.handle, encrypted.inputProof]);
    await wait(txs.fundLiquidity);
    funded = true;
    console.log(`Funded vault with ${formatUnits(fundAmount, 6)} cUSDCMock`);
  } else if (vaultAlreadyFunded) {
    funded = true;
    console.log('Vault already holds cUSDCMock liquidity; skipping funding.');
  } else {
    console.log('OFFBOOK_FUND_USDC=0: vault liquidity not funded. Borrowing pays out 0 until liquidity is supplied.');
  }

  // ---- Write deployment record and ABI exports for web/
  const explorer = (a: Address) => `https://testnet.bscscan.com/address/${a}`;
  const record: DeploymentRecord = {
    network: 'bscTestnet',
    chainId,
    updatedAt: new Date().toISOString(),
    deployer: me,
    contracts: {
      CWBNB: getAddress(cwbbb.address),
      TestnetDemoOracle: getAddress(oracle.address),
      OffBookVault: getAddress(vault.address),
      cUSDCMock: CUSDC_MOCK,
      USDCMock: USDC_MOCK,
    },
    params: {
      maxLtvBps: 7500,
      liquidationLtvBps: 8000,
      tokenDecimals: 6,
      initialOraclePrice: '600000000',
    },
    liquidity: {
      fundedByDeployer: funded,
      note: 'Vault borrows pay cUSDCMock from vault liquidity. Fund with USDCMock mint -> approve cUSDCMock -> wrap(deployer, amount) -> cUSDCMock.setOperator(vault, until) -> vault.fundLiquidity(encAmount, proof).',
    },
    explorer: {
      CWBNB: explorer(cwbbb.address),
      TestnetDemoOracle: explorer(oracle.address),
      OffBookVault: explorer(vault.address),
      cUSDCMock: explorer(CUSDC_MOCK),
      USDCMock: explorer(USDC_MOCK),
    },
    transactions: txs,
  };

  await mkdir(abiDir, { recursive: true });
  await writeFile(recordPath, JSON.stringify(record, null, 2) + '\n');

  const artifacts: Record<string, string> = {
    CWBNB: 'CWBNB',
    TestnetDemoOracle: 'TestnetDemoOracle',
    OffBookVault: 'OffBookVault',
  };
  const abis: Record<string, Abi> = {};
  for (const [name, artifactName] of Object.entries(artifacts)) {
    const artifact = await import(`../artifacts/contracts/${artifactName}.sol/${artifactName}.json`, {
      with: { type: 'json' },
    });
    abis[name] = artifact.default.abi as Abi;
    await writeFile(path.join(abiDir, `${name}.json`), JSON.stringify(artifact.default.abi, null, 2) + '\n');
  }
  await writeFile(
    path.join(outDir, 'bscTestnet.abi.json'),
    JSON.stringify({ ...record.contracts, abi: abis }, null, 2) + '\n',
  );

  console.log(`Wrote ${recordPath} and ABI exports in ${abiDir}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
