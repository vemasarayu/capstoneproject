const fs = require("fs");
const { ethers } = require("hardhat");

async function main() {
  const [admin, issuer] = await ethers.getSigners();
  const reg = await (await ethers.getContractFactory("AcademicCredentialRegistry")).deploy();
  await reg.waitForDeployment();
  await (await reg.addIssuer(issuer.address)).wait(); // account #1 = university

  const address = await reg.getAddress();
  fs.writeFileSync("deployment.json", JSON.stringify({ address, issuer: issuer.address }, null, 2));
  console.log("Registry:", address, "| Issuer:", issuer.address);
}

main().catch((e) => { console.error(e); process.exit(1); });
