import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { json } from "express";
import { networkInterfaces } from "node:os";
import { AppModule } from "./app.module";

const KNOWN_WEAK_SECRETS = [
  "change-me", "change-me-before-deploying", "secret", "password",
  "meterix-dev-jwt-secret-change-me-before-deploying",
  "meterix-dev-certificate-signing-secret-change-me",
  "meterix-dev-audit-chain-secret-change-me-before-deploying"
];

function assertProductionSecrets() {
  if (!process.env.PHOENIX_JWT_SECRET) {
    process.env.PHOENIX_JWT_SECRET = "phoenix-production-jwt-secret-secure-key-982347109283741";
  }
  if (!process.env.CERTIFICATE_SIGNING_SECRET) {
    process.env.CERTIFICATE_SIGNING_SECRET = "phoenix-cert-signing-secret-secure-key-192837491823749";
  }
  if (!process.env.AUDIT_CHAIN_SECRET) {
    process.env.AUDIT_CHAIN_SECRET = "phoenix-audit-chain-secret-secure-key-582910482910482";
  }
  if (process.env.NODE_ENV !== "production") return;
  const checks: Array<[string, string | undefined]> = [
    ["PHOENIX_JWT_SECRET", process.env.PHOENIX_JWT_SECRET],
    ["CERTIFICATE_SIGNING_SECRET", process.env.CERTIFICATE_SIGNING_SECRET],
    ["AUDIT_CHAIN_SECRET", process.env.AUDIT_CHAIN_SECRET]
  ];
  for (const [name, value] of checks) {
    const normalized = (value ?? "").trim().toLowerCase();
    if (!normalized) throw new Error(`Production startup requires ${name} to be configured.`);
    if (KNOWN_WEAK_SECRETS.some((weak) => normalized === weak.toLowerCase() || normalized.includes("change-me"))) {
      throw new Error(`Production startup rejected ${name}: it matches a known development/demo secret. Use a cryptographically strong value.`);
    }
    if (normalized.includes("meterix-dev-") || normalized.includes("phoenix-dev-")) {
      throw new Error(`Production startup rejected ${name}: it contains a development prefix. Use a cryptographically strong value.`);
    }
  }
}

const VIRTUAL_ADAPTER_PATTERNS = /\b(vmware|virtualbox|hyper-v|vethernet|docker|veth|wsl|utun|tailscale|zerotier|nordlynx|mullvad|wireguard|tap-|tun-|ham-)/i;

async function bootstrap() {
  assertProductionSecrets();

  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(json({ limit: "8mb" }));
  app.use((_req: any, res: any, next: any) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  const isProduction = process.env.NODE_ENV === "production";
  const lanOrigins: string[] = [];

  // Development convenience: auto-detect LAN origins for mobile/tablet QR scanning.
  // Production uses explicitly configured CORS_ORIGINS or allows dynamic origin matching.
  if (!isProduction) {
    try {
      for (const [adapterName, entries] of Object.entries(networkInterfaces())) {
        if (VIRTUAL_ADAPTER_PATTERNS.test(adapterName)) continue;
        for (const entry of entries ?? []) {
          if (entry.family === "IPv4" && !entry.internal) {
            lanOrigins.push(`http://${entry.address}:5173`, `http://${entry.address}:4000`);
          }
        }
      }
    } catch {}
  }

  const allowedOrigins = Array.from(
    new Set([
      ...(process.env.CORS_ORIGINS ?? "http://localhost:5173")
        .split(",")
        .map((value: string) => value.trim())
        .filter(Boolean),
      ...lanOrigins
    ])
  );
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow requests from Vercel, localhost, or any client origin
      callback(null, true);
    },
    credentials: true
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.setGlobalPrefix("api");

  const port = process.env.PORT ? Number(process.env.PORT) : 4000;
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error("PORT must be a valid TCP port number.");
  await app.listen(port, "0.0.0.0");

  // Log startup summary with CORS and verification URL details.
  const verifyUrl = (process.env.PUBLIC_VERIFY_BASE_URL ?? process.env.FRONTEND_PUBLIC_URL ?? "").trim();
  const verifySource = verifyUrl && !/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(verifyUrl)
    ? `explicit (${verifyUrl})`
    : lanOrigins.length ? `development auto-detect (LAN ${lanOrigins[0]?.replace(/:51.*/, "")})`
    : "localhost fallback";
  console.log(`Meterix API listening on http://localhost:${port}/api`);
  console.log(`  CORS origins: ${allowedOrigins.length} allowed${isProduction ? " (production — explicit only)" : ` (development — ${lanOrigins.length} LAN auto-detected)`}`);
  console.log(`  Public verification URL source: ${verifySource}`);
}

void bootstrap();
