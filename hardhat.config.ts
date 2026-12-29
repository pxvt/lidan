import type { HardhatUserConfig } from 'hardhat/config';
import '@nomicfoundation/hardhat-toolbox';

const config: HardhatUserConfig = {
  // "london" matches network/qbftConfigFile.json (no PUSH0).
  solidity: { version: '0.8.24', settings: { evmVersion: 'london', optimizer: { enabled: true, runs: 200 } } },
  paths: { tests: './test/contracts' },
  networks: {
    lab: {
      url: process.env.CHAIN_RPC ?? 'http://127.0.0.1:8545',
      accounts: process.env.DEPLOYER_KEY ? [process.env.DEPLOYER_KEY] : [],
      gasPrice: 0,
    },
  },
};
export default config;
