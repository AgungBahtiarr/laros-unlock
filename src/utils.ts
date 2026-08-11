export function extractSnKey(sn: string): string {
  const clean = sn.trim();
  return clean.length >= 6 ? clean.slice(-6) : clean;
}

export function extractMacKey(mac: string): string {
  // Remove non-alphanumeric characters (colons, dashes, spaces)
  const clean = mac.replace(/[^a-zA-Z0-9]/g, '');
  return clean.length >= 6 ? clean.slice(-6) : clean;
}

export function isValidIp(ip: string): boolean {
  const ipRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  return ipRegex.test(ip.trim());
}
