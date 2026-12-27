// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IPriceOracle} from "../interfaces/IPriceOracle.sol";

/// @title MockPriceOracle
/// @notice LOCAL TEST ONLY oracle that can return invalid prices or decimals to test vault validation.
contract MockPriceOracle is IPriceOracle {
    uint64 public price;
    uint8 public priceDecimals;

    constructor(uint64 price_, uint8 decimals_) {
        price = price_;
        priceDecimals = decimals_;
    }

    function set(uint64 price_, uint8 decimals_) external {
        price = price_;
        priceDecimals = decimals_;
    }

    function getPrice() external view returns (uint64, uint8) {
        return (price, priceDecimals);
    }
}
