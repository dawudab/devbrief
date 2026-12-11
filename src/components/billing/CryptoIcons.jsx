/**
 * Compact inline SVG marks for the crypto support networks (simplified, monochrome-on-color glyphs).
 * All are 32×32 viewBox, decorative (aria-hidden) — the network name is always rendered as text next to them.
 */
function Circle({ fill, children, className }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="16" fill={fill} />
      {children}
    </svg>
  );
}

export function ArbitrumIcon({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <path d="M16 1.5 28.6 8.75v14.5L16 30.5 3.4 23.25V8.75Z" fill="#213147" />
      <path d="M16 4.6 25.9 10.3v11.4L16 27.4 6.1 21.7V10.3Z" fill="none" stroke="#9DCCED" strokeWidth="1.3" />
      <path d="m17.6 10.2 5.6 9.7-2.3 1.3-4.6-8Z" fill="#28A0F0" />
      <path d="m14.4 10.2-6 10.5 2.3 1.3 4.9-8.6ZM13 22l1.6-2.8h2.8L19 22Z" fill="#fff" />
    </svg>
  );
}

export function EthereumIcon({ className }) {
  return (
    <Circle fill="#627EEA" className={className}>
      <path d="M16.5 4v8.87l7.5 3.35Z" fill="#fff" fillOpacity=".6" />
      <path d="M16.5 4 9 16.22l7.5-3.35Z" fill="#fff" />
      <path d="M16.5 21.97V28L24 17.62Z" fill="#fff" fillOpacity=".6" />
      <path d="M16.5 28v-6.03L9 17.62Z" fill="#fff" />
      <path d="m16.5 20.57 7.5-4.35-7.5-3.35Z" fill="#fff" fillOpacity=".2" />
      <path d="m9 16.22 7.5 4.35v-7.7Z" fill="#fff" fillOpacity=".6" />
    </Circle>
  );
}

export function TetherIcon({ className }) {
  return (
    <Circle fill="#26A17B" className={className}>
      <path
        d="M17.9 17.3v-.01c-.1.01-.68.04-1.94.04-1.01 0-1.72-.03-1.97-.04v.01c-3.89-.17-6.79-.85-6.79-1.66 0-.8 2.9-1.48 6.79-1.66v2.65c.25.02.98.06 1.99.06 1.21 0 1.81-.05 1.92-.06v-2.64c3.88.17 6.77.85 6.77 1.65 0 .81-2.89 1.49-6.77 1.66m0-3.6v-2.37h5.41V7.72H8.59v3.61H14v2.37c-4.4.2-7.7 1.07-7.7 2.11s3.3 1.91 7.7 2.12v7.59h3.9v-7.59c4.39-.2 7.68-1.07 7.68-2.11s-3.29-1.91-7.68-2.11"
        fill="#fff"
      />
    </Circle>
  );
}

export function BitcoinIcon({ className }) {
  return (
    <Circle fill="#F7931A" className={className}>
      <path
        d="M23.19 14.02c.31-2.1-1.29-3.23-3.48-3.98l.71-2.85-1.74-.43-.69 2.77c-.46-.11-.93-.22-1.4-.33l.7-2.79-1.74-.43-.71 2.84c-.38-.09-.75-.17-1.11-.26v-.01l-2.4-.6-.46 1.85s1.29.3 1.26.31c.7.18.83.64.81 1.01l-.81 3.25c.05.01.11.03.18.06l-.18-.05-1.14 4.55c-.09.21-.3.53-.79.41.02.03-1.26-.31-1.26-.31l-.86 1.99 2.26.56c.42.11.83.22 1.24.32l-.72 2.88 1.74.43.71-2.85c.48.13.94.25 1.39.36l-.71 2.84 1.74.43.72-2.88c2.97.56 5.2.34 6.14-2.35.76-2.16-.04-3.41-1.6-4.22 1.14-.26 2-1.01 2.23-2.56Zm-3.98 5.58c-.54 2.16-4.18.99-5.36.7l.96-3.83c1.18.29 4.96.88 4.4 3.13Zm.54-5.61c-.49 1.97-3.52.97-4.5.72l.87-3.48c.98.25 4.14.7 3.63 2.76Z"
        fill="#fff"
      />
    </Circle>
  );
}

export function BittensorIcon({ className }) {
  return (
    <Circle fill="#111111" className={className}>
      <path d="M9 10.5h14v2.6h-5.6v7.1c0 1.1.6 1.6 1.6 1.6h1.6v2.7h-2.5c-2.6 0-3.8-1.4-3.8-3.8v-7.6H9Z" fill="#fff" />
    </Circle>
  );
}

const ICONS = {
  arb_usd: ArbitrumIcon,
  eth_usd: EthereumIcon,
  usdt_eth: TetherIcon,
  btc: BitcoinIcon,
  tao: BittensorIcon,
};

/** Network mark by support-network id (see src/lib/cryptoSupport.js). */
export function CryptoNetworkIcon({ id, className }) {
  const Icon = ICONS[id] || BitcoinIcon;
  return <Icon className={className} />;
}
