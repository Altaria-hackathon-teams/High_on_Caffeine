// scripts/deploy.js
// Deploys AuditCertificate to the network specified in hardhat.config.js
// After a successful deploy, writes the address to deployed_address.txt
// so the Python backend can load it automatically.

const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying AuditCertificate with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH");

  // Deploy the contract
  const AuditCertificate = await ethers.getContractFactory("AuditCertificate");
  const contract = await AuditCertificate.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("AuditCertificate deployed to:", address);

  // ── Save address so Python can pick it up ──────────────────────────────────
  // Write to the project root (one level above /contracts)
  const outPath = path.join(__dirname, "..", "deployed_address.txt");
  fs.writeFileSync(outPath, address, "utf8");
  console.log("Address saved to:", outPath);

  // ── Also copy the ABI to backend/contract_abi.json ────────────────────────
  const artifactPath = path.join(
    __dirname,
    "..",
    "contracts",
    "artifacts",
    "contracts",
    "AuditCertificate.sol",
    "AuditCertificate.json"
  );

  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    const abiPath = path.join(__dirname, "..", "backend", "contract_abi.json");
    fs.writeFileSync(abiPath, JSON.stringify(artifact.abi, null, 2), "utf8");
    console.log("ABI saved to:", abiPath);
  } else {
    console.warn(
      "Artifact not found at expected path. Run `npx hardhat compile` first."
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
