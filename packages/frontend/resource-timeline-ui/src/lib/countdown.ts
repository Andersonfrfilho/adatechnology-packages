/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export type Remaining = {
  readonly days: number
  readonly hours: number
  readonly minutes: number
  readonly seconds: number
  readonly isExpired: boolean
}

export function remainingUntil(expiresAt: string, now: Date): Remaining {
  const milliseconds = new Date(expiresAt).getTime() - now.getTime()
  const totalSeconds = Number.isFinite(milliseconds) ? Math.max(0, Math.floor(milliseconds / 1000)) : 0
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    isExpired: totalSeconds === 0,
  }
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** `HH:MM:SS`; acima de 24 h, `N d HH:MM:SS` (o sufixo do dia vem do texto do locale). */
export function formatRemaining(remaining: Remaining, daysSuffix: string): string {
  const clock = `${pad(remaining.hours)}:${pad(remaining.minutes)}:${pad(remaining.seconds)}`
  return remaining.days > 0 ? `${remaining.days} ${daysSuffix} ${clock}` : clock
}
