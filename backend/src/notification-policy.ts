export function inQuietHours(clock: string, start?: string, end?: string) {
  if (!start || !end || start === end) return false;
  return start < end
    ? clock >= start && clock < end
    : clock >= start || clock < end;
}
export function reciprocal(
  a: { _id?: unknown; partnerId?: string | null },
  b: { _id?: unknown; partnerId?: string | null },
) {
  return (
    !!a._id &&
    !!b._id &&
    String(a._id) !== String(b._id) &&
    a.partnerId === String(b._id) &&
    b.partnerId === String(a._id)
  );
}
