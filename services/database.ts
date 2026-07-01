/**
 * database.ts
 * Local SQLite database service for BdayReminder.
 * Handles all CRUD operations for birthday contacts.
 */

import * as SQLite from 'expo-sqlite';

export interface BirthdayContact {
  id?: number;
  name: string;
  birthday: string; // ISO format: YYYY-MM-DD
  relation: string; // e.g., "Friend", "Family", "Colleague"
  photo?: string;   // Local file URI or null
  note?: string;
  notifyDaysBefore: number; // 0 = same day, 1 = 1 day before, 7 = 1 week before
  notificationId?: string;  // Expo notification identifier
  createdAt?: string;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('bdayreminder.db');
  }
  return dbPromise;
}

export async function initDatabase(): Promise<void> {
  const database = await getDatabase();
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      birthday TEXT NOT NULL,
      relation TEXT NOT NULL DEFAULT 'Friend',
      photo TEXT,
      note TEXT,
      notifyDaysBefore INTEGER NOT NULL DEFAULT 1,
      notificationId TEXT,
      createdAt TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export async function getAllContacts(): Promise<BirthdayContact[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<BirthdayContact>(
    'SELECT * FROM contacts ORDER BY name ASC'
  );
  return rows;
}

export async function addContact(contact: BirthdayContact): Promise<number> {
  const database = await getDatabase();
  const result = await database.runAsync(
    `INSERT INTO contacts (name, birthday, relation, photo, note, notifyDaysBefore, notificationId)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      contact.name,
      contact.birthday,
      contact.relation,
      contact.photo ?? null,
      contact.note ?? null,
      contact.notifyDaysBefore,
      contact.notificationId ?? null,
    ]
  );
  return result.lastInsertRowId;
}

export async function updateContact(contact: BirthdayContact): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `UPDATE contacts SET name=?, birthday=?, relation=?, photo=?, note=?, notifyDaysBefore=?, notificationId=?
     WHERE id=?`,
    [
      contact.name,
      contact.birthday,
      contact.relation,
      contact.photo ?? null,
      contact.note ?? null,
      contact.notifyDaysBefore,
      contact.notificationId ?? null,
      contact.id!,
    ]
  );
}

export async function deleteContact(id: number): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM contacts WHERE id=?', [id]);
}

export async function getContactById(id: number): Promise<BirthdayContact | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<BirthdayContact>(
    'SELECT * FROM contacts WHERE id=?',
    [id]
  );
  return row ?? null;
}

/**
 * Returns contacts whose birthday falls within the next N days.
 * Handles year wrap-around (e.g., Dec → Jan).
 */
export async function getUpcomingBirthdays(withinDays: number = 30): Promise<BirthdayContact[]> {
  const all = await getAllContacts();
  const today = new Date();

  return all
    .map((contact) => {
      const bday = new Date(contact.birthday);
      const nextBday = new Date(today.getFullYear(), bday.getMonth(), bday.getDate());
      if (nextBday < today) nextBday.setFullYear(today.getFullYear() + 1);
      const diffDays = Math.ceil((nextBday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return { contact, diffDays };
    })
    .filter(({ diffDays }) => diffDays <= withinDays)
    .sort((a, b) => a.diffDays - b.diffDays)
    .map(({ contact }) => contact);
}
