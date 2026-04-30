// WARNING: This contract is intentionally vulnerable for demonstration purposes.
// DO NOT deploy to mainnet or use with real funds.
// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.0;

/**
 * @title VulnerableVault
 * @notice Missing access control demonstration.
 *
 *  The bugs:
 *  1. setOwner()    — no modifier; ANYONE can steal ownership instantly.
 *  2. withdrawAll() — no modifier; ANYONE can drain all ETH from the vault.
 *  3. setFeeRate()  — no modifier; ANYONE can change the protocol fee to 100%.
 *
 *  A typical attack:
 *    1. Attacker calls setOwner(attackerAddress)  → is now the owner
 *    2. Attacker calls withdrawAll()              → entire vault drained
 *    Total time: two transactions, ~30 seconds on Ethereum.
 */
contract VulnerableVault {
    address public owner;
    uint256 public feeRate; // basis points (100 = 1%)
    mapping(address => uint256) public deposits;

    event OwnerChanged(address indexed oldOwner, address indexed newOwner);
    event Withdrawal(address indexed to, uint256 amount);
    event Deposit(address indexed from, uint256 amount);

    constructor() {
        owner   = msg.sender;
        feeRate = 100; // 1% fee
    }

    // Anyone can deposit ETH
    function deposit() external payable {
        deposits[msg.sender] += msg.value;
        emit Deposit(msg.sender, msg.value);
    }

    // !! MISSING ACCESS CONTROL — CRITICAL !!
    // There is NO onlyOwner modifier or require(msg.sender == owner) check.
    // Any address can call this and become the new owner.
    function setOwner(address newOwner) external {
        // ❌ Missing: require(msg.sender == owner, "Not authorised");
        address old = owner;
        owner = newOwner;
        emit OwnerChanged(old, newOwner);
    }

    // !! MISSING ACCESS CONTROL — CRITICAL !!
    // No authentication check. Any caller can drain the entire contract balance.
    function withdrawAll() external {
        // ❌ Missing: require(msg.sender == owner, "Not authorised");
        uint256 amount = address(this).balance;
        require(amount > 0, "Vault is empty");

        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "Transfer failed");

        emit Withdrawal(msg.sender, amount);
    }

    // !! MISSING ACCESS CONTROL — HIGH !!
    // An attacker can crank feeRate to 10 000 (100%) to steal all future deposits.
    function setFeeRate(uint256 newRate) external {
        // ❌ Missing: require(msg.sender == owner, "Not authorised");
        require(newRate <= 10_000, "Max 100%");
        feeRate = newRate;
    }

    // Legitimate user withdrawal (deducts fee)
    function withdrawMyDeposit() external {
        uint256 deposited = deposits[msg.sender];
        require(deposited > 0, "Nothing to withdraw");

        uint256 fee    = (deposited * feeRate) / 10_000;
        uint256 payout = deposited - fee;

        deposits[msg.sender] = 0;

        (bool ok, ) = msg.sender.call{value: payout}("");
        require(ok, "Transfer failed");

        emit Withdrawal(msg.sender, payout);
    }

    receive() external payable {
        deposits[msg.sender] += msg.value;
    }
}
