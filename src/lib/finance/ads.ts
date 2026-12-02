// Реклама и продвижение: стоимость размещений.
// Чистые функции; прайс описан в docs/domain/financial-model.md
// (раздел «Реклама и продвижение»). Биллинг кампаний SUPPLIER и
// продвижение кондитеров используют одну и ту же сетку.

import { ADS_CPM_KOPECKS, ADS_PLACEMENTS, type PlacementType } from './config'

export interface CampaignCostInput {
  placement: PlacementType
  /** Для фикс-размещений: количество единиц (дней/недель) */
  units?: number
  /** Для CPM_SLOT: заказанное количество показов */
  impressions?: number
}

export interface CampaignCostResult {
  /** Стоимость кампании, копейки */
  costKopecks: number
  /** Модель биллинга */
  model: 'FIX' | 'CPM'
}

export function calcCampaignCost(input: CampaignCostInput): CampaignCostResult {
  if (input.placement === 'CPM_SLOT') {
    const impressions = Math.round(input.impressions ?? 0)
    if (impressions <= 0) {
      throw new Error('finance: impressions должен быть положительным для CPM_SLOT')
    }
    const blocks = Math.ceil(impressions / 1000)
    return { costKopecks: blocks * ADS_CPM_KOPECKS, model: 'CPM' }
  }
  const placement = ADS_PLACEMENTS[input.placement]
  const units = Math.round(input.units ?? 0)
  if (units <= 0) {
    throw new Error(`finance: units должен быть положительным для ${input.placement}`)
  }
  return { costKopecks: placement.priceKopecks * units, model: 'FIX' }
}
