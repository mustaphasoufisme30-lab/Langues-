import Dexie, { type Table } from 'dexie';
import type {
  Chapter,
  ChapterProgress,
  LanguageCode,
  LanguagePackRecord,
  MistakeRecord,
  SRSCard,
  SyncQueueItem,
  UserProfile,
} from '../types';

export class VerbaDatabase extends Dexie {
  packs!: Table<LanguagePackRecord, LanguageCode>;
  chapters!: Table<Chapter, string>;
  progress!: Table<ChapterProgress, string>;
  srsCards!: Table<SRSCard, string>;
  mistakes!: Table<MistakeRecord, number>;
  profile!: Table<UserProfile, string>;
  syncQueue!: Table<SyncQueueItem, number>;

  constructor() {
    super('verba-offline-db-v1');
    this.version(1).stores({
      packs: 'lang, installed',
      chapters: 'id, lang, letter, order, phase',
      progress: 'key, lang, letter, completed',
      srsCards: 'id, lang, letter, dueDate',
      mistakes: '++id, lang, letter, timestamp',
      profile: 'id',
      syncQueue: '++id, status, entityType, createdAt',
    });
  }
}

export const db = new VerbaDatabase();
