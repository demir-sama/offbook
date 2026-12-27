// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title MockCUSDC
/// @notice LOCAL TEST ONLY stand-in for the live BSC testnet cUSDCMock ERC-7984 wrapper
///         (0xbD875FBC6048461f703691793049Da082CeF9e78). 6 decimals, open mint.
contract MockCUSDC is ERC7984, ZamaBscConfig {
    constructor() ERC7984("Confidential USDC (Mock)", "cUSDCMock", "") {}

    function mint(address to, uint64 amount) external returns (euint64 minted) {
        minted = _mint(to, FHE.asEuint64(amount));
        FHE.allow(minted, to);
    }
}
