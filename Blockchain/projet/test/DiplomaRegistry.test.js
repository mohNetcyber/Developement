const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DiplomaRegistry", function () {
  let registry;
  let admin;
  let issuer;
  let otherIssuer;
  let student;
  let outsider;
  const diplomaHash = ethers.sha256(ethers.toUtf8Bytes("verified-pdf"));

  beforeEach(async function () {
    [admin, issuer, otherIssuer, student, outsider] = await ethers.getSigners();
    const DiplomaRegistry = await ethers.getContractFactory("DiplomaRegistry");
    registry = await DiplomaRegistry.deploy(admin.address);
    await registry.waitForDeployment();
    await registry.connect(admin).addIssuer(issuer.address);
  });

  async function signDiploma(studentAddress, hash, uri = "ipfs://metadata", signer = issuer) {
    const network = await ethers.provider.getNetwork();
    const nonce = await registry.issuerNonces(signer.address);
    return signer.signTypedData(
      {
        name: "DiplomaRegistry",
        version: "1",
        chainId: network.chainId,
        verifyingContract: await registry.getAddress()
      },
      {
        DiplomaCertificate: [
          { name: "student", type: "address" },
          { name: "issuer", type: "address" },
          { name: "diplomaHash", type: "bytes32" },
          { name: "metadataURIHash", type: "bytes32" },
          { name: "nonce", type: "uint256" }
        ]
      },
      {
        student: studentAddress,
        issuer: signer.address,
        diplomaHash: hash,
        metadataURIHash: ethers.keccak256(ethers.toUtf8Bytes(uri)),
        nonce
      }
    );
  }

  it("deploys with the correct default admin", async function () {
    const ISSUER_ROLE = await registry.ISSUER_ROLE();
    expect(await registry.hasRole(await registry.DEFAULT_ADMIN_ROLE(), admin.address)).to.equal(true);
    expect(await registry.hasRole(ISSUER_ROLE, issuer.address)).to.equal(true);
  });

  it("allows an authorized issuer to issue and lists the student diploma", async function () {
    const signature = await signDiploma(student.address, diplomaHash);
    const tx = await registry.connect(issuer).issueDiploma(
      student.address,
      diplomaHash,
      "ipfs://metadata",
      signature
    );
    const receipt = await tx.wait();
    const issuedEvent = receipt.logs
      .map((log) => {
        try { return registry.interface.parseLog(log); } catch { return null; }
      })
      .find((event) => event && event.name === "Issued");

    expect(issuedEvent).to.not.equal(undefined);
    const diplomaId = issuedEvent.args.diplomaId;
    const diploma = await registry.getDiploma(diplomaId);
    expect(diploma.student).to.equal(student.address);
    expect(diploma.diplomaHash).to.equal(diplomaHash);
    expect(diploma.issuer).to.equal(issuer.address);
    expect(diploma.metadataURI).to.equal("ipfs://metadata");
    expect(diploma.signature).to.equal(signature);
    expect(await registry.getStudentDiplomas(student.address)).to.deep.equal([diplomaId]);
    expect(await registry.issuerNonces(issuer.address)).to.equal(1);
  });

  it("rejects issuance by an unauthorized account", async function () {
    await expect(
      registry.connect(outsider).issueDiploma(student.address, diplomaHash, "ipfs://metadata", "0x")
    ).to.be.reverted;
  });

  it("rejects invalid issuance arguments", async function () {
    await expect(
      registry.connect(issuer).issueDiploma(ethers.ZeroAddress, diplomaHash, "ipfs://metadata", "0x")
    ).to.be.revertedWithCustomError(registry, "InvalidAddress");
    await expect(
      registry.connect(issuer).issueDiploma(student.address, ethers.ZeroHash, "ipfs://metadata", "0x")
    ).to.be.revertedWithCustomError(registry, "InvalidHash");
    await expect(
      registry.connect(issuer).issueDiploma(student.address, diplomaHash, "", "0x")
    ).to.be.revertedWithCustomError(registry, "EmptyMetadataURI");
  });

  it("rejects a signature that does not match the diploma fields", async function () {
    const signature = await signDiploma(student.address, diplomaHash);
    const otherHash = ethers.sha256(ethers.toUtf8Bytes("different-pdf"));
    await expect(
      registry.connect(issuer).issueDiploma(student.address, otherHash, "ipfs://metadata", signature)
    ).to.be.revertedWithCustomError(registry, "InvalidSignature");
  });

  it("verifies valid, mismatched, missing, and revoked diplomas", async function () {
    const signature = await signDiploma(student.address, diplomaHash);
    await registry.connect(issuer).issueDiploma(student.address, diplomaHash, "ipfs://metadata", signature);
    const ids = await registry.getStudentDiplomas(student.address);
    const diplomaId = ids[0];

    let result = await registry.verify(diplomaId, diplomaHash);
    expect(result.status).to.equal(1);

    result = await registry.verify(diplomaId, ethers.sha256(ethers.toUtf8Bytes("tampered")));
    expect(result.status).to.equal(3);

    result = await registry.verify(ethers.ZeroHash, diplomaHash);
    expect(result.status).to.equal(0);

    await registry.connect(issuer).revokeDiploma(diplomaId, "fraude");
    result = await registry.verify(diplomaId, diplomaHash);
    expect(result.status).to.equal(2);
  });

  it("only lets the issuing institution revoke and prevents double revocation", async function () {
    const signature = await signDiploma(student.address, diplomaHash);
    await registry.connect(issuer).issueDiploma(student.address, diplomaHash, "ipfs://metadata", signature);
    await registry.connect(admin).addIssuer(otherIssuer.address);
    const diplomaId = (await registry.getStudentDiplomas(student.address))[0];

    await expect(
      registry.connect(otherIssuer).revokeDiploma(diplomaId, "fraude")
    ).to.be.revertedWithCustomError(registry, "UnauthorizedIssuer");

    await registry.connect(issuer).revokeDiploma(diplomaId, "erreur");
    await expect(
      registry.connect(issuer).revokeDiploma(diplomaId, "fraude")
    ).to.be.revertedWithCustomError(registry, "DiplomaAlreadyRevoked");
  });

  it("allows the admin to add and remove issuers", async function () {
    await registry.connect(admin).addIssuer(otherIssuer.address);
    expect(await registry.hasRole(await registry.ISSUER_ROLE(), otherIssuer.address)).to.equal(true);
    await registry.connect(admin).removeIssuer(otherIssuer.address);
    expect(await registry.hasRole(await registry.ISSUER_ROLE(), otherIssuer.address)).to.equal(false);
  });
});
