/**
 * DevBrief crypto support addresses. Network ids match shared/contributions.js CRYPTO_NETWORKS
 * (validated server-side by submitCryptoContribution).
 */
const EVM_ADDRESS = '0x6e24566C4f8317Ec3A7c377778a2eDCB73C4B854';

export const CRYPTO_SUPPORT_OPTIONS = [
  { id: 'arb_usd', label: 'ARB USD', asset: 'USDC / USDT', address: EVM_ADDRESS },
  { id: 'eth_usd', label: 'ETH USD', asset: 'ETH / USDC', address: EVM_ADDRESS },
  { id: 'usdt_eth', label: 'USDT ETH', asset: 'USDT (ERC-20)', address: EVM_ADDRESS },
  { id: 'btc', label: 'BTC', asset: 'BTC', address: 'bc1qsytmvu8ph50twvlxz9a8tnmr9qvw9lgkvj8p40' },
  { id: 'tao', label: 'TAO', asset: 'TAO', address: '5EpuoQUDHHJ5KWcfNQTRkAAxFaqGNRvFSeg7hHBH6KdJVqVK' },
];

export function qrCodeUrl(data) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=8&data=${encodeURIComponent(data)}`;
}
