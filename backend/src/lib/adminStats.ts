const DAY = 86_400_000;
const VIETNAM_OFFSET = 7 * 3_600_000;
const LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// 30 calendar days in Vietnam, including the current partial day.
export function callHistory(now: Date) {
  const end = (Math.floor((now.getTime() + VIETNAM_OFFSET) / DAY) + 1) * DAY - VIETNAM_OFFSET;
  const start = end - 30 * DAY;
  const days = Array.from({ length: 30 }, (_, i) => {
    const local = new Date(start + i * DAY + VIETNAM_OFFSET);
    return { date: local.toISOString().slice(0, 10), d: LABELS[local.getUTCDay()], v: 0, successes: 0, tokens: 0, ms: 0 };
  });
  return {
    since: new Date(start),
    summarize(logs: { created_at: Date; is_success?: boolean; tokens_est?: number; response_ms?: number }[]) {
      const dailyCalls = days.map(day => ({ ...day }));
      for (const log of logs) {
        const index = Math.floor((log.created_at.getTime() - start) / DAY);
        const day = dailyCalls[index];
        if (!day) continue;
        day.v++;
        day.successes += Number(!!log.is_success);
        day.tokens += log.tokens_est ?? 0;
        day.ms += log.response_ms ?? 0;
      }
      return { dailyCalls, weeklyCalls: dailyCalls.slice(-7), previousWeek: dailyCalls.slice(-14, -7) };
    },
  };
}
