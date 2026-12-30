import { getLocalDateKey, getLastNDaysKeys, shiftDateKey } from './dateUtils';

export const SHARED_MILESTONES = [
  { id: '10h', hours: 10, title: 'First 10 hours', description: 'Building the rhythm together.' },
  { id: '25h', hours: 25, title: '25 hours together', description: 'A quarter-century of shared focus.' },
  { id: '50h', hours: 50, title: '50 hours together', description: 'Steady, consistent, unstoppable.' },
  { id: '100h', hours: 100, title: '100 hours together', description: 'Century club — deep work partners.' },
];

/**
 * Calculates consecutive day streak ending today or yesterday.
 */
export function calculateStreak(dateMinutesMap) {
  const todayKey = getLocalDateKey();
  const hasToday = (dateMinutesMap[todayKey] || 0) > 0;
  let cursor = hasToday ? todayKey : shiftDateKey(todayKey, -1);
  let streak = 0;

  while ((dateMinutesMap[cursor] || 0) > 0) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
    if (streak > 1000) break;
  }

  return streak;
}

/**
 * Aggregates raw dailyStats docs into user maps, date maps, streaks, and totals.
 */
export function summarizeDailyStats(statsDocs = [], currentUid, partnerUid = null) {
  const todayKey = getLocalDateKey();
  const combinedByDate = {};
  const userByDate = {};
  const partnerByDate = {};

  let combinedTotalMinutes = 0;
  let combinedTotalSessions = 0;
  let userTotalMinutes = 0;
  let userTotalSessions = 0;
  let partnerTotalMinutes = 0;
  let partnerTotalSessions = 0;

  let todayUserMinutes = 0;
  let todayUserSessions = 0;
  let todayPartnerMinutes = 0;
  let todayPartnerSessions = 0;

  for (const row of statsDocs) {
    const mins = Number(row.focusMinutes) || 0;
    const sess = Number(row.completedSessions) || 0;
    const dateKey = row.date;
    if (!dateKey) continue;

    combinedByDate[dateKey] = (combinedByDate[dateKey] || 0) + mins;
    combinedTotalMinutes += mins;
    combinedTotalSessions += sess;

    if (row.userId === currentUid) {
      userByDate[dateKey] = (userByDate[dateKey] || 0) + mins;
      userTotalMinutes += mins;
      userTotalSessions += sess;
      if (dateKey === todayKey) {
        todayUserMinutes += mins;
        todayUserSessions += sess;
      }
    } else if (!partnerUid || row.userId === partnerUid) {
      partnerByDate[dateKey] = (partnerByDate[dateKey] || 0) + mins;
      partnerTotalMinutes += mins;
      partnerTotalSessions += sess;
      if (dateKey === todayKey) {
        todayPartnerMinutes += mins;
        todayPartnerSessions += sess;
      }
    }
  }

  // Longest study day (combined)
  let longestDay = { date: null, minutes: 0 };
  for (const [date, mins] of Object.entries(combinedByDate)) {
    if (mins > longestDay.minutes) {
      longestDay = { date, minutes: mins };
    }
  }

  const userStreak = calculateStreak(userByDate);
  const sharedStreak = calculateStreak(combinedByDate);

  // Weekly series (last 7 days)
  const weeklyKeys = getLastNDaysKeys(7);
  const weekly = {
    keys: weeklyKeys,
    userMinutes: weeklyKeys.map((k) => userByDate[k] || 0),
    partnerMinutes: weeklyKeys.map((k) => partnerByDate[k] || 0),
    combinedMinutes: weeklyKeys.map((k) => combinedByDate[k] || 0),
  };
  weekly.totalMinutes = weekly.combinedMinutes.reduce((a, b) => a + b, 0);

  // Monthly series (last 30 days)
  const monthlyKeys = getLastNDaysKeys(30);
  const monthly = {
    keys: monthlyKeys,
    userMinutes: monthlyKeys.map((k) => userByDate[k] || 0),
    partnerMinutes: monthlyKeys.map((k) => partnerByDate[k] || 0),
    combinedMinutes: monthlyKeys.map((k) => combinedByDate[k] || 0),
  };
  monthly.totalMinutes = monthly.combinedMinutes.reduce((a, b) => a + b, 0);
  monthly.avgDailyMinutes = monthly.totalMinutes / 30;

  return {
    todayKey,
    todayUserMinutes,
    todayUserSessions,
    todayPartnerMinutes,
    todayPartnerSessions,
    todayCombinedMinutes: todayUserMinutes + todayPartnerMinutes,
    todayCombinedSessions: todayUserSessions + todayPartnerSessions,
    userTotalMinutes,
    userTotalSessions,
    partnerTotalMinutes,
    partnerTotalSessions,
    combinedTotalMinutes,
    combinedTotalHours: combinedTotalMinutes / 60,
    combinedTotalSessions,
    userStreak,
    sharedStreak,
    longestDay,
    weekly,
    monthly,
  };
}

export function computeMilestones(combinedTotalMinutes = 0) {
  const hours = combinedTotalMinutes / 60;
  return SHARED_MILESTONES.map((milestone) => ({
    ...milestone,
    currentHours: hours,
    unlocked: hours >= milestone.hours,
    progressPct: Math.min(100, Math.round((hours / milestone.hours) * 100)),
  }));
}
