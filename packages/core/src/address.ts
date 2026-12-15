// A reader's or sign-in attempt's address, bucketed for counting: services
// hand out /64 networks to one customer, so an IPv6 address is counted by
// its first four groups, and every address in that network shares a bucket.

/** An IPv6 address's eight groups, or undefined when it is not one. */
export const ipv6Groups = (text: string): Array<number> | undefined => {
  const address = text
    .trim()
    .toLowerCase()
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .split('%')[0];

  if (address === undefined || !address.includes(':')) return undefined;

  const halves = address.split('::');

  if (halves.length > 2) return undefined;

  const side = (half: string | undefined) =>
    half === undefined || half === ''
      ? []
      : half.split(':').map(group => Number.parseInt(group, 16));
  const left = side(halves[0]);
  const right = halves.length === 2 ? side(halves[1]) : [];
  const padding = 8 - left.length - right.length;

  if (padding < 0) return undefined;

  const groups = [
    ...left,
    ...Array.from({ length: padding }, () => 0),
    ...right
  ];

  return groups.length === 8 &&
    groups.every(group => group >= 0 && group <= 0xffff)
    ? groups
    : undefined;
};

/**
 * The bucket an address is counted in: an IPv4 address as itself, an IPv6
 * address by its /64, and `unknown` when there is no address to count by.
 */
export const addressBucket = (address: string): string => {
  const text = address.trim().toLowerCase();

  if (text === '' || text === 'unknown') return 'unknown';

  // An IPv4-mapped IPv6 address is the IPv4 address it carries.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(text);

  if (mapped?.[1]) return mapped[1];

  const groups = ipv6Groups(text);

  return groups === undefined
    ? text.replace(/^\[/, '').replace(/\]$/, '')
    : groups.slice(0, 4).join(':');
};
