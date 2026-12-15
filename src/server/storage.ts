import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

/**
 * File storage with two buckets (§10):
 *  - public: optimized catalog images, served via /media/<key>
 *  - private: source files, order attachments — served only to the admin
 * Driver "local" writes under LOCAL_STORAGE_DIR (development); "s3" works with any
 * S3-compatible provider (Cloudflare R2, AWS S3, MinIO...).
 */
export type Bucket = "public" | "private";

const SAFE_KEY = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,250}$/;
export function assertSafeKey(key: string) {
  if (!SAFE_KEY.test(key) || key.includes("..")) throw new Error("invalid storage key");
}

interface Driver {
  put(bucket: Bucket, key: string, body: Buffer, contentType: string): Promise<void>;
  get(bucket: Bucket, key: string): Promise<Buffer | null>;
  delete(bucket: Bucket, key: string): Promise<void>;
}

class LocalDriver implements Driver {
  constructor(private root: string) {}
  private p(bucket: Bucket, key: string) {
    assertSafeKey(key);
    return path.join(this.root, bucket, key);
  }
  async put(bucket: Bucket, key: string, body: Buffer) {
    const file = this.p(bucket, key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
  }
  async get(bucket: Bucket, key: string) {
    try {
      return await fs.readFile(this.p(bucket, key));
    } catch {
      return null;
    }
  }
  async delete(bucket: Bucket, key: string) {
    await fs.rm(this.p(bucket, key), { force: true });
  }
}

class S3Driver implements Driver {
  private client = new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
  });
  private bucket(b: Bucket) {
    const name = b === "public" ? process.env.S3_BUCKET_PUBLIC : process.env.S3_BUCKET_PRIVATE;
    if (!name) throw new Error(`S3 bucket for ${b} is not configured`);
    return name;
  }
  async put(b: Bucket, key: string, body: Buffer, contentType: string) {
    assertSafeKey(key);
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket(b), Key: key, Body: body, ContentType: contentType }));
  }
  async get(b: Bucket, key: string) {
    assertSafeKey(key);
    try {
      const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket(b), Key: key }));
      return r.Body ? Buffer.from(await r.Body.transformToByteArray()) : null;
    } catch {
      return null;
    }
  }
  async delete(b: Bucket, key: string) {
    assertSafeKey(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket(b), Key: key }));
  }
}

let driver: Driver | null = null;
export function storage(): Driver {
  if (!driver) {
    driver =
      process.env.STORAGE_DRIVER === "s3"
        ? new S3Driver()
        : new LocalDriver(path.resolve(process.env.LOCAL_STORAGE_DIR || "./storage"));
  }
  return driver;
}

export const publicUrl = (key: string) => `/media/${key}`;
