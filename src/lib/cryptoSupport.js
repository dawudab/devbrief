/**
 * DevBrief crypto support addresses. Network ids match shared/contributions.js CRYPTO_NETWORKS
 * (validated server-side by submitCryptoContribution). Accent classes are static so Tailwind keeps them.
 */
const EVM_ADDRESS = '0x6e24566C4f8317Ec3A7c377778a2eDCB73C4B854';

export const CRYPTO_SUPPORT_OPTIONS = [
  {
    id: 'arb_usd',
    label: 'ARB USD',
    networkName: 'Arbitrum One',
    asset: 'USDC / USDT',
    address: EVM_ADDRESS,
    accent: {
      selected: 'bg-sky-50 ring-2 ring-sky-500 dark:bg-sky-500/10 dark:ring-sky-400',
      pill: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/30',
      chip: 'bg-sky-600 text-white ring-sky-600',
    },
  },
  {
    id: 'eth_usd',
    label: 'ETH USD',
    networkName: 'Ethereum Mainnet',
    asset: 'ETH / USDC',
    address: EVM_ADDRESS,
    accent: {
      selected: 'bg-indigo-50 ring-2 ring-indigo-500 dark:bg-indigo-500/10 dark:ring-indigo-400',
      pill: 'bg-indigo-50 text-indigo-800 ring-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-200 dark:ring-indigo-500/30',
      chip: 'bg-indigo-600 text-white ring-indigo-600',
    },
  },
  {
    id: 'usdt_eth',
    label: 'USDT ETH',
    networkName: 'Ethereum (ERC-20)',
    asset: 'USDT',
    address: EVM_ADDRESS,
    accent: {
      selected: 'bg-emerald-50 ring-2 ring-emerald-500 dark:bg-emerald-500/10 dark:ring-emerald-400',
      pill: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/30',
      chip: 'bg-emerald-600 text-white ring-emerald-600',
    },
  },
  {
    id: 'btc',
    label: 'BTC',
    networkName: 'Bitcoin',
    asset: 'BTC',
    address: 'bc1qsytmvu8ph50twvlxz9a8tnmr9qvw9lgkvj8p40',
    accent: {
      selected: 'bg-orange-50 ring-2 ring-orange-500 dark:bg-orange-500/10 dark:ring-orange-400',
      pill: 'bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-200 dark:ring-orange-500/30',
      chip: 'bg-orange-600 text-white ring-orange-600',
    },
  },
  {
    id: 'tao',
    label: 'TAO',
    networkName: 'Bittensor',
    asset: 'TAO',
    address: '5EpuoQUDHHJ5KWcfNQTRkAAxFaqGNRvFSeg7hHBH6KdJVqVK',
    accent: {
      selected: 'bg-slate-100 ring-2 ring-slate-800 dark:bg-slate-700/40 dark:ring-slate-300',
      pill: 'bg-slate-100 text-slate-800 ring-slate-300 dark:bg-slate-700/40 dark:text-slate-100 dark:ring-slate-600',
      chip: 'bg-slate-900 text-white ring-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:ring-slate-100',
    },
  },
];

export const SUPPORT_AMOUNTS = [10, 25, 50, 100];

/** High error-correction (H) so the centered network badge never breaks scanning. */
export function qrCodeUrl(data) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=8&ecc=H&data=${encodeURIComponent(data)}`;
}

export function shortAddress(address) {
  return address.length > 16 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;
}
