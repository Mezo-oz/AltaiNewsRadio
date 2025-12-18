"use strict";
/**
 * Date utilities for newsletter scheduling
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getISOWeek = getISOWeek;
exports.getWeekStart = getWeekStart;
exports.daysAgo = daysAgo;
/**
 * Get ISO week string in format YYYY-WW
 * Used for preventing duplicate newsletter sends
 */
function getISOWeek(date = new Date()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-${String(week).padStart(2, '0')}`;
}
/**
 * Get start of current week (Monday 00:00 UTC)
 */
function getWeekStart(date = new Date()) {
    const d = new Date(date);
    const day = d.getUTCDay();
    const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
    d.setUTCDate(diff);
    d.setUTCHours(0, 0, 0, 0);
    return d;
}
/**
 * Get date N days ago
 */
function daysAgo(n) {
    return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}
//# sourceMappingURL=utils-date.js.map