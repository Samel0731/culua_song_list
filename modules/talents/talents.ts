import { site } from '../../config/site.mjs';

export const talents = site.talents.map(({ name, reading, rkMusic, x, youtube }) => ({ name, reading, rkMusic, x, youtube }));
