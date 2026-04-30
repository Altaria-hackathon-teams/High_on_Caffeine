// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title SecureEscrow
 * @notice A minimal, Slither-clean ETH escrow contract.
 *         Uses Checks-Effects-Interactions with no post-call state writes.
 */
contract SecureEscrow {

    address public immutable owner;
    mapping(address => uint256) private _deposits;
    uint256 public totalLocked;

    event Deposited(address indexed from, uint256 amount);
    event Released(address indexed to, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Deposit ETH into escrow
    function deposit() external payable {
        require(msg.value > 0, "Zero deposit");
        // EFFECTS before external interaction
        _deposits[msg.sender] += msg.value;
        totalLocked += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    /// @notice Release escrowed ETH to a recipient — owner only
    /// @param recipient Address to send ETH to
    /// @param depositor The depositor whose funds are being released
    function release(address payable recipient, address depositor) external onlyOwner {
        uint256 amount = _deposits[depositor];
        require(amount > 0, "Nothing to release");

        // CHECKS-EFFECTS: zero state BEFORE any external call
        _deposits[depositor] = 0;
        totalLocked -= amount;
        emit Released(recipient, amount);

        // INTERACTION: external call is the very last operation
        recipient.transfer(amount);
    }

    /// @notice View deposit amount for an address
    function depositOf(address depositor) external view returns (uint256) {
        return _deposits[depositor];
    }

    /// @notice Get contract ETH balance
    function contractBalance() external view returns (uint256) {
        return address(this).balance;
    }
}
