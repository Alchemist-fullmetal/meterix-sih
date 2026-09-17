import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

export interface StoredObject {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

const USER_UPLOAD_MIME = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const MAX_EVIDENCE_BYTES = 12 * 1024 * 1024;

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly root = resolve(process.env.PHOENIX_STORAGE_DIR ?? join(process.cwd(), ".phoenix-storage"));

  async onModuleInit() {
    await mkdir(this.root, { recursive: true });
  }

  async putDocument(buffer: Buffer, originalFilename: string, claimedMimeType?: string): Promise<StoredObject> {
    return this.put(buffer, originalFilename, claimedMimeType, "documents", MAX_DOCUMENT_BYTES);
  }

  async putEvidence(buffer: Buffer, originalFilename: string, claimedMimeType?: string): Promise<StoredObject> {
    return this.put(buffer, originalFilename, claimedMimeType, "evidence", MAX_EVIDENCE_BYTES);
  }

  async get(storageKey: string): Promise<Buffer> {
    try {
      return await readFile(this.pathFor(storageKey));
    } catch {
      throw new NotFoundException("Stored file is unavailable. The database record remains intact, but the file object could not be found.");
    }
  }

  async delete(storageKey: string): Promise<void> {
    await rm(this.pathFor(storageKey), { force: true });
  }

  async exists(storageKey: string): Promise<boolean> {
    try {
      await stat(this.pathFor(storageKey));
      return true;
    } catch {
      return false;
    }
  }

  private async put(buffer: Buffer, originalFilename: string, claimedMimeType: string | undefined, prefix: string, maxBytes: number): Promise<StoredObject> {
    if (!buffer.length) throw new BadRequestException("Uploaded file cannot be empty.");
    if (buffer.length > maxBytes) throw new BadRequestException(`Uploaded file exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit.`);
    const detectedMimeType = detectMime(buffer);
    if (!detectedMimeType || !USER_UPLOAD_MIME.has(detectedMimeType)) {
      throw new BadRequestException("Unsupported file type. Upload a PDF, JPEG, or PNG file.");
    }
    if (claimedMimeType && claimedMimeType !== "application/octet-stream" && normalizeMime(claimedMimeType) !== detectedMimeType) {
      throw new BadRequestException("The file contents do not match the browser-reported file type.");
    }
    const extension = extensionForMime(detectedMimeType) ?? extname(originalFilename).toLowerCase();
    const storageKey = `${prefix}/${new Date().getUTCFullYear()}/${randomUUID()}${extension}`;
    const path = this.pathFor(storageKey);
    await mkdir(resolve(path, ".."), { recursive: true });
    await writeFile(path, buffer, { flag: "wx" });
    return {
      storageKey,
      mimeType: detectedMimeType,
      sizeBytes: buffer.length,
      sha256: createHash("sha256").update(buffer).digest("hex")
    };
  }

  private pathFor(storageKey: string): string {
    const sanitized = normalize(storageKey).replace(/^([/\\])+/, "");
    const full = resolve(this.root, sanitized);
    if (full !== this.root && !full.startsWith(`${this.root}/`) && !full.startsWith(`${this.root}\\`)) {
      throw new BadRequestException("Invalid storage key.");
    }
    return full;
  }
}

function normalizeMime(value: string) {
  return value.toLowerCase().split(";")[0].trim();
}

function detectMime(buffer: Buffer): string | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  return null;
}

function extensionForMime(mimeType: string) {
  if (mimeType === "application/pdf") return ".pdf";
  if (mimeType === "image/png") return ".png";
  if (mimeType === "image/jpeg") return ".jpg";
  return null;
}
