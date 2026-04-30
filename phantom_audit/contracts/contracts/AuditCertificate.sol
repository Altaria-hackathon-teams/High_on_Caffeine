// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title AuditCertificate
 * @notice Issues on-chain security audit certificates for smart contracts.
 * @dev Each certificate is keyed by the keccak256 hash of the audited contract's source code.
 *      Once issued, a certificate is immutable — it permanently records the audit findings.
 */
contract AuditCertificate {
    // ─────────────────────────────────────────────────────────────────────────
    //  Data Structures
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @dev Represents a single audit certificate.
     * @param contractHash   keccak256 of the audited Solidity source code.
     * @param timestamp      Unix timestamp of when the certificate was issued.
     * @param findingsSummary  JSON-encoded string of the top audit findings (≤ 1 000 chars).
     * @param riskScore      Overall risk score: 0 = safe, 100 = critically dangerous.
     * @param auditor        Address that called issueCertificate (msg.sender).
     * @param exists         Guard flag to distinguish an issued certificate from a zero struct.
     */
    struct Certificate {
        bytes32 contractHash;
        uint256 timestamp;
        string  findingsSummary;
        uint8   riskScore;
        address auditor;
        bool    exists;
    }

    // ─────────────────────────────────────────────────────────────────────────
    //  State
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Look up a certificate by the keccak256 hash of the contract code.
    mapping(bytes32 => Certificate) public certificates;

    /// @notice All contract hashes audited by a given address, in order.
    mapping(address => bytes32[]) public auditorHistory;

    // ─────────────────────────────────────────────────────────────────────────
    //  Events
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice Emitted whenever a new audit certificate is issued.
     * @param contractHash  keccak256 hash of the audited source code.
     * @param riskScore     Overall risk score (0-100).
     * @param timestamp     Block timestamp of the issuance.
     */
    event CertificateIssued(
        bytes32 indexed contractHash,
        uint8           riskScore,
        uint256         timestamp
    );

    // ─────────────────────────────────────────────────────────────────────────
    //  Write Functions
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice Issue a new audit certificate for a smart contract.
     * @dev Reverts if a certificate already exists for the given hash,
     *      ensuring each audit result is permanently recorded only once.
     * @param contractHash      keccak256 of the audited Solidity source code.
     * @param findingsSummary   JSON string of audit findings (keep ≤ 1 000 chars to save gas).
     * @param riskScore         Overall risk score 0-100.
     */
    function issueCertificate(
        bytes32       contractHash,
        string memory findingsSummary,
        uint8         riskScore
    ) external {
        require(!certificates[contractHash].exists, "AuditCertificate: already issued");

        certificates[contractHash] = Certificate({
            contractHash:     contractHash,
            timestamp:        block.timestamp,
            findingsSummary:  findingsSummary,
            riskScore:        riskScore,
            auditor:          msg.sender,
            exists:           true
        });

        auditorHistory[msg.sender].push(contractHash);

        emit CertificateIssued(contractHash, riskScore, block.timestamp);
    }

    // ─────────────────────────────────────────────────────────────────────────
    //  Read Functions
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice Retrieve the full certificate for a given contract hash.
     * @param contractHash  keccak256 hash of the audited source code.
     * @return              The Certificate struct (all fields).
     */
    function getCertificate(bytes32 contractHash)
        external
        view
        returns (Certificate memory)
    {
        require(certificates[contractHash].exists, "AuditCertificate: not found");
        return certificates[contractHash];
    }

    /**
     * @notice Check whether a certificate has been issued for a given hash.
     * @param contractHash  keccak256 hash of the audited source code.
     * @return              True if a certificate exists, false otherwise.
     */
    function hasCertificate(bytes32 contractHash) external view returns (bool) {
        return certificates[contractHash].exists;
    }

    /**
     * @notice Return all contract hashes ever audited by a given address.
     * @param auditor  The address whose history to look up.
     * @return         Array of bytes32 hashes, in chronological order.
     */
    function getAuditorHistory(address auditor)
        external
        view
        returns (bytes32[] memory)
    {
        return auditorHistory[auditor];
    }
}
