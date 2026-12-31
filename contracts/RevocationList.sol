// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControlled} from "./AccessControlled.sol";

/// @notice Identity revocation (reversible, PATCH /api/users/{id}) and session kill list shared by all Hosts.
contract RevocationList is AccessControlled {
    mapping(bytes32 => bool) public isRevoked;        // userId
    mapping(bytes32 => bool) public isSessionRevoked; // sha256(token id)

    event IdentityRevocation(bytes32 indexed userId, bool revoked, address indexed by);
    event SessionRevoked(bytes32 indexed sessionHash, address indexed by);

    constructor(address admin) AccessControlled(admin) {}

    function setRevoked(bytes32 userId, bool revoked) external onlyRole(OPERATOR) {
        isRevoked[userId] = revoked;
        emit IdentityRevocation(userId, revoked, msg.sender);
    }

    function revokeSession(bytes32 sessionHash) external onlyRole(OPERATOR) {
        isSessionRevoked[sessionHash] = true;
        emit SessionRevoked(sessionHash, msg.sender);
    }
}
