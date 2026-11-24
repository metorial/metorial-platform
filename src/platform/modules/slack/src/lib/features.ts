import type { SlackBlock } from './blocks';
import type {
  SlackCommandPayload,
  SlackEventEnvelope,
  SlackInteractionPayload
} from './types';

export type SlackFeatureGlobalLink = {
  id: string;
  slackTeamId: string;
  slackUserId: string;
  label: string;
  owner: { identifier: string };
};

export type SlackFeatureLink = { id: string; oid: bigint };

export type SlackFeatureCommand = {
  names: string[];
  help: string;
  handle: (d: { payload: SlackCommandPayload; argument: string }) => Promise<void>;
};

export type SlackFeatureHome = {
  intro?: string;
  linkNote?: (link: SlackFeatureGlobalLink & { implicitFollowUps: boolean }) => string | null;
  linkActions?: (
    link: SlackFeatureGlobalLink & { implicitFollowUps: boolean }
  ) => SlackBlock[];
  footerActions?: (d: { hasLinks: boolean }) => SlackBlock[];
};

export type SlackFeature = {
  name: string;
  claimsEvent: (envelope: SlackEventEnvelope) => boolean;
  handleEvent: (d: { envelope: SlackEventEnvelope }) => Promise<void>;
  commands?: SlackFeatureCommand[];
  claimsInteraction: (payload: SlackInteractionPayload) => boolean;
  handleInteractionImmediately?: (d: {
    payload: SlackInteractionPayload;
  }) => Promise<{ enqueue: boolean }>;
  handleInteraction: (d: { payload: SlackInteractionPayload }) => Promise<void>;
  replay?: (d: {
    slackTeamId: string;
    slackUserId: string;
    replay: string;
  }) => Promise<boolean>;
  getLinkAttributes?: (link: SlackFeatureLink) => Promise<{ implicitFollowUps?: boolean }>;
  home?: SlackFeatureHome;
};

let features = new Map<string, SlackFeature>();

export let registerSlackFeature = (feature: SlackFeature) => {
  features.set(feature.name, feature);
};

export let getSlackFeatures = () => [...features.values()];

export let findEventFeature = (envelope: SlackEventEnvelope) =>
  getSlackFeatures().find(feature => feature.claimsEvent(envelope));

export let findInteractionFeature = (payload: SlackInteractionPayload) =>
  getSlackFeatures().find(feature => feature.claimsInteraction(payload));
