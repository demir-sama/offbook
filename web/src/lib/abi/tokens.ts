import { parseAbi } from "viem";

/** Zama cUSDCMock: ERC-7984 wrapper over USDCMock on BSC testnet (6 decimals, rate 1). */
export const cUSDCMockAbi = parseAbi([
  "function wrap(address to, uint256 amount) returns (bytes32)",
  "function underlying() view returns (address)",
  "function rate() view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function setOperator(address operator, uint48 until)",
  "function isOperator(address holder, address spender) view returns (bool)",
  "event OperatorSet(address indexed holder, address indexed operator, uint48 until)",
  "event ConfidentialTransfer(address indexed from, address indexed to, bytes32 indexed amount)",
]);

/** USDCMock underlying ERC-20 (6 decimals) with a public mint. */
export const usdcMockAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
  "function decimals() view returns (uint8)",
]);
