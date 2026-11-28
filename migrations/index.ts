import * as migration_20261127_144939_initial from './20261127_144939_initial';
import * as migration_20261127_160221_free_text_and_buy_links from './20261127_160221_free_text_and_buy_links';
import * as migration_20261127_232523_covers from './20261127_232523_covers';

export const migrations = [
  {
    up: migration_20261127_144939_initial.up,
    down: migration_20261127_144939_initial.down,
    name: '20261127_144939_initial',
  },
  {
    up: migration_20261127_160221_free_text_and_buy_links.up,
    down: migration_20261127_160221_free_text_and_buy_links.down,
    name: '20261127_160221_free_text_and_buy_links',
  },
  {
    up: migration_20261127_232523_covers.up,
    down: migration_20261127_232523_covers.down,
    name: '20261127_232523_covers'
  },
];
