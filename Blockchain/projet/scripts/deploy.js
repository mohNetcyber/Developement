const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const DiplomaRegistry = await hre.ethers.getContractFactory("DiplomaRegistry");
  const registry = await DiplomaRegistry.deploy(deployer.address);
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  console.log("DiplomaRegistry deployed to:", address);
  console.log("Default admin / initial issuer:", deployer.address);

  await registry.addIssuer(deployer.address);
  console.log("Deployer granted ISSUER_ROLE");

  const network = await hre.ethers.provider.getNetwork();
  console.log("Chain ID:", network.chainId.toString());

  fs.mkdirSync(path.join(__dirname, "..", "web", "src"), { recursive: true });
  fs.writeFileSync(
    path.join(__dirname, "..", "web", "src", "deployment.json"),
    JSON.stringify({
      address,
      chainId: network.chainId.toString(),
      network: network.name
    }, null, 2)
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
