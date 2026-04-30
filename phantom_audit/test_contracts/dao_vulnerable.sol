// WARNING: This contract is intentionally vulnerable for demonstration purposes.
// DO NOT deploy to mainnet or use with real funds.
// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.0;

/**
 * @title VulnerableDAO
 * @notice Classic reentrancy vulnerability — the famous pattern behind the 2016 DAO hack.
 *
 *  The bug: withdraw() sends ETH to msg.sender BEFORE updating balances[msg.sender].
 *  A malicious contract's receive() function can call withdraw() again mid-execution,
 *  draining the vault far beyond the caller's deposited balance.
 */
contract VulnerableDAO {
    mapping(address => uint256) public balances;

    // Anyone can deposit ETH into the vault
    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    // !! REENTRANCY VULNERABILITY !!
    // External call happens BEFORE the state update (balances[msg.sender] = 0).
    // An attacker's fallback/receive function can re-enter withdraw() repeatedly.
    function withdraw() external {
        uint256 amount = balances[msg.sender];
        require(amount > 0, "Nothing to withdraw");

        // ❌ STEP 1: Send ETH to caller — attacker's receive() fires here
        (bool success, ) = msg.sender.call{value: amount}("");
        require(success, "Transfer failed");

        // ❌ STEP 2: Update balance AFTER the external call — too late!
        balances[msg.sender] = 0;
    }

    // View the total ETH locked in the vault
    function totalBalance() external view returns (uint256) {
        return address(this).balance;
    }
}
