import { mkdir, rename } from "fs/promises";
import { join } from "path";
import { SearchOutput } from "./types.js";
import { slugify } from "./utils.js";

const CACHE_DIR = "/tmp/opencode-search";
const TTL_MS = 60 * 60 * 1000;

async function ensureCacheDir() {
  await mkdir(CACHE_DIR, { recursive: true });
}

export async function getCache(query: string): Promise<SearchOutput | null> {
  await ensureCacheDir();
  const slug = slugify(query);
  const filePath = join(CACHE_DIR, `${slug}.json`);
  const file = Bun.file(filePath);

  if (!(await file.exists())) {
    return null;
  }

  const lastModified = file.lastModified;
  if (Date.now() - lastModified > TTL_MS) {
    return null;
  }

  try {
    const content = await file.json();
    return { ...content, cached: true, file_path: filePath };
  } catch {
    return null;
  }
}

export async function setCache(query: string, data: SearchOutput): Promise<string> {
  await ensureCacheDir();
  const slug = slugify(query);
  const filePath = join(CACHE_DIR, `${slug}.json`);
  
  const tempPath = `${filePath}.tmp-${Date.now()}`;
  await Bun.write(tempPath, JSON.stringify(data, null, 2));
  
  await rename(tempPath, filePath);
  
  return filePath;
}
