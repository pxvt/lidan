// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControlled} from "./AccessControlled.sol";

/// @notice Append-only anchoring of evidence batches: one hash chain per Host, one Merkle root per batch.
contract EvidenceLog is AccessControlled {
    struct Batch {
        bytes32 hostId;
        bytes32 prevHead;
        bytes32 head;       // hash of the last record in the batch
        bytes32 merkleRoot; // RFC 6962 style tree, SHA-256
        uint32 count;
        uint64 blockNumber;
        uint64 anchoredAt;
    }

    Batch[] private _batches;
    mapping(address => bytes32) public hostOf;
    mapping(bytes32 => bytes32) public headOf; // hostId => latest record hash
    mapping(bytes32 => mapping(bytes32 => uint256)) private _idPlusOne; // hostId => root

    event HostBound(address indexed writer, bytes32 indexed hostId);
    event BatchAnchored(uint256 indexed batchId, bytes32 indexed hostId, bytes32 merkleRoot, bytes32 head, uint32 count);

    error UnknownHost(address writer);
    error ChainBroken(bytes32 expectedPrev, bytes32 givenPrev);
    error InvalidBatch();

    constructor(address admin) AccessControlled(admin) {}

    /// @notice hostId = 0 unbinds a key. The chain head belongs to hostId, so keys can be rotated.
    function bindHost(address writer, bytes32 hostId) external onlyRole(ADMIN) {
        hostOf[writer] = hostId;
        emit HostBound(writer, hostId);
    }

    function anchor(bytes32 prevHead, bytes32 head, bytes32 merkleRoot, uint32 count)
        external returns (uint256 batchId)
    {
        bytes32 hostId = hostOf[msg.sender];
        if (hostId == 0) revert UnknownHost(msg.sender);
        if (head == 0 || merkleRoot == 0 || count == 0) revert InvalidBatch();

        // Retry of an already anchored batch is a no-op.
        uint256 seen = _idPlusOne[hostId][merkleRoot];
        if (seen != 0) {
            Batch storage b = _batches[seen - 1];
            if (b.prevHead == prevHead && b.head == head && b.count == count) return seen - 1;
            revert InvalidBatch();
        }
        if (headOf[hostId] != prevHead) revert ChainBroken(headOf[hostId], prevHead);

        batchId = _batches.length;
        _batches.push(Batch(hostId, prevHead, head, merkleRoot, count, uint64(block.number), uint64(block.timestamp)));
        _idPlusOne[hostId][merkleRoot] = batchId + 1;
        headOf[hostId] = head;
        emit BatchAnchored(batchId, hostId, merkleRoot, head, count);
    }

    function batchCount() external view returns (uint256) {
        return _batches.length;
    }

    function getBatch(uint256 batchId) external view returns (Batch memory) {
        return _batches[batchId];
    }

    /// @notice RFC 9162 section 2.1.3.2 inclusion check.
    function verifyInclusion(uint256 batchId, bytes32 recordHash, uint256 index, bytes32[] calldata proof)
        external view returns (bool)
    {
        Batch storage b = _batches[batchId];
        if (index >= b.count) return false;
        uint256 fn = index;
        uint256 sn = b.count - 1;
        bytes32 r = sha256(abi.encodePacked(bytes1(0x00), recordHash));
        for (uint256 i = 0; i < proof.length; i++) {
            if (sn == 0) return false;
            if (fn & 1 == 1 || fn == sn) {
                r = sha256(abi.encodePacked(bytes1(0x01), proof[i], r));
                while (fn & 1 == 0 && fn != 0) {
                    fn >>= 1;
                    sn >>= 1;
                }
            } else {
                r = sha256(abi.encodePacked(bytes1(0x01), r, proof[i]));
            }
            fn >>= 1;
            sn >>= 1;
        }
        return sn == 0 && r == b.merkleRoot;
    }
}
