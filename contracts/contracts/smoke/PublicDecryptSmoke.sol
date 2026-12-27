// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title PublicDecryptSmoke
/// @notice Day 1 smoke test of the decryption pattern OffBook's blind liquidation (F2) will use on
///         BSC testnet: there is no on-chain decryption callback in the @ fhevm/solidity 0.14.x library.
///         1. request(): compute an ebool on ciphertext and call FHE.makePubliclyDecryptable.
///         2. off-chain: anyone asks the relayer for the public decryption + KMS proof.
///         3. settle(): anyone submits the cleartext bool + proof; FHE.checkSignatures verifies it.
contract PublicDecryptSmoke is ZamaBscConfig {
    euint64 private _value;
    ebool private _breached;
    uint256 public requestId;
    uint256 public settledRequestId;
    bool public pending;
    bool public lastResult;

    event CheckRequested(uint256 indexed requestId, bytes32 handle);
    event CheckSettled(uint256 indexed requestId, bool result);

    error NothingPending();
    error WrongRequest(uint256 expected, uint256 got);

    function setValue(externalEuint64 encValue, bytes calldata inputProof) external {
        _value = FHE.fromExternal(encValue, inputProof);
        FHE.allowThis(_value);
    }

    function request(uint64 threshold) external returns (uint256 id) {
        id = ++requestId;
        pending = true;
        _breached = FHE.lt(_value, threshold);
        FHE.allowThis(_breached);
        FHE.makePubliclyDecryptable(_breached);
        emit CheckRequested(id, FHE.toBytes32(_breached));
    }

    function breachedHandle() external view returns (ebool) {
        return _breached;
    }

    function settle(uint256 id, bool clearResult, bytes calldata decryptionProof) external {
        if (!pending) revert NothingPending();
        if (id != requestId) revert WrongRequest(requestId, id);
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(_breached);
        FHE.checkSignatures(handles, abi.encode(clearResult), decryptionProof);
        // Mark fulfilled before acting (checkSignatures does not prevent replay).
        pending = false;
        settledRequestId = id;
        lastResult = clearResult;
        emit CheckSettled(id, clearResult);
    }
}
