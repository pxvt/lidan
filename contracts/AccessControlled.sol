// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Minimal role control (no external dependencies).
abstract contract AccessControlled {
    bytes32 public constant ADMIN = keccak256("ADMIN");       // governance, never a Host key
    bytes32 public constant OPERATOR = keccak256("OPERATOR"); // Host keys

    mapping(bytes32 => mapping(address => bool)) public hasRole;

    event RoleSet(bytes32 indexed role, address indexed account, bool enabled);

    error Unauthorized(address account, bytes32 role);
    error SelfAdminChange();

    constructor(address admin) {
        hasRole[ADMIN][admin] = true;
        emit RoleSet(ADMIN, admin, true);
    }

    modifier onlyRole(bytes32 role) {
        if (!hasRole[role][msg.sender]) revert Unauthorized(msg.sender, role);
        _;
    }

    function setRole(bytes32 role, address account, bool enabled) external onlyRole(ADMIN) {
        // An admin cannot change its own admin role: prevents lock-out.
        if (role == ADMIN && account == msg.sender) revert SelfAdminChange();
        hasRole[role][account] = enabled;
        emit RoleSet(role, account, enabled);
    }
}
