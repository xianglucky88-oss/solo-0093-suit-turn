import { deck } from './deck.js';
import { randomFrom } from './random.js';
export function deal(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 2 ** 32 - 1) throw new Error('牌种须为 0 至 4294967295 的整数');
  const random = randomFrom(seed);
  const pool = [...deck];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i],pool[j]] = [pool[j],pool[i]];
  }
  return [0,1,2].map(seat => pool.filter((_,i) => i % 3 === seat).map(card => card.id));
}
