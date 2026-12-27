// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IPriceOracle} from "./interfaces/IPriceOracle.sol";

/// @title TestnetDemoOracle
/// @notice TESTNET DEMO ONLY. Manually controlled BNB/USD price so a hackathon demo can show liquidation.
///         NEVER use this oracle on mainnet: anyone can change the price. For mainnet, deploy an IPriceOracle
///         adapter backed by Chainlink or Pyth and point the vault at it.
/// @dev Demo controls (`dropPriceBps`, `setPrice`, `resetPrice`) are intentionally permissionless so judges can
///      click -10%, -25%, -40% and Reset without the deployer wallet. This is testnet demo behavior only.
///      Price uses 6 decimals: $600.00 = 600_000_000.
contract TestnetDemoOracle is IPriceOracle {
    /// @notice Price decimals.
    uint8 public constant PRICE_DECIMALS = 6;
    /// @notice Default price: $600.00.
    uint64 public constant DEFAULT_PRICE = 600_000_000;
    /// @notice Upper bound accepted by `setPrice`: $1,000,000.00. Keeps vault euint128 math overflow-free.
    uint64 public constant MAX_PRICE = 1_000_000_000_000;

    uint64 private _price;

    event DemoPriceUpdated(uint64 oldPrice, uint64 newPrice, address triggeredBy);

    error InvalidPrice(uint64 price);
    error InvalidDropBps(uint16 bps);

    constructor() {
        _price = DEFAULT_PRICE;
        emit DemoPriceUpdated(0, DEFAULT_PRICE, msg.sender);
    }

    /// @inheritdoc IPriceOracle
    function getPrice() external view returns (uint64 price, uint8 priceDecimals) {
        return (_price, PRICE_DECIMALS);
    }

    /// @notice Current demo price (6 decimals).
    function currentPrice() external view returns (uint64) {
        return _price;
    }

    /// @notice TESTNET DEMO: reduce the current price by `bps` basis points (1000 = -10%, 2500 = -25%, 4000 = -40%).
    ///         The result is floored at 1 so the price never reaches zero.
    function dropPriceBps(uint16 bps) external {
        if (bps == 0 || bps >= 10_000) revert InvalidDropBps(bps);
        uint64 oldPrice = _price;
        uint256 reduced = (uint256(oldPrice) * (10_000 - bps)) / 10_000;
        uint64 newPrice = reduced == 0 ? 1 : uint64(reduced);
        _price = newPrice;
        emit DemoPriceUpdated(oldPrice, newPrice, msg.sender);
    }

    /// @notice TESTNET DEMO: set an absolute price (6 decimals), 0 < newPrice <= MAX_PRICE.
    function setPrice(uint64 newPrice) external {
        if (newPrice == 0 || newPrice > MAX_PRICE) revert InvalidPrice(newPrice);
        uint64 oldPrice = _price;
        _price = newPrice;
        emit DemoPriceUpdated(oldPrice, newPrice, msg.sender);
    }

    /// @notice TESTNET DEMO: reset the price to $600.00.
    function resetPrice() external {
        uint64 oldPrice = _price;
        _price = DEFAULT_PRICE;
        emit DemoPriceUpdated(oldPrice, DEFAULT_PRICE, msg.sender);
    }
}
