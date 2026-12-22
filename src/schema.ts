import { integer, sqliteTable, text, primaryKey } from 'drizzle-orm/sqlite-core'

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
