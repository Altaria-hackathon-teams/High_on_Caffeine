// contracts/scripts/deploy.js
// Run from the contracts/ directory:
//   npx hardhat run scripts/deploy.js --network sepolia

const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying AuditCertificate with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH");

  // Deploy
  const AuditCertificate = await ethers.getContractFactory("AuditCertificate");
  const contract = await AuditCertificate.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("AuditCertificate deployed to:", address);

  // ── Save address to project root (two levels up from contracts/scripts/) ──
  const rootDir = path.join(__dirname, "..", "..");
  const addrPath = path.join(rootDir, "deployed_address.txt");
  fs.writeFileSync(addrPath, address, "utf8");
  console.log("Address saved to:", addrPath);

  // ── Copy ABI to backend/contract_abi.json ─────────────────────────────────
  const artifactPath = path.join(
    __dirname,
    "..",
    "artifacts",
    "contracts",
    "AuditCertificate.sol",
    "AuditCertificate.json"
  );

  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    const abiPath = path.join(rootDir, "backend", "contract_abi.json");
    fs.writeFileSync(abiPath, JSON.stringify(artifact.abi, null, 2), "utf8");
    console.log("ABI saved to:", abiPath);
  } else {
    console.warn("Artifact not found — run `npx hardhat compile` first.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
