import * as migration_20261217_203418_initial from './20261217_203418_initial';
import * as migration_20261218_002327_section_optional_for_drafts from './20261218_002327_section_optional_for_drafts';
import * as migration_20261218_005559_pin_top_stories from './20261218_005559_pin_top_stories';
import * as migration_20261218_010111_story_sections from './20261218_010111_story_sections';
import * as migration_20261218_013052_media_storage_prefix from './20261218_013052_media_storage_prefix';
import * as migration_20261218_023930_newsletter_subscribers from './20261218_023930_newsletter_subscribers';
import * as migration_20261218_032428_country_editions from './20261218_032428_country_editions';
import * as migration_20261218_045728_story_gist from './20261218_045728_story_gist';
import * as migration_20261218_051524_reader_comments from './20261218_051524_reader_comments';
import * as migration_20261218_052721_story_reactions from './20261218_052721_story_reactions';
import * as migration_20261219_065726_ad_placements_figma from './20261219_065726_ad_placements_figma';
import * as migration_20261219_072404_pages from './20261219_072404_pages';

export const migrations = [
  {
    up: migration_20261217_203418_initial.up,
    down: migration_20261217_203418_initial.down,
    name: '20261217_203418_initial',
  },
  {
    up: migration_20261218_002327_section_optional_for_drafts.up,
    down: migration_20261218_002327_section_optional_for_drafts.down,
    name: '20261218_002327_section_optional_for_drafts',
  },
  {
    up: migration_20261218_005559_pin_top_stories.up,
    down: migration_20261218_005559_pin_top_stories.down,
    name: '20261218_005559_pin_top_stories',
  },
  {
    up: migration_20261218_010111_story_sections.up,
    down: migration_20261218_010111_story_sections.down,
    name: '20261218_010111_story_sections',
  },
  {
    up: migration_20261218_013052_media_storage_prefix.up,
    down: migration_20261218_013052_media_storage_prefix.down,
    name: '20261218_013052_media_storage_prefix',
  },
  {
    up: migration_20261218_023930_newsletter_subscribers.up,
    down: migration_20261218_023930_newsletter_subscribers.down,
    name: '20261218_023930_newsletter_subscribers',
  },
  {
    up: migration_20261218_032428_country_editions.up,
    down: migration_20261218_032428_country_editions.down,
    name: '20261218_032428_country_editions',
  },
  {
    up: migration_20261218_045728_story_gist.up,
    down: migration_20261218_045728_story_gist.down,
    name: '20261218_045728_story_gist',
  },
  {
    up: migration_20261218_051524_reader_comments.up,
    down: migration_20261218_051524_reader_comments.down,
    name: '20261218_051524_reader_comments',
  },
  {
    up: migration_20261218_052721_story_reactions.up,
    down: migration_20261218_052721_story_reactions.down,
    name: '20261218_052721_story_reactions',
  },
  {
    up: migration_20261219_065726_ad_placements_figma.up,
    down: migration_20261219_065726_ad_placements_figma.down,
    name: '20261219_065726_ad_placements_figma',
  },
  {
    up: migration_20261219_072404_pages.up,
    down: migration_20261219_072404_pages.down,
    name: '20261219_072404_pages'
  },
];
