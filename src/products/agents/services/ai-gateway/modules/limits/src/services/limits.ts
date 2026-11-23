import { Service } from '@lowerdeck/service';
import { gatewayEventService } from '@mtsrc/ai-gateway-module-drains';
import type { InferenceLimiter } from '@mtsrc/ai-gateway-module-inference';
import { getLimitStore } from '../internal/store';
import { createLimitEventRecorder, type LimitEventRecorder } from '../lib/events';
import { createGatewayLimiter } from '../lib/limiter';
import { createLimitTripRecorder } from '../lib/trips';

class LimitsServiceImpl implements InferenceLimiter {
  private events: LimitEventRecorder | undefined;
  private limiter: InferenceLimiter | undefined;

  acquire: InferenceLimiter['acquire'] = async d => await this.gatewayLimiter().acquire(d);

  settle: InferenceLimiter['settle'] = async d => await this.gatewayLimiter().settle(d);

  async drainPlatformEvents(d: { tripsBefore: number; usageBefore: number }) {
    return await this.eventRecorder().drain(d);
  }

  async ackPlatformEvents(d: { tripBuckets: number[]; usageHours: number[] }) {
    await this.eventRecorder().ack(d);
  }

  private eventRecorder() {
    return (this.events ??= createLimitEventRecorder({ store: getLimitStore() }));
  }

  private gatewayLimiter() {
    return (this.limiter ??= createGatewayLimiter({
      store: getLimitStore(),
      events: this.eventRecorder(),
      trips: createLimitTripRecorder({
        store: getLimitStore(),
        record: async trip => {
          await gatewayEventService.recordEvent({
            instance: { id: trip.instanceId },
            type: 'ai_gateway.limit.tripped',
            payload: trip.payload
          });
        }
      })
    }));
  }
}

export let limitsService = Service.create(
  'limitsService',
  () => new LimitsServiceImpl()
).build();
