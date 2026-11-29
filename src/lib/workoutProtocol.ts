// Plan-level warm-up / mobility / cool-down protocols are stored as JSONB and
// have been written by the AI generator and the plan materialiser since they
// existed, but no screen rendered them. They arrive as a string, an array of
// strings, or an array of small objects, so one reader keeps every surface
// honest about the same shape.

function label(key: string): string {
  const words = key.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function protocolLines(value: unknown): string[] {
  if (value == null) return [];
  if (typeof value === 'string') {
    const text = value.trim();
    return text ? [text] : [];
  }
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(protocolLines);
  if (typeof value === 'object') {
    const row = value as Record<string, unknown>;
    const title = row.name ?? row.label ?? row.title ?? row.exercise;
    if (title != null && String(title).trim()) {
      const detail = Object.entries(row)
        .filter(([key]) => !['name', 'label', 'title', 'exercise'].includes(key))
        .map(([key, v]) => `${label(key)} ${Array.isArray(v) ? v.join(', ') : String(v)}`)
        .join(' · ');
      return [detail ? `${String(title)} — ${detail}` : String(title)];
    }
    return Object.entries(row).flatMap(([key, v]) => {
      const lines = protocolLines(v);
      return lines.length ? [`${label(key)}: ${lines.join(', ')}`] : [];
    });
  }
  return [String(value)];
}
