// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract DiplomaRegistry is AccessControl, EIP712, ReentrancyGuard {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant DIPLOMA_TYPEHASH =
        keccak256(
            "DiplomaCertificate(address student,address issuer,bytes32 diplomaHash,bytes32 metadataURIHash,uint256 nonce)"
        );

    enum DiplomaStatus {
        NotFound,
        Valid,
        Revoked,
        HashMismatch
    }

    struct Diploma {
        bytes32 diplomaHash;
        address issuer;
        address student;
        uint256 issuedAt;
        bool revoked;
        string revocationReason;
        string metadataURI;
        bytes signature;
    }

    mapping(bytes32 => Diploma) private diplomas;
    mapping(address => bytes32[]) private studentDiplomas;
    mapping(bytes32 => bool) private diplomaHashExists;
    mapping(address => uint256) public issuerNonces;

    event Issued(
        bytes32 indexed diplomaId,
        address indexed student,
        address indexed issuer,
        bytes32 diplomaHash,
        string metadataURI,
        uint256 timestamp
    );

    event Revoked(
        bytes32 indexed diplomaId,
        address indexed issuer,
        string reason,
        uint256 timestamp
    );

    event IssuerAdded(address indexed issuer, address indexed admin);
    event IssuerRemoved(address indexed issuer, address indexed admin);

    constructor(address admin) EIP712("DiplomaRegistry", "1") {
        if (admin == address(0)) revert InvalidAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    error InvalidAddress();
    error InvalidHash();
    error EmptyMetadataURI();
    error EmptyRevocationReason();
    error DiplomaAlreadyExists();
    error DiplomaNotFound();
    error DiplomaAlreadyRevoked();
    error UnauthorizedIssuer();
    error InvalidSignature();

    modifier onlyExistingDiploma(bytes32 diplomaId) {
        if (diplomas[diplomaId].issuedAt == 0) revert DiplomaNotFound();
        _;
    }

    function addIssuer(address issuer) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (issuer == address(0)) revert InvalidAddress();
        grantRole(ISSUER_ROLE, issuer);
        emit IssuerAdded(issuer, msg.sender);
    }

    function removeIssuer(address issuer) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (!hasRole(ISSUER_ROLE, issuer)) revert UnauthorizedIssuer();
        revokeRole(ISSUER_ROLE, issuer);
        emit IssuerRemoved(issuer, msg.sender);
    }

    function issueDiploma(
        address student,
        bytes32 diplomaHash,
        string calldata metadataURI,
        bytes calldata signature
    ) external onlyRole(ISSUER_ROLE) nonReentrant returns (bytes32 diplomaId) {
        if (student == address(0)) revert InvalidAddress();
        if (diplomaHash == bytes32(0)) revert InvalidHash();
        if (bytes(metadataURI).length == 0) revert EmptyMetadataURI();
        if (diplomaHashExists[diplomaHash]) revert DiplomaAlreadyExists();

        uint256 nonce = issuerNonces[msg.sender];
        if (
            _recoverDiplomaIssuer(
                student,
                msg.sender,
                diplomaHash,
                metadataURI,
                nonce,
                signature
            ) != msg.sender
        ) revert InvalidSignature();

        diplomaId = _createDiplomaId(
            student,
            diplomaHash,
            msg.sender,
            studentDiplomas[student].length
        );

        diplomas[diplomaId] = Diploma({
            diplomaHash: diplomaHash,
            issuer: msg.sender,
            student: student,
            issuedAt: block.timestamp,
            revoked: false,
            revocationReason: "",
            metadataURI: metadataURI,
            signature: signature
        });

        issuerNonces[msg.sender] = nonce + 1;
        diplomaHashExists[diplomaHash] = true;
        studentDiplomas[student].push(diplomaId);

        emit Issued(
            diplomaId,
            student,
            msg.sender,
            diplomaHash,
            metadataURI,
            block.timestamp
        );
    }

    function _recoverDiplomaIssuer(
        address student,
        address issuer,
        bytes32 diplomaHash,
        string calldata metadataURI,
        uint256 nonce,
        bytes calldata signature
    ) internal view returns (address) {
        bytes32 structHash = keccak256(
            abi.encode(
                DIPLOMA_TYPEHASH,
                student,
                issuer,
                diplomaHash,
                keccak256(bytes(metadataURI)),
                nonce
            )
        );
        return ECDSA.recover(_hashTypedDataV4(structHash), signature);
    }

    function _createDiplomaId(
        address student,
        bytes32 diplomaHash,
        address issuer,
        uint256 studentDiplomaCount
    ) internal view returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                student,
                diplomaHash,
                issuer,
                block.timestamp,
                block.number,
                studentDiplomaCount
            )
        );
    }

    function revokeDiploma(
        bytes32 diplomaId,
        string calldata reason
    ) external onlyExistingDiploma(diplomaId) onlyRole(ISSUER_ROLE) {
        Diploma storage diploma = diplomas[diplomaId];
        if (diploma.issuer != msg.sender) revert UnauthorizedIssuer();
        if (diploma.revoked) revert DiplomaAlreadyRevoked();
        if (bytes(reason).length == 0) revert EmptyRevocationReason();

        diploma.revoked = true;
        diploma.revocationReason = reason;
        emit Revoked(diplomaId, msg.sender, reason, block.timestamp);
    }

    function verify(
        bytes32 diplomaId,
        bytes32 diplomaHash
    )
        external
        view
        returns (
            DiplomaStatus status,
            address issuer,
            uint256 issuedAt
        )
    {
        Diploma storage diploma = diplomas[diplomaId];
        if (diploma.issuedAt == 0) return (DiplomaStatus.NotFound, address(0), 0);
        if (diploma.diplomaHash != diplomaHash) {
            return (DiplomaStatus.HashMismatch, diploma.issuer, diploma.issuedAt);
        }
        if (diploma.revoked) {
            return (DiplomaStatus.Revoked, diploma.issuer, diploma.issuedAt);
        }
        return (DiplomaStatus.Valid, diploma.issuer, diploma.issuedAt);
    }

    function getDiploma(
        bytes32 diplomaId
    ) external view onlyExistingDiploma(diplomaId) returns (Diploma memory) {
        return diplomas[diplomaId];
    }

    function getStudentDiplomas(
        address student
    ) external view returns (bytes32[] memory) {
        return studentDiplomas[student];
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view override(AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
