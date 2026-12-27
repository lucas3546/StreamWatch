export default function formatBytes(
  bytes: number,
  decimals: number = 2,
): string {
  const units = ["Bytes", "KB", "MB", "GB", "TB", "PB"];
  let value = bytes;
  let unit = 0;

  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }

  return `${Number(value.toFixed(decimals))} ${units[unit]}`;
}
