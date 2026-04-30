// WARNING: This contract is intentionally vulnerable for demonstration purposes.
// DO NOT deploy to mainnet or use with real funds.
// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.0;

/**
 * @title VulnerableToken
 * @notice Integer overflow/underflow demonstration (pre-SafeMath era pattern).
 *
 *  Solidity 0.8+ has built-in overflow checks, but the `unchecked` block
 *  deliberately disables them — replicating the classic Solidity <0.8 bug.
 *
 *  The bug: mint() uses `unchecked` arithmetic. If totalSupply + amount
 *  overflows uint256, it wraps back to a tiny number, giving an attacker
 *  a massive balance for almost free.
 *
 *  Example attack:
 *    totalSupply = 1
 *    attacker calls mint(type(uint256).max)
 *    unchecked: 1 + 2^256-1 = 0  (wrapped!)
 *    totalSupply is now 0 but attacker's balance is 2^256-1
 */
contract VulnerableToken {
    string  public name     = "VulnerableToken";
    string  public symbol   = "VULN";
    uint8   public decimals = 18;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    address public owner;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor() {
        owner = msg.sender;
        // Mint 1 000 tokens to deployer
        totalSupply           = 1_000 * 10 ** 18;
        balanceOf[msg.sender] = totalSupply;
    }

    // !! INTEGER OVERFLOW VULNERABILITY !!
    // `unchecked` disables Solidity 0.8's overflow guard,
    // replicating the dangerous pre-0.8 behavior.
    function mint(address to, uint256 amount) external {
        require(msg.sender == owner, "Not owner");

        unchecked {
            // ❌ totalSupply can silently wrap to 0 if amount is large enough
            totalSupply      += amount;
            // ❌ Attacker's balance set to an astronomically large number
            balanceOf[to]    += amount;
        }

        emit Transfer(address(0), to, amount);
    }

    // Transfer function that can be exploited after an overflow gives
    // an attacker an enormous (overflowed) balance.
    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "Insufficient balance");

        unchecked {
            // ❌ No overflow guard here either
            balanceOf[msg.sender] -= amount;
            balanceOf[to]         += amount;
        }

        emit Transfer(msg.sender, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount)
        external
        returns (bool)
    {
        require(balanceOf[from] >= amount, "Insufficient balance");
        require(allowance[from][msg.sender] >= amount, "Allowance exceeded");

        unchecked {
            balanceOf[from]              -= amount;
            balanceOf[to]                += amount;
            allowance[from][msg.sender]  -= amount;
        }

        emit Transfer(from, to, amount);
        return true;
    }
}
