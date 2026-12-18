import * as migration_20261217_203418_initial from './20261217_203418_initial';

export const migrations = [
  {
    up: migration_20261217_203418_initial.up,
    down: migration_20261217_203418_initial.down,
    name: '20261217_203418_initial'
  },
];
