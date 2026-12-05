import { randomFromArray } from '@lowerdeck/random-from-array';
import { randomNumber } from '@lowerdeck/random-number';

let adjectives = [
  'brave',
  'calm',
  'clever',
  'cosmic',
  'cozy',
  'crisp',
  'daring',
  'eager',
  'fuzzy',
  'gentle',
  'golden',
  'happy',
  'jolly',
  'kind',
  'lively',
  'lucky',
  'mighty',
  'nimble',
  'proud',
  'quick',
  'quiet',
  'silver',
  'sunny',
  'swift',
  'trusty',
  'vivid',
  'witty'
];

let nouns = [
  'badger',
  'bear',
  'dolphin',
  'eagle',
  'falcon',
  'fox',
  'gecko',
  'hawk',
  'heron',
  'ibex',
  'koala',
  'lemur',
  'lynx',
  'moose',
  'orca',
  'otter',
  'panda',
  'puffin',
  'rabbit',
  'raven',
  'salmon',
  'sparrow',
  'stag',
  'tiger',
  'turtle',
  'whale',
  'wolf'
];

// `brave-otter-3`: readable, speakable and safe to use as a hostname label.
export let generateFriendlyId = (opts?: { maxNumber?: number }) => {
  let adjective = randomFromArray(adjectives)!;
  let noun = randomFromArray(nouns)!;
  let number = randomNumber(1, opts?.maxNumber ?? 9);

  return `${adjective}-${noun}-${number}`;
};
