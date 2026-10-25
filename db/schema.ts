import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const rooms = sqliteTable('rooms',{id:text('id').primaryKey(),created:integer('created').notNull()});
export const members = sqliteTable('members',{id:text('id').primaryKey(),room:text('room').notNull(),name:text('name').notNull(),token:text('token').notNull(),seen:integer('seen').notNull()});
export const events = sqliteTable('events',{id:integer('id').primaryKey({autoIncrement:true}),room:text('room').notNull(),sender:text('sender').notNull(),target:text('target'),kind:text('kind').notNull(),body:text('body').notNull(),created:integer('created').notNull()});
