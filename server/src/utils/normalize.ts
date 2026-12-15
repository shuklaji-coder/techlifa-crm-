export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length > 10) {
    // Strip leading country codes like 91 or 0 for Indian/international consistency
    return digits.slice(-10);
  }
  return digits;
}

export function normalizeEmail(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function formatLeadCode(id: number): string {
  return `TL-${String(id).padStart(5, '0')}`;
}

export function nowUtcIso(): string {
  return new Date().toISOString();
}

/**
 * Returns UTC ISO bounds corresponding to a date range in Asia/Kolkata (+05:30).
 * Useful for accurate "Today", "This Week", "This Month", and custom date filters.
 */
export function getIstDateBoundsUtc(
  preset: string,
  customFrom?: string,
  customTo?: string
): { fromIso: string | null; toIso: string | null } {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowUtc = Date.now();
  const nowIst = new Date(nowUtc + IST_OFFSET_MS);

  const istStartOfDayUtc = (year: number, month: number, day: number): string => {
    const utcMs = Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
    return new Date(utcMs).toISOString();
  };

  const istEndOfDayUtc = (year: number, month: number, day: number): string => {
    const utcMs = Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS;
    return new Date(utcMs).toISOString();
  };

  const y = nowIst.getUTCFullYear();
  const m = nowIst.getUTCMonth();
  const d = nowIst.getUTCDate();

  switch (preset) {
    case 'today':
      return {
        fromIso: istStartOfDayUtc(y, m, d),
        toIso: istEndOfDayUtc(y, m, d),
      };
    case 'last_7_days': {
      const startIst = new Date(Date.UTC(y, m, d - 6));
      return {
        fromIso: istStartOfDayUtc(
          startIst.getUTCFullYear(),
          startIst.getUTCMonth(),
          startIst.getUTCDate()
        ),
        toIso: istEndOfDayUtc(y, m, d),
      };
    }
    case 'last_30_days': {
      const startIst = new Date(Date.UTC(y, m, d - 29));
      return {
        fromIso: istStartOfDayUtc(
          startIst.getUTCFullYear(),
          startIst.getUTCMonth(),
          startIst.getUTCDate()
        ),
        toIso: istEndOfDayUtc(y, m, d),
      };
    }
    case 'this_month':
      return {
        fromIso: istStartOfDayUtc(y, m, 1),
        toIso: istEndOfDayUtc(y, m, d),
      };
    case 'custom': {
      let fromIso: string | null = null;
      let toIso: string | null = null;
      if (customFrom) {
        const [fy, fm, fd] = customFrom.split('-').map(Number);
        if (fy && fm && fd) fromIso = istStartOfDayUtc(fy, fm - 1, fd);
      }
      if (customTo) {
        const [ty, tm, td] = customTo.split('-').map(Number);
        if (ty && tm && td) toIso = istEndOfDayUtc(ty, tm - 1, td);
      }
      return { fromIso, toIso };
    }
    case 'all':
    default:
      return { fromIso: null, toIso: null };
  }
}
