// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title CWBNBSmoke
/// @notice Day 1 smoke test: an ERC-7984 confidential token built on OpenZeppelin Confidential
///         Contracts 0.5.3 against the @ fhevm/solidity 0.14.9 library, configured for BNB Smart Chain (56 / 97).
///         Day 2 turns this into the real mintable test cWBNB collateral token.
/// @dev Test faucet only. Anyone can mint a fixed encrypted amount to themselves.
contract CWBNBSmoke is ERC7984, ZamaBscConfig {
    uint64 public constant FAUCET_AMOUNT = 10_000e6;

    constructor() ERC7984("Confidential WBNB (test)", "cWBNB", "") {}

    function faucet() external returns (euint64 minted) {
        minted = _mint(msg.sender, FHE.asEuint64(FAUCET_AMOUNT));
        FHE.allowThis(minted);
        FHE.allow(minted, msg.sender);
    }
}
