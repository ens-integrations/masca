import { getDidKeyResolver as didKeyResolver } from '@blockchain-lab-um/did-provider-key';
import {
  createAgent,
  type ICredentialVerifier,
  type IDIDManager,
  type IKeyManager,
  type IResolver,
  type TAgent,
} from '@veramo/core';
import { CredentialIssuerEIP712 } from '@veramo/credential-eip712';
import {
  CredentialPlugin,
  type ICredentialIssuer,
} from '@veramo/credential-w3c';
import {
  AbstractDIDStore,
  DIDManager,
  MemoryDIDStore,
} from '@veramo/did-manager';
import { EthrDIDProvider } from '@veramo/did-provider-ethr';
import {
  getDidPkhResolver as didPkhResolver,
  PkhDIDProvider,
} from '@veramo/did-provider-pkh';
import { DIDResolverPlugin } from '@veramo/did-resolver';
import {
  KeyManager,
  MemoryKeyStore,
  MemoryPrivateKeyStore,
} from '@veramo/key-manager';
import { KeyManagementSystem } from '@veramo/kms-local';
import { Resolver } from 'did-resolver';
import {
  type ProviderConfiguration,
  getResolver as didEnsResolver,
} from 'ens-did-resolver';
import { isError, JsonRpcProvider } from 'ethers';
import { getResolver as didEthrResolver } from 'ethr-did-resolver';

export type Agent = TAgent<
  IDIDManager &
    IKeyManager &
    IResolver &
    ICredentialVerifier &
    ICredentialIssuer
>;

// `getResolver` throws when a name has no resolver, but `ens-did-resolver` expects `null`
class EnsJsonRpcProvider extends JsonRpcProvider {
  async getResolver(name: string) {
    try {
      return await super.getResolver(name);
    } catch (error) {
      if (
        isError(error, 'CALL_EXCEPTION') &&
        error.revert?.name === 'ResolverNotFound'
      ) {
        return null;
      }
      throw error;
    }
  }
}

// This any is here, because `@veramo/did-provider-ethr` can resolve a different `ethers`
// version, with an incompatible `Provider` type
const networks: any = [
  {
    name: '',
    provider: new EnsJsonRpcProvider(
      process.env.MAINNET_RPC_URL || 'https://mainnet.infura.io/v3/'
    ),
  },
  {
    name: 'mainnet',
    provider: new EnsJsonRpcProvider(
      process.env.MAINNET_RPC_URL || 'https://mainnet.infura.io/v3/'
    ),
  },
  {
    name: 'sepolia',
    provider: new EnsJsonRpcProvider(
      process.env.SEPOLIA_RPC_URL || 'https://sepolia.infura.io/v3/'
    ),
    chainId: '0xaa36a7',
  },
];

export const getAgent = async (): Promise<Agent> => {
  const agent = createAgent<
    IDIDManager &
      IKeyManager &
      IResolver &
      ICredentialIssuer &
      ICredentialVerifier
  >({
    plugins: [
      new CredentialPlugin(),
      new CredentialIssuerEIP712(),
      new DIDManager({
        store: new MemoryDIDStore(),
        defaultProvider: 'did:pkh',
        providers: {
          'did:ethr': new EthrDIDProvider({
            defaultKms: 'local',
            networks,
          }),
          'did:pkh': new PkhDIDProvider({
            defaultKms: 'local',
            chainId: '0x01',
          }),
        },
      }),
      new KeyManager({
        store: new MemoryKeyStore(),
        kms: {
          local: new KeyManagementSystem(new MemoryPrivateKeyStore()),
        },
      }),
      new DIDResolverPlugin({
        resolver: new Resolver({
          ...didEthrResolver({ networks }),
          ...didPkhResolver(),
          ...didKeyResolver(),
          ...didEnsResolver({
            networks: networks as unknown as ProviderConfiguration[],
          }),
        }),
      }),
    ],
  });

  return agent;
};
