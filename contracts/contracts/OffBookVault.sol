// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IPriceOracle} from "./interfaces/IPriceOracle.sol";

/// @title OffBookVault
/// @notice Self-custodial confidential borrowing: deposit encrypted cWBNB collateral, borrow encrypted cUSDCMock.
///         Collateral, debt, LTV and liquidation price stay encrypted on-chain. Solvency and liquidation checks run
///         on ciphertext; a liquidation check only ever reveals one boolean.
///
/// @dev Units and math (overflow-free):
///      - Collateral and debt are ERC-7984 euint64 amounts with 6 decimals.
///      - Oracle price has 6 decimals (PRICE_SCALE = 1e6) and is bounded by MAX_ORACLE_PRICE = 1e12 (1,000,000 USD).
///      - Comparisons widen to euint128 and multiply before any division:
///          debt * PRICE_SCALE * BPS_DENOMINATOR  ?  collateral * price * LTV_BPS
///        Worst case: (2^64 - 1) * 1e6 * 1e4 < 2^98 and (2^64 - 1) * 1e12 * 8e3 < 2^117, both below 2^128.
///      - LTV limits use branchless FHE.select, so a refused borrow or withdraw is an encrypted no-op and never
///        reverts with information about the position.
///
/// @dev ACL discipline: position handles are allowed only to this contract (FHE.allowThis) and the owning borrower
///      (FHE.allow). Collateral, debt and LTV handles are never made publicly decryptable. Only the boolean
///      liquidation flag of a check is made publicly decryptable.
///
/// @dev Liquidation (FHEVM >= 0.9 style, no decryption callback):
///      1. Anyone calls checkLiquidation(borrower): computes the flag on ciphertext, marks it publicly decryptable.
///      2. Anyone fetches the cleartext boolean and KMS proof from the Zama relayer (public decryption).
///      3. Anyone calls settleLiquidation(borrower, requestId, clearFlag, proof): verifies the proof with
///         FHE.checkSignatures, releases the lock, and liquidates only if clearFlag is true.
contract OffBookVault is ZamaBscConfig, ReentrancyGuard {
    // ---------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------

    /// @notice Maximum LTV for borrowing and withdrawing: 75.00%.
    uint64 public constant MAX_LTV_BPS = 7500;
    /// @notice Liquidation threshold: 80.00%. A position borrowed at the 75% max stays healthy until the price
    ///         falls by more than 6.25%; the demo -10% drop pushes a 75% position to 83.33% and liquidates it.
    uint64 public constant LIQUIDATION_LTV_BPS = 8000;
    uint64 public constant BPS_DENOMINATOR = 10_000;
    /// @notice Oracle price scale (6 decimals).
    uint64 public constant PRICE_SCALE = 1_000_000;
    /// @notice Highest oracle price the vault accepts (1,000,000 USD with 6 decimals).
    uint64 public constant MAX_ORACLE_PRICE = 1_000_000_000_000;
    uint8 public constant TOKEN_DECIMALS = 6;
    uint8 public constant ORACLE_DECIMALS = 6;

    // ---------------------------------------------------------------------
    // Immutables
    // ---------------------------------------------------------------------

    IERC7984 public immutable collateralToken; // cWBNB
    IERC7984 public immutable debtToken; // cUSDCMock
    IPriceOracle public immutable oracle;

    // ---------------------------------------------------------------------
    // Encrypted positions
    // ---------------------------------------------------------------------

    mapping(address borrower => euint64) private _collateral;
    mapping(address borrower => euint64) private _debt;

    // ---------------------------------------------------------------------
    // Liquidation check state
    // ---------------------------------------------------------------------

    mapping(address borrower => bool) public pendingLiquidationCheck;
    mapping(address borrower => uint256) public pendingRequestId;
    mapping(address borrower => ebool) private _pendingLiquidationFlag;
    /// @notice Oracle price captured when the pending check was requested (public data, not position data).
    mapping(address borrower => uint64) public pendingCheckPrice;
    uint256 public nextRequestId = 1;

    // ---------------------------------------------------------------------
    // Events (handles only, never cleartext amounts)
    // ---------------------------------------------------------------------

    event CollateralDeposited(address indexed borrower, euint64 deposited, euint64 newCollateralHandle);
    event Borrowed(address indexed borrower, euint64 borrowed, euint64 newDebtHandle);
    event Repaid(address indexed borrower, euint64 repaid, euint64 newDebtHandle);
    event CollateralWithdrawn(address indexed borrower, euint64 withdrawn, euint64 newCollateralHandle);
    event LiquidityFunded(address indexed funder, euint64 amount);
    event LiquidationCheckRequested(
        address indexed borrower, uint256 indexed requestId, bytes32 flagHandle, uint64 oraclePrice
    );
    event LiquidationCheckHealthy(address indexed borrower, uint256 indexed requestId);
    event VaultLiquidated(address indexed borrower, uint256 indexed requestId, address indexed liquidator);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error ZeroAddress();
    error InvalidTokenDecimals(address token, uint8 decimals);
    error LiquidationCheckPending(address borrower);
    error NoPendingLiquidationCheck(address borrower);
    error RequestIdMismatch(uint256 expected, uint256 provided);
    error InvalidOraclePrice(uint64 price, uint8 decimals);

    modifier whenNoPendingCheck(address borrower) {
        if (pendingLiquidationCheck[borrower]) revert LiquidationCheckPending(borrower);
        _;
    }

    constructor(IERC7984 collateralToken_, IERC7984 debtToken_, IPriceOracle oracle_) {
        if (address(collateralToken_) == address(0) || address(debtToken_) == address(0) || address(oracle_) == address(0))
        {
            revert ZeroAddress();
        }
        if (collateralToken_.decimals() != TOKEN_DECIMALS) {
            revert InvalidTokenDecimals(address(collateralToken_), collateralToken_.decimals());
        }
        if (debtToken_.decimals() != TOKEN_DECIMALS) {
            revert InvalidTokenDecimals(address(debtToken_), debtToken_.decimals());
        }
        collateralToken = collateralToken_;
        debtToken = debtToken_;
        oracle = oracle_;
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Position handles of `user`. Handles are public identifiers; only the vault and `user` can decrypt.
    function getPositionHandles(address user) external view returns (euint64 collateralHandle, euint64 debtHandle) {
        return (_collateral[user], _debt[user]);
    }

    function confidentialCollateralOf(address user) external view returns (euint64) {
        return _collateral[user];
    }

    function confidentialDebtOf(address user) external view returns (euint64) {
        return _debt[user];
    }

    /// @notice Handle of the boolean flag of the pending liquidation check for `borrower` (publicly decryptable).
    function pendingLiquidationFlag(address borrower) external view returns (ebool) {
        return _pendingLiquidationFlag[borrower];
    }

    // ---------------------------------------------------------------------
    // Liquidity
    // ---------------------------------------------------------------------

    /// @notice Supply cUSDCMock liquidity to the vault. The caller must have set the vault as operator on cUSDCMock.
    ///         Anyone may fund; liquidity is not withdrawable through this function.
    function fundLiquidity(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        nonReentrant
        returns (euint64 funded)
    {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowTransient(amount, address(debtToken));
        funded = debtToken.confidentialTransferFrom(msg.sender, address(this), amount);
        emit LiquidityFunded(msg.sender, funded);
    }

    // ---------------------------------------------------------------------
    // F1: deposit and borrow
    // ---------------------------------------------------------------------

    /// @notice Deposit cWBNB. The caller must have set the vault as operator on cWBNB.
    /// @dev Credits the amount actually moved, which is an encrypted zero if the caller lacks the balance.
    function deposit(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        nonReentrant
        whenNoPendingCheck(msg.sender)
        returns (euint64 deposited)
    {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowTransient(amount, address(collateralToken));
        deposited = collateralToken.confidentialTransferFrom(msg.sender, address(this), amount);

        euint64 updated = FHE.add(_collateralOf(msg.sender), deposited);
        _collateral[msg.sender] = updated;
        _allowPosition(updated, msg.sender);
        emit CollateralDeposited(msg.sender, deposited, updated);
    }

    /// @notice Borrow cUSDCMock against deposited cWBNB.
    /// @dev Branchless max-LTV guard: if currentDebt + requested would exceed 75% LTV, an encrypted zero is borrowed
    ///      and the transaction still succeeds. The borrowed amount is also capped by the vault's cUSDCMock liquidity.
    function borrow(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        nonReentrant
        whenNoPendingCheck(msg.sender)
        returns (euint64 borrowed)
    {
        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 currentDebt = _debtOf(msg.sender);
        euint64 newDebt = FHE.add(currentDebt, requested);

        (uint64 price,) = _oraclePrice();
        ebool withinLimit = _withinLtv(newDebt, _collateralOf(msg.sender), price, MAX_LTV_BPS);
        euint64 allowed = FHE.select(withinLimit, requested, FHE.asEuint64(0));

        FHE.allowTransient(allowed, address(debtToken));
        borrowed = debtToken.confidentialTransfer(msg.sender, allowed);

        euint64 updated = FHE.add(currentDebt, borrowed);
        _debt[msg.sender] = updated;
        _allowPosition(updated, msg.sender);
        emit Borrowed(msg.sender, borrowed, updated);
    }

    // ---------------------------------------------------------------------
    // F3: repay and withdraw
    // ---------------------------------------------------------------------

    /// @notice Repay cUSDCMock debt. Over-repayment is capped at the outstanding debt with FHE.min, and the amount
    ///         pulled is capped by the caller's balance and operator approval. Caller must set the vault as operator
    ///         on cUSDCMock.
    function repay(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        nonReentrant
        whenNoPendingCheck(msg.sender)
        returns (euint64 repaid)
    {
        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 currentDebt = _debtOf(msg.sender);
        euint64 capped = FHE.min(requested, currentDebt);

        FHE.allowTransient(capped, address(debtToken));
        repaid = debtToken.confidentialTransferFrom(msg.sender, address(this), capped);

        euint64 updated = FHE.sub(currentDebt, repaid);
        _debt[msg.sender] = updated;
        _allowPosition(updated, msg.sender);
        emit Repaid(msg.sender, repaid, updated);
    }

    /// @notice Withdraw cWBNB collateral.
    /// @dev Branchless guard: succeeds only if the requested amount is available and the remaining collateral keeps
    ///      LTV <= 75% at the current oracle price. Otherwise an encrypted zero is withdrawn and the call succeeds.
    function withdraw(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        nonReentrant
        whenNoPendingCheck(msg.sender)
        returns (euint64 withdrawn)
    {
        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 currentCollateral = _collateralOf(msg.sender);

        ebool hasEnough = FHE.le(requested, currentCollateral);
        // Only evaluate the subtraction on a safe range; otherwise remaining is zero and hasEnough is false.
        euint64 remaining = FHE.sub(currentCollateral, FHE.select(hasEnough, requested, FHE.asEuint64(0)));
        (uint64 price,) = _oraclePrice();
        ebool healthyAfter = _withinLtv(_debtOf(msg.sender), remaining, price, MAX_LTV_BPS);
        ebool canWithdraw = FHE.and(hasEnough, healthyAfter);
        euint64 allowed = FHE.select(canWithdraw, requested, FHE.asEuint64(0));

        FHE.allowTransient(allowed, address(collateralToken));
        withdrawn = collateralToken.confidentialTransfer(msg.sender, allowed);

        euint64 updated = FHE.sub(currentCollateral, withdrawn);
        _collateral[msg.sender] = updated;
        _allowPosition(updated, msg.sender);
        emit CollateralWithdrawn(msg.sender, withdrawn, updated);
    }

    // ---------------------------------------------------------------------
    // F2: blind liquidation check and settlement
    // ---------------------------------------------------------------------

    /// @notice Start a blind liquidation check for `borrower`. Anyone can call it.
    /// @dev Reverts only when a check is already pending for this borrower (public lock). Computes on ciphertext
    ///      whether debt > 0 and debt / collateral value > 80%, and makes only that boolean publicly decryptable.
    function checkLiquidation(address borrower)
        external
        nonReentrant
        returns (uint256 requestId, ebool flagHandle)
    {
        if (pendingLiquidationCheck[borrower]) revert LiquidationCheckPending(borrower);

        (uint64 price,) = _oraclePrice();
        euint64 debt = _debtOf(borrower);
        // Liquidatable when debt * PRICE_SCALE * BPS > collateral * price * LIQUIDATION_LTV_BPS (strict).
        ebool aboveThreshold =
            FHE.gt(_scaledDebt(debt), _collateralValue(_collateralOf(borrower), price, LIQUIDATION_LTV_BPS));
        ebool isLiquidatable = FHE.and(aboveThreshold, FHE.gt(debt, 0));

        FHE.allowThis(isLiquidatable);
        FHE.makePubliclyDecryptable(isLiquidatable);

        requestId = nextRequestId++;
        pendingLiquidationCheck[borrower] = true;
        pendingRequestId[borrower] = requestId;
        pendingCheckPrice[borrower] = price;
        _pendingLiquidationFlag[borrower] = isLiquidatable;

        emit LiquidationCheckRequested(borrower, requestId, FHE.toBytes32(isLiquidatable), price);
        return (requestId, isLiquidatable);
    }

    /// @notice Settle a pending liquidation check with the publicly decrypted boolean and its KMS proof.
    /// @dev If liquidatable, the borrower's collateral is seized and sent to `msg.sender` (the settler / liquidator),
    ///      and the borrower's collateral and debt are reset to encrypted zero. The seized debt is written off.
    function settleLiquidation(
        address borrower,
        uint256 requestId,
        bool clearIsLiquidatable,
        bytes calldata decryptionProof
    ) external nonReentrant {
        if (!pendingLiquidationCheck[borrower]) revert NoPendingLiquidationCheck(borrower);
        if (pendingRequestId[borrower] != requestId) revert RequestIdMismatch(pendingRequestId[borrower], requestId);

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(_pendingLiquidationFlag[borrower]);
        FHE.checkSignatures(handles, abi.encode(clearIsLiquidatable), decryptionProof);

        // Release the lock before any token transfer (replay and reentrancy protection).
        pendingLiquidationCheck[borrower] = false;
        pendingRequestId[borrower] = 0;

        if (!clearIsLiquidatable) {
            emit LiquidationCheckHealthy(borrower, requestId);
            return;
        }

        euint64 seized = _collateralOf(borrower);
        euint64 zeroCollateral = FHE.asEuint64(0);
        euint64 zeroDebt = FHE.asEuint64(0);
        _collateral[borrower] = zeroCollateral;
        _debt[borrower] = zeroDebt;
        _allowPosition(zeroCollateral, borrower);
        _allowPosition(zeroDebt, borrower);

        FHE.allowTransient(seized, address(collateralToken));
        collateralToken.confidentialTransfer(msg.sender, seized);

        emit VaultLiquidated(borrower, requestId, msg.sender);
    }

    // ---------------------------------------------------------------------
    // Internal helpers
    // ---------------------------------------------------------------------

    function _collateralOf(address user) internal returns (euint64) {
        euint64 v = _collateral[user];
        return FHE.isInitialized(v) ? v : FHE.asEuint64(0);
    }

    function _debtOf(address user) internal returns (euint64) {
        euint64 v = _debt[user];
        return FHE.isInitialized(v) ? v : FHE.asEuint64(0);
    }

    function _allowPosition(euint64 handle, address user) internal {
        FHE.allowThis(handle);
        FHE.allow(handle, user);
    }

    function _oraclePrice() internal view returns (uint64 price, uint8 decimals) {
        (price, decimals) = oracle.getPrice();
        if (price == 0 || price > MAX_ORACLE_PRICE || decimals != ORACLE_DECIMALS) {
            revert InvalidOraclePrice(price, decimals);
        }
    }

    /// @dev debt * PRICE_SCALE * BPS_DENOMINATOR
    function _scaledDebt(euint64 debt) internal returns (euint128) {
        return FHE.mul(FHE.mul(FHE.asEuint128(debt), uint128(PRICE_SCALE)), uint128(BPS_DENOMINATOR));
    }

    /// @dev collateral * price * ltvBps
    function _collateralValue(euint64 collateral, uint64 price, uint64 ltvBps) internal returns (euint128) {
        return FHE.mul(FHE.mul(FHE.asEuint128(collateral), uint128(price)), uint128(ltvBps));
    }

    /// @dev debt / (collateral * price) <= ltvBps, without division.
    function _withinLtv(euint64 debt, euint64 collateral, uint64 price, uint64 ltvBps) internal returns (ebool) {
        return FHE.le(_scaledDebt(debt), _collateralValue(collateral, price, ltvBps));
    }
}
