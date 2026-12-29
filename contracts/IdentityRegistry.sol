// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControlled} from "./AccessControlled.sol";

/// @notice Authoritative source of login keys and authorisation attributes.
/// @dev No personal names on chain. Login signatures are P-256 and are verified by the Host off chain.
contract IdentityRegistry is AccessControlled {
    struct Identity {
        bytes32 pubKeyX;
        bytes32 pubKeyY;
        bytes32 role;
        bytes32 department;
        bytes32 org;
        uint8 orgType;   // 0 internal, 1 external
        uint8 scope;     // 0 global, 1 site, 2 org
        uint8 clearance; // 1..3
        uint64 approvalLimitUSD;
        bool onCall;
        bytes32[] warehouseIds;
        bytes32[] certifications;
    }

    mapping(bytes32 => Identity) private _identities;
    bytes32[] private _userIds;

    event IdentitySet(bytes32 indexed userId, bytes32 role, bytes32 org);

    error InvalidIdentity();

    constructor(address admin) AccessControlled(admin) {}

    function setIdentity(bytes32 userId, Identity calldata data) external onlyRole(ADMIN) {
        if (
            userId == 0 || data.role == 0 || data.pubKeyX == 0 || data.pubKeyY == 0 ||
            data.orgType > 1 || data.scope > 2 || data.clearance < 1 || data.clearance > 3
        ) revert InvalidIdentity();
        if (!exists(userId)) _userIds.push(userId);
        _identities[userId] = data;
        emit IdentitySet(userId, data.role, data.org);
    }

    function exists(bytes32 userId) public view returns (bool) {
        return _identities[userId].role != 0;
    }

    function getIdentity(bytes32 userId) external view returns (bool found, Identity memory data) {
        return (exists(userId), _identities[userId]);
    }

    function userIds() external view returns (bytes32[] memory) {
        return _userIds;
    }
}
