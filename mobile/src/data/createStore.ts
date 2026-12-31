import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import type { Rec } from '../core/types';
import type { Store } from './store';

const KEY_NAME = 'coopace_db_key';

async function databaseKey() {
  let key = await SecureStore.getItemAsync(KEY_NAME);
  if (!key) {
    key = Array.from(await Crypto.getRandomBytesAsync(32), (b) => b.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(KEY_NAME, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  return key;
}

class SqliteStore implements Store {
  private db!: SQLite.SQLiteDatabase;

  async init() {
    this.db = await SQLite.openDatabaseAsync('coopace.db');
    // Chiffrement SQLCipher (option useSQLCipher dans app.json). Sans effet dans Expo Go.
    await this.db.execAsync(`PRAGMA key = "x'${await databaseKey()}'"`);
    await this.db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY NOT NULL, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    `);
  }
  async all() {
    const rows = await this.db.getAllAsync<{ body: string }>('SELECT body FROM records');
    return rows.map((r) => JSON.parse(r.body) as Rec);
  }
  async put(rec: Rec) {
    await this.db.runAsync('INSERT OR REPLACE INTO records (id, body) VALUES (?, ?)', rec.id, JSON.stringify(rec));
  }
  async remove(id: string) {
    await this.db.runAsync('DELETE FROM records WHERE id = ?', id);
  }
  async getKv(key: string) {
    return (await this.db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key))?.value ?? null;
  }
  async setKv(key: string, value: string | null) {
    if (value === null) await this.db.runAsync('DELETE FROM kv WHERE key = ?', key);
    else await this.db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, value);
  }
  async wipe() {
    await this.db.execAsync('DELETE FROM records; DELETE FROM kv;');
  }
}

export const createStore = (): Store => new SqliteStore();
