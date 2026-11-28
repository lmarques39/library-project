import * as migration_20261127_144939_initial from './20261127_144939_initial';
import * as migration_20261127_160221_free_text_and_buy_links from './20261127_160221_free_text_and_buy_links';
import * as migration_20261127_232523_covers from './20261127_232523_covers';
import * as migration_20261128_002644_blob_prefix from './20261128_002644_blob_prefix';
import * as migration_20261128_112708_usage_budget from './20261128_112708_usage_budget';
import * as migration_20261128_113501_shelf from './20261128_113501_shelf';
import * as migration_20261128_122430_username_login from './20261128_122430_username_login';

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
    name: '20261127_232523_covers',
  },
  {
    up: migration_20261128_002644_blob_prefix.up,
    down: migration_20261128_002644_blob_prefix.down,
    name: '20261128_002644_blob_prefix',
  },
  {
    up: migration_20261128_112708_usage_budget.up,
    down: migration_20261128_112708_usage_budget.down,
    name: '20261128_112708_usage_budget',
  },
  {
    up: migration_20261128_113501_shelf.up,
    down: migration_20261128_113501_shelf.down,
    name: '20261128_113501_shelf',
  },
  {
    up: migration_20261128_122430_username_login.up,
    down: migration_20261128_122430_username_login.down,
    name: '20261128_122430_username_login'
  },
];
