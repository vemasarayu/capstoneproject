// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AcademicCredentialRegistry
/// @notice Stores only credential hashes + status on-chain (no personal data).
///         Each credential gets a non-transferable (soulbound) token ID.
contract AcademicCredentialRegistry {
    enum Status { NONE, ACTIVE, REVOKED }

    struct Credential {
        uint256 tokenId;
        bytes32 hash;
        address issuer;
        address holder;
        Status status;
        uint64 issuedAt;
        uint64 revokedAt;
    }

    address public admin;
    uint256 public nextTokenId = 1001;
    mapping(address => bool) public isIssuer;
    mapping(string => Credential) private credentials;
    mapping(uint256 => string) public tokenToCredentialId;
    mapping(address => uint256[]) private holderTokens;

    event IssuerAdded(address indexed issuer);
    event IssuerRemoved(address indexed issuer);
    event CredentialIssued(string credentialId, uint256 indexed tokenId, address indexed issuer, address indexed holder, bytes32 hash);
    event CredentialRevoked(string credentialId, uint256 indexed tokenId, address indexed issuer);

    modifier onlyAdmin() { require(msg.sender == admin, "Not admin"); _; }
    modifier onlyIssuer() { require(isIssuer[msg.sender], "Not authorised issuer"); _; }

    constructor() { admin = msg.sender; }

    function addIssuer(address issuer) external onlyAdmin {
        isIssuer[issuer] = true;
        emit IssuerAdded(issuer);
    }

    function removeIssuer(address issuer) external onlyAdmin {
        isIssuer[issuer] = false;
        emit IssuerRemoved(issuer);
    }

    function issueCredential(string calldata credentialId, bytes32 hash, address holder)
        external onlyIssuer returns (uint256 tokenId)
    {
        require(bytes(credentialId).length > 0, "Empty id");
        require(holder != address(0), "Invalid holder");
        require(credentials[credentialId].status == Status.NONE, "Credential exists");

        tokenId = nextTokenId++;
        credentials[credentialId] = Credential(
            tokenId, hash, msg.sender, holder, Status.ACTIVE, uint64(block.timestamp), 0
        );
        tokenToCredentialId[tokenId] = credentialId;
        holderTokens[holder].push(tokenId);

        emit CredentialIssued(credentialId, tokenId, msg.sender, holder, hash);
    }

    /// @dev Only the issuer that issued the credential may revoke it.
    function revokeCredential(string calldata credentialId) external onlyIssuer {
        Credential storage c = credentials[credentialId];
        require(c.status == Status.ACTIVE, "Not active");
        require(c.issuer == msg.sender, "Not original issuer");
        c.status = Status.REVOKED;
        c.revokedAt = uint64(block.timestamp);
        emit CredentialRevoked(credentialId, c.tokenId, msg.sender);
    }

    function getCredential(string calldata credentialId) external view returns (Credential memory) {
        return credentials[credentialId];
    }

    function isCredentialValid(string calldata credentialId) public view returns (bool) {
        Credential storage c = credentials[credentialId];
        return c.status == Status.ACTIVE && isIssuer[c.issuer];
    }

    /// @notice True only if credential is active AND the supplied hash matches the anchored hash.
    function verifyCredential(string calldata credentialId, bytes32 hash) external view returns (bool) {
        return isCredentialValid(credentialId) && credentials[credentialId].hash == hash;
    }

    function tokensOf(address holder) external view returns (uint256[] memory) {
        return holderTokens[holder];
    }

    /// @notice Tokens are soulbound: any transfer attempt reverts.
    function transferFrom(address, address, uint256) external pure {
        revert("Soulbound: non-transferable");
    }
}
