// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AccessControlled} from "./AccessControlled.sol";

/// @notice Anchors the policy bundle (hash), its version and each rule's enabled flag.
/// @dev Rules are evaluated by the Host. MFA for rule changes is also enforced by the Host.
contract PolicyContract is AccessControlled {
    uint64 public version;
    bytes32 public bundleHash; // sha256 of the exact bundle file bytes
    bytes32[] private _ruleIds; // bundle order
    mapping(bytes32 => bool) private _known;
    mapping(bytes32 => bool) private _enabled;

    event BundlePublished(uint64 indexed version, bytes32 bundleHash);
    event RuleToggled(uint64 indexed version, bytes32 indexed ruleId, bool enabled, address indexed by);

    error VersionConflict(uint64 current, uint64 expected);
    error UnknownRule(bytes32 ruleId);
    error InvalidBundle();

    constructor(address admin, uint64 initialVersion, bytes32 hash_, bytes32[] memory ruleIds_)
        AccessControlled(admin)
    {
        version = initialVersion;
        _load(hash_, ruleIds_);
    }

    modifier atVersion(uint64 expected) {
        if (version != expected) revert VersionConflict(version, expected);
        _;
    }

    function publishBundle(bytes32 hash_, bytes32[] calldata ruleIds_, uint64 expectedVersion)
        external onlyRole(ADMIN) atVersion(expectedVersion)
    {
        for (uint256 i = 0; i < _ruleIds.length; i++) _known[_ruleIds[i]] = false;
        delete _ruleIds;
        version += 1;
        _load(hash_, ruleIds_);
    }

    function setRuleEnabled(bytes32 ruleId, bool enabled, uint64 expectedVersion)
        external onlyRole(OPERATOR) atVersion(expectedVersion)
    {
        if (!_known[ruleId]) revert UnknownRule(ruleId);
        _enabled[ruleId] = enabled;
        version += 1;
        emit RuleToggled(version, ruleId, enabled, msg.sender);
    }

    /// @notice Consistent snapshot in one eth_call.
    function getState()
        external view
        returns (uint64 v, bytes32 hash_, bytes32[] memory ids, bool[] memory flags)
    {
        flags = new bool[](_ruleIds.length);
        for (uint256 i = 0; i < _ruleIds.length; i++) flags[i] = _enabled[_ruleIds[i]];
        return (version, bundleHash, _ruleIds, flags);
    }

    function _load(bytes32 hash_, bytes32[] memory ids) private {
        if (hash_ == 0 || ids.length == 0) revert InvalidBundle();
        bundleHash = hash_;
        for (uint256 i = 0; i < ids.length; i++) {
            if (ids[i] == 0 || _known[ids[i]]) revert InvalidBundle();
            _known[ids[i]] = true;
            _enabled[ids[i]] = true;
            _ruleIds.push(ids[i]);
        }
        emit BundlePublished(version, hash_);
    }
}
