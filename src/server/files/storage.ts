import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '@/env';

// Where a file's bytes are kept, behind one small interface. Today that is a
// folder on this machine (FILES_DIR); a host without a disk gets an
// S3-compatible bucket behind the same interface when the CRM goes online.

export interface FileStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  /** The bytes, or null when there are none under that key. */
  get(key: string): Promise<Uint8Array | null>;
  /** Removes them; nothing happens when there are none. */
  remove(key: string): Promise<void>;
}

// A key is always a row's id, never a name someone typed: no path can be made of it.
const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

class FolderStore implements FileStore {
  constructor(private readonly folder: string) {}

  private pathOf(key: string): string {
    if (!KEY.test(key)) throw new Error('A stored file is kept under its id.');
    return path.join(this.folder, key);
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    await mkdir(this.folder, { recursive: true });
    await writeFile(this.pathOf(key), bytes, { flag: 'wx' });
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.pathOf(key)));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }
}

/**
 * The folder named by FILES_DIR, or storage/files in the app's own folder. It
 * is only known when the app runs, so the build is told not to look into it
 * (otherwise it would pack the whole project with the server).
 */
export function fileStore(): FileStore {
  return new FolderStore(
    path.resolve(/* turbopackIgnore: true */ process.cwd(), env.FILES_DIR ?? 'storage/files'),
  );
}
