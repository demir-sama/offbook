// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title CWBNB
/// @notice Mintable ERC-7984 confidential test collateral ("Confidential WBNB (test)", symbol cWBNB) for OffBook on
///         BNB Smart Chain testnet. 6 decimals, matching cUSDCMock, so vault math stays in integer token units.
/// @dev TESTNET ONLY. `faucetMint` is an open faucet so any judge can mint test cWBNB in one click. It is capped per
///      call at MAX_FAUCET_MINT. Never deploy an open-mint token as real collateral on mainnet.
///
///      Moving tokens into the vault (ERC-7984, OpenZeppelin confidential-contracts 0.5.3):
///      1. The holder calls `setOperator(vault, until)` where `until` is a Unix timestamp (uint48).
///      2. The vault calls `confidentialTransferFrom(holder, vault, amount)` with an `euint64` handle it is allowed
///         to use (granted with `FHE.allowTransient(amount, token)`).
///      Transfers never revert on insufficient balance: they move an encrypted zero and return the amount moved.
contract CWBNB is ERC7984, ZamaBscConfig {
    /// @notice Maximum amount minted per faucet call: 1,000 cWBNB (6 decimals).
    uint64 public constant MAX_FAUCET_MINT = 1_000_000_000;

    error FaucetAmountZero();
    error FaucetAmountTooLarge(uint64 amount, uint64 max);
    error FaucetInvalidReceiver(address to);

    event FaucetMint(address indexed to, address indexed caller);

    constructor() ERC7984("Confidential WBNB (test)", "cWBNB", "") {}

    /// @notice Mint `amount` test cWBNB (6 decimals) to `to`. Open to anyone on testnet.
    /// @param to Recipient of the minted tokens.
    /// @param amount Amount in 6-decimal units, 0 < amount <= MAX_FAUCET_MINT.
    /// @return minted The minted amount handle (allowed to this contract and to `to`).
    function faucetMint(address to, uint64 amount) external returns (euint64 minted) {
        if (to == address(0)) revert FaucetInvalidReceiver(to);
        if (amount == 0) revert FaucetAmountZero();
        if (amount > MAX_FAUCET_MINT) revert FaucetAmountTooLarge(amount, MAX_FAUCET_MINT);

        minted = _mint(to, FHE.asEuint64(amount));
        // _mint already allows this contract and `to` on the recipient balance; keep the returned
        // transferred-amount handle readable by the recipient as well.
        FHE.allow(minted, to);
        emit FaucetMint(to, msg.sender);
    }
}
