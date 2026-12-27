// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

/// @title IPriceOracle
/// @notice Minimal BNB/USD price source for OffBookVault. A production deployment swaps in an adapter that reads
///         Chainlink or Pyth and normalizes the answer to `decimals()` decimals.
interface IPriceOracle {
    /// @notice Current price of one whole collateral token in USD.
    /// @return price Price scaled by 10 ** decimals().
    /// @return priceDecimals Number of decimals of `price`.
    function getPrice() external view returns (uint64 price, uint8 priceDecimals);
}
