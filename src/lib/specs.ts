import type { PackTypeId, Spec } from '../data/types'

export const SPEC_PREFIX: Record<PackTypeId, string> = { pouch: 'SUP', flowwrap: 'FLW', carton: 'CTN', rigid: 'RGD', tray: 'TRY', label: 'LBL', shipper: 'SHP' }

export function nextCode(specs: Spec[], type: PackTypeId) {
  const p = SPEC_PREFIX[type]
  const n = specs.filter((s) => s.code.startsWith(p)).reduce((a, s) => Math.max(a, Number(s.code.split('-')[1]) || 0), 0) + 1
  return `${p}-${String(n).padStart(2, '0')}`
}
