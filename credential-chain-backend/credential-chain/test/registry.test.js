const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AcademicCredentialRegistry", () => {
  let reg, admin, issuer, issuer2, student, other;
  const id = "AC-2026-000001";
  const hash = ethers.id("credential-1");

  beforeEach(async () => {
    [admin, issuer, issuer2, student, other] = await ethers.getSigners();
    reg = await (await ethers.getContractFactory("AcademicCredentialRegistry")).deploy();
    await reg.addIssuer(issuer.address);
    await reg.addIssuer(issuer2.address);
  });

  it("issues a credential with a token ID and ACTIVE status", async () => {
    await reg.connect(issuer).issueCredential(id, hash, student.address);
    const c = await reg.getCredential(id);
    expect(c.tokenId).to.equal(1001n);
    expect(c.hash).to.equal(hash);
    expect(c.holder).to.equal(student.address);
    expect(c.status).to.equal(1n);
    expect(await reg.verifyCredential(id, hash)).to.equal(true);
  });

  it("rejects unauthorised issuance", async () => {
    await expect(reg.connect(other).issueCredential(id, hash, student.address))
      .to.be.revertedWith("Not authorised issuer");
  });

  it("rejects duplicate credentials", async () => {
    await reg.connect(issuer).issueCredential(id, hash, student.address);
    await expect(reg.connect(issuer).issueCredential(id, hash, student.address))
      .to.be.revertedWith("Credential exists");
  });

  it("fails verification for a modified hash", async () => {
    await reg.connect(issuer).issueCredential(id, hash, student.address);
    expect(await reg.verifyCredential(id, ethers.id("tampered"))).to.equal(false);
  });

  it("revokes and then fails verification", async () => {
    await reg.connect(issuer).issueCredential(id, hash, student.address);
    await reg.connect(issuer).revokeCredential(id);
    expect((await reg.getCredential(id)).status).to.equal(2n);
    expect(await reg.isCredentialValid(id)).to.equal(false);
    expect(await reg.verifyCredential(id, hash)).to.equal(false);
  });

  it("rejects unauthorised revocation (non-issuer and other issuer)", async () => {
    await reg.connect(issuer).issueCredential(id, hash, student.address);
    await expect(reg.connect(other).revokeCredential(id)).to.be.revertedWith("Not authorised issuer");
    await expect(reg.connect(issuer2).revokeCredential(id)).to.be.revertedWith("Not original issuer");
  });

  it("blocks token transfer (soulbound)", async () => {
    await reg.connect(issuer).issueCredential(id, hash, student.address);
    await expect(reg.connect(student).transferFrom(student.address, other.address, 1001))
      .to.be.revertedWith("Soulbound: non-transferable");
  });
});
