import { format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import type { MatchStatus, TicketStatus, Urgency } from '../data/types'

export const STATUS_LABEL: Record<TicketStatus, string> = {
  priced: 'Priced',
  review: 'With procurement',
  quoted: 'Quoted',
  ordered: 'PO raised',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export const STATUS_TONE: Record<TicketStatus, 'ok' | 'cyan' | 'ink' | 'muted' | 'near'> = {
  priced: 'ok',
  review: 'cyan',
  quoted: 'near',
  ordered: 'ink',
  delivered: 'muted',
  cancelled: 'muted',
}

export const MATCH_LABEL: Record<MatchStatus, string> = {
  standard: 'Standard spec',
  near: 'Close to standard',
  custom: 'Not on the menu',
}

export const URGENCY_LABEL: Record<Urgency, string> = {
  urgent: 'Urgent',
  tight: 'Tight',
  planned: 'Planned',
}

export const OUTCOME_LABEL = {
  standard: 'Self-served',
  switched: 'Switched to standard',
  custom: 'Procurement quote',
} as const

export const fmtDate = (iso: string) => format(parseISO(iso), 'd MMM yyyy')
export const fmtDay = (iso: string) => format(parseISO(iso), 'd MMM')
export const fmtDateTime = (iso: string) => format(parseISO(iso), "d MMM, HH:mm")
export const ago = (iso: string) => formatDistanceToNowStrict(parseISO(iso), { addSuffix: true })
