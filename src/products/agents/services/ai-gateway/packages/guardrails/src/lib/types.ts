import type { GuardrailCheck } from '@mtsrc/ai-gateway-spec';

export type Span = { type: string; start: number; end: number };

export type Detector = (text: string, out: Span[]) => void;

export type GuardrailMatch = Span & { check: GuardrailCheck };
