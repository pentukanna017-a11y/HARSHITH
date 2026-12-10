import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { custodyReports, decisionAudits, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = 'Campus Member') {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getCustodyLedgerForUid(uid: string) {
  try {
    const reports = await db
      .select({
        id: custodyReports.id,
        reportType: custodyReports.reportType,
        itemName: custodyReports.itemName,
        category: custodyReports.category,
        campusZone: custodyReports.campusZone,
        description: custodyReports.description,
        pickupCode: custodyReports.pickupCode,
        status: custodyReports.status,
        createdAt: custodyReports.createdAt,
      })
      .from(custodyReports)
      .innerJoin(users, eq(custodyReports.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(custodyReports.createdAt))
      .limit(50);

    const audits = await db
      .select({
        id: decisionAudits.id,
        lostItemName: decisionAudits.lostItemName,
        foundItemName: decisionAudits.foundItemName,
        noulProb: decisionAudits.noulProb,
        triageChoice: decisionAudits.triageChoice,
        rubricScore: decisionAudits.rubricScore,
        createdAt: decisionAudits.createdAt,
      })
      .from(decisionAudits)
      .innerJoin(users, eq(decisionAudits.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(decisionAudits.createdAt))
      .limit(25);

    return { reports, audits };
  } catch (error) {
    console.error('Database ledger read failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function insertCustodyReportForUid(
  uid: string,
  email: string,
  displayName: string,
  payload: {
    reportType: string;
    itemName: string;
    category: string;
    campusZone: string;
    description: string;
    pickupCode?: string;
    status?: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    const inserted = await db
      .insert(custodyReports)
      .values({
        userId: user.id,
        reportType: payload.reportType,
        itemName: payload.itemName,
        category: payload.category,
        campusZone: payload.campusZone,
        description: payload.description,
        pickupCode: payload.pickupCode ?? null,
        status: payload.status ?? 'open',
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database custody report insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateCustodyReportStatusForUid(
  uid: string,
  reportId: number,
  status: string
) {
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    const user = userRows[0];
    if (!user) return null;
    const updated = await db
      .update(custodyReports)
      .set({ status })
      .where(and(eq(custodyReports.id, reportId), eq(custodyReports.userId, user.id)))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database custody report update failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function recordDecisionAuditForUid(
  uid: string,
  email: string,
  displayName: string,
  payload: {
    lostItemName: string;
    foundItemName: string;
    noulProb: string;
    triageChoice: string;
    rubricScore: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    const inserted = await db
      .insert(decisionAudits)
      .values({
        userId: user.id,
        lostItemName: payload.lostItemName,
        foundItemName: payload.foundItemName,
        noulProb: payload.noulProb,
        triageChoice: payload.triageChoice,
        rubricScore: payload.rubricScore,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database decision audit insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
