import type {
  AgentTrackingMemberInsight,
  AgentTrackingMemberSeat
} from '@metorial/module-agent-tracking-query';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/module-agent-tracking-query', () => ({
  maxDistinctCount: 10_000,
  maxInsightMembers: 2000,
  memberInsightsFlags: [
    'model_share',
    'high_effort',
    'fast_mode',
    'outdated_models',
    'low_cache_hit_rate',
    'low_usage_seat'
  ],
  memberInsightsGroups: ['models', 'practices', 'seat'],
  memberWindowDays: 400,
  outdatedModelStatuses: ['deprecated', 'retired'],
  requestRecordDays: 90,
  seatRecommendationActions: ['move_to_standard'],
  seatRecommendationConfidenceMinimums: {
    high: { reportingDays: 21, usageDays: 5 },
    medium: { reportingDays: 7, usageDays: 2 }
  },
  seatRecommendationConfidences: ['low', 'medium', 'high']
}));

import { v1AgentTrackingMemberInsightsPresenter } from './agentTrackingMemberInsights';

let context = {
  apiVersion: 'mt_2025_01_01_dashboard',
  accessType: 'user_auth_token'
} as const;

let cost = {
  totalMicros: 5000,
  billedMicros: null,
  estimatedMicros: 5000,
  isEstimate: true,
  reportedByClientMicros: null,
  listPriceMicros: 5000,
  requestsWithoutCost: 0,
  requestsWithoutListPrice: 0
};

let item = (id: string, seat: AgentTrackingMemberSeat | null): AgentTrackingMemberInsight => ({
  id,
  rank: 1,
  cost,
  share: 1,
  sessions: 1,
  requests: 2,
  lastActivityAt: null,
  models: null,
  practices: null,
  seat,
  flags: seat?.recommendation ? ['low_usage_seat'] : [],
  member: {
    id,
    name: id,
    email: null,
    emails: [],
    matched: false,
    consumer: null,
    needsReview: false
  }
});

let present = (items: AgentTrackingMemberInsight[]) =>
  v1AgentTrackingMemberInsightsPresenter
    .present(
      {
        insights: {
          range: {
            preset: 'last_30_days',
            from: new Date('2026-11-01T00:00:00Z'),
            to: new Date('2026-12-01T00:00:00Z'),
            timeZone: 'UTC'
          },
          include: ['seat'],
          list: { items, pagination: { hasNextPage: false, hasPreviousPage: false } },
          truncated: false,
          summary: {
            cost,
            requests: 2,
            sessions: 1,
            activeMembers: 1,
            countsCapped: false,
            unattributedCostMicros: 0,
            members: items.length,
            flagCounts: {
              model_share: null,
              high_effort: null,
              fast_mode: null,
              outdated_models: null,
              low_cache_hit_rate: null,
              low_usage_seat: 1
            },
            models: null,
            practices: null,
            seat: { unknownSeatMembers: 0 },
            requestRecordsClipped: false
          }
        }
      },
      context
    )
    .run();

describe('agent tracking member insights presenter', () => {
  it('presents the seat with its days of usage and recommendation', async () => {
    let presented = await present([
      item('aten_ada', {
        seat: 'premium',
        plan: 'team',
        listPriceMicros: 5000,
        usageDays: 6,
        reportingDays: 24,
        recommendation: { action: 'move_to_standard', confidence: 'high' }
      }),
      item('aten_bob', {
        seat: 'standard',
        plan: 'team',
        listPriceMicros: 5000,
        usageDays: null,
        reportingDays: null,
        recommendation: null
      }),
      item('aten_cat', null)
    ]);

    expect(presented.items.map(entry => entry.seat)).toEqual([
      {
        seat: 'premium',
        plan: 'team',
        list_price_micros: 5000,
        usage_days: 6,
        reporting_days: 24,
        recommendation: { action: 'move_to_standard', confidence: 'high' }
      },
      {
        seat: 'standard',
        plan: 'team',
        list_price_micros: 5000,
        usage_days: null,
        reporting_days: null,
        recommendation: null
      },
      null
    ]);
  });
});
