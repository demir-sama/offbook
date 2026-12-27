// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title MockBadDecimalsToken
/// @notice LOCAL TEST ONLY ERC-7984 with 18 decimals, used to test the vault constructor check.
contract MockBadDecimalsToken is ERC7984, ZamaBscConfig {
    constructor() ERC7984("Bad Decimals", "BAD", "") {}

    function decimals() public pure override returns (uint8) {
        return 18;
    }
}
