import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Campus Member'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const custodyReports = pgTable('custody_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  reportType: text('report_type').notNull(),
  itemName: text('item_name').notNull(),
  category: text('category').notNull(),
  campusZone: text('campus_zone').notNull(),
  description: text('description').notNull(),
  pickupCode: text('pickup_code'),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const decisionAudits = pgTable('decision_audits', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  lostItemName: text('lost_item_name').notNull(),
  foundItemName: text('found_item_name').notNull(),
  noulProb: text('noul_prob').notNull(),
  triageChoice: text('triage_choice').notNull(),
  rubricScore: text('rubric_score').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  custodyReports: many(custodyReports),
  decisionAudits: many(decisionAudits),
}));

export const custodyReportsRelations = relations(custodyReports, ({ one }) => ({
  author: one(users, {
    fields: [custodyReports.userId],
    references: [users.id],
  }),
}));

export const decisionAuditsRelations = relations(decisionAudits, ({ one }) => ({
  author: one(users, {
    fields: [decisionAudits.userId],
    references: [users.id],
  }),
}));
