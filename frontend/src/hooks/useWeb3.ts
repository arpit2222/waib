import { useState, useEffect } from 'react';

// CAMP Network contract address for minting profiles
const CONTRACT_ADDRESS = '0x324da0250e413dc21837a45d81166a97b0493ce0';

// Contract ABI - mintProfile function
const CONTRACT_ABI = [
  {
    name: 'mintProfile',
    type: 'function',
    inputs: [
      { name: '_tokenURI', type: 'string' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
];

interface Web3State {
  account: string | null;
  isConnected: boolean;
}

interface TransactionReceipt {
  transactionHash: string;
  blockNumber: string;
  status: string;
  from?: string;
  to?: string;
  gasUsed?: string;
}

// Helper function to encode function call data
function encodeFunctionCall(functionName: string, params: any[]): string {
  // Function selector for mintProfile(string)
  const selector = '0x3a9e8b2f'; // keccak256 hash of "mintProfile(string)" truncated to 4 bytes
  
  // Encode parameter (single string)
  const [tokenURI] = params;
  
  // Convert string to hex
  const tokenURIHex = stringToHex(tokenURI);
  
  // ABI encoding for one string parameter
  // Offset for string (32 bytes = 0x20)
  const offset = padLeft('20', 64);
  
  // Encode string
  const tokenURILength = Math.ceil(tokenURIHex.length / 2);
  const tokenURILengthHex = padLeft(tokenURILength.toString(16), 64);
  const tokenURIPadded = padRight(tokenURIHex, Math.ceil(tokenURIHex.length / 64) * 64);
  
  return selector + offset + tokenURILengthHex + tokenURIPadded;
}

function stringToHex(str: string): string {
  let hex = '';
  for (let i = 0; i < str.length; i++) {
    const charCode = str.charCodeAt(i);
    hex += charCode.toString(16).padStart(2, '0');
  }
  return hex;
}

function padLeft(str: string, length: number): string {
  return str.padStart(length, '0');
}

function padRight(str: string, length: number): string {
  return str.padEnd(length, '0');
}

export function useWeb3() {
  const [web3State, setWeb3State] = useState<Web3State>({
    account: null,
    isConnected: false,
  });

  useEffect(() => {
    const initWeb3 = async () => {
      if (typeof window.ethereum !== 'undefined') {
        try {
          const accounts = await window.ethereum.request({ 
            method: 'eth_accounts' 
          });
          
          if (accounts.length > 0) {
            setWeb3State({
              account: accounts[0],
              isConnected: true,
            });
          }
        } catch (error) {
          console.error('Error initializing Web3:', error);
        }
      }
    };

    initWeb3();

    // Listen for account changes
    if (window.ethereum) {
      const handleAccountsChanged = (accounts: string[]) => {
        if (accounts.length === 0) {
          setWeb3State({
            account: null,
            isConnected: false,
          });
        } else {
          setWeb3State({
            account: accounts[0],
            isConnected: true,
          });
        }
      };

      const handleChainChanged = () => {
        window.location.reload();
      };

      window.ethereum.on('accountsChanged', handleAccountsChanged);
      window.ethereum.on('chainChanged', handleChainChanged);

      return () => {
        if (window.ethereum.removeListener) {
          window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
          window.ethereum.removeListener('chainChanged', handleChainChanged);
        }
      };
    }
  }, []);

  const connectWallet = async () => {
    if (typeof window.ethereum === 'undefined') {
      throw new Error('MetaMask is not installed. Please install MetaMask to continue.');
    }

    try {
      const accounts = await window.ethereum.request({ 
        method: 'eth_requestAccounts' 
      });

      setWeb3State({
        account: accounts[0],
        isConnected: true,
      });

      return accounts[0];
    } catch (error: any) {
      console.error('Error connecting wallet:', error);
      if (error.code === 4001) {
        throw new Error('Connection request rejected. Please approve the connection in MetaMask.');
      } else if (error.code === -32002) {
        throw new Error('Connection request already pending. Please check MetaMask.');
      }
      throw new Error(error.message || 'Failed to connect wallet');
    }
  };

  const mintProfile = async (tokenURI: string) => {
    if (!web3State.account) {
      throw new Error('Wallet not connected. Please connect your wallet first.');
    }

    if (typeof window.ethereum === 'undefined') {
      throw new Error('MetaMask is not installed. Please install MetaMask to continue.');
    }

    try {
      // Encode the function call
      const data = encodeFunctionCall('mintProfile', [tokenURI]);

      // Send transaction
      const txHash = await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from: web3State.account,
            to: CONTRACT_ADDRESS,
            data: data,
            gas: '0x30D40', // 200000 in hex
          },
        ],
      });

      // Wait for transaction confirmation
      let receipt: TransactionReceipt | null = null;
      let attempts = 0;
      const maxAttempts = 60; // Wait up to 60 seconds

      while (receipt === null && attempts < maxAttempts) {
        try {
          const result = await window.ethereum.request({
            method: 'eth_getTransactionReceipt',
            params: [txHash],
          });
          
          if (result !== null) {
            receipt = result as TransactionReceipt;
          }
        } catch (error) {
          console.log('Waiting for transaction confirmation...');
        }

        if (receipt === null) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          attempts++;
        }
      }

      if (receipt === null) {
        throw new Error('Transaction confirmation timeout. The transaction may still be pending on the network.');
      }

      if (receipt.status === '0x0') {
        throw new Error('Transaction failed on the blockchain. Please check your wallet and try again.');
      }

      return {
        transactionHash: txHash,
        blockNumber: receipt.blockNumber,
        status: receipt.status,
      };
    } catch (error: any) {
      console.error('Error minting profile:', error);
      
      // Enhanced error handling with specific messages
      if (error.code === 4001) {
        throw new Error('Transaction rejected by user. Please approve the transaction in MetaMask to continue.');
      } else if (error.code === -32603) {
        throw new Error('Internal error. Please check your wallet balance and network connection.');
      } else if (error.code === -32002) {
        throw new Error('Transaction request already pending. Please check MetaMask.');
      } else if (error.message && error.message.includes('insufficient funds')) {
        throw new Error('Insufficient funds in your wallet to complete the transaction.');
      } else if (error.message && error.message.includes('nonce')) {
        throw new Error('Transaction nonce error. Please reset your MetaMask account or try again.');
      } else if (error.message && error.message.includes('gas')) {
        throw new Error('Gas estimation failed. The transaction may fail or require more gas.');
      } else if (error.message && error.message.includes('network')) {
        throw new Error('Network error. Please check your connection and ensure you are on the correct network.');
      }
      
      throw new Error(error.message || 'Failed to mint profile NFT on blockchain');
    }
  };

  return {
    ...web3State,
    connectWallet,
    mintProfile,
  };
}

// Extend Window interface for ethereum
declare global {
  interface Window {
    ethereum?: any;
  }
}
