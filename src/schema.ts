import { integer, sqliteTable, text, primaryKey, blob, check } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

export const seasons = sqliteTable('seasons', {
  year: integer('year').primaryKey(),
  site: text('site', { mode: 'json' }).notNull()
})
export const forms = sqliteTable('forms', {
  year: integer('year').notNull(),
  division: text('division').notNull(),
  url: text('url').notNull()
}, t => [primaryKey({ columns: [t.year, t.division] })])

// One complete, anonymous count per division per season. Imports replace rather than append.
export const totals = sqliteTable('registration_totals', {
  year: integer('year').notNull(),
  division: text('division').notNull(),
  count: integer('count').notNull(),
  updated: text('updated').notNull(),
  source: text('source').notNull()
}, t => [primaryKey({ columns: [t.year, t.division] })])

export const publishing = sqliteTable('publishing', {
  year: integer('year').primaryKey(),
  revision: integer('revision').notNull(),
  content: text('content', {mode:'json'}).notNull()
})

export const websiteContent = sqliteTable('website_content', {
  year: integer('year').primaryKey(),
  revision: integer('revision').notNull(),
  published: text('published').notNull(),
  draft: text('draft'),
  previous: text('previous'),
  updatedAt: text('updated_at').notNull(),
})

export const websiteMedia = sqliteTable('website_media', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  alt: text('alt').notNull(),
  bytes: integer('bytes').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  createdAt: text('created_at').notNull(),
  body: blob('body', {mode:'buffer'}).notNull(),
}, t=>[check('website_media_size',sql`${t.bytes} > 0 AND ${t.bytes} <= 300000`)])

export const websiteMediaTags = sqliteTable('website_media_tags', {
  mediaId: text('media_id').primaryKey().references(()=>websiteMedia.id,{onDelete:'cascade'}),
  category: text('category').notNull().default(''),
  division: text('division').notNull().default(''),
  season: integer('season'),
},t=>[check('website_media_tag_season',sql`${t.season} IS NULL OR (${t.season} BETWEEN 1900 AND 2100)`)])
