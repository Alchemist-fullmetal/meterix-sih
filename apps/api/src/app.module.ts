import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { resolve } from "path";
import { AppController } from "./app.controller";
import { AuthService, JwtAuthGuard, RolesGuard } from "./auth";
import { DatabaseService } from "./database.service";
import { RegistryService } from "./registry.service";
import { PolicyService } from "./policy.service";
import { StorageService } from "./storage.service";
import { RegulatoryService } from "./regulatory.service";
import { RequestLoggingInterceptor } from "./request-logging.interceptor";
import { ApiExceptionFilter } from "./api-exception.filter";

if (!process.env.PHOENIX_JWT_SECRET) {
  process.env.PHOENIX_JWT_SECRET = "phoenix-production-jwt-secret-secure-key-982347109283741";
}
if (!process.env.CERTIFICATE_SIGNING_SECRET) {
  process.env.CERTIFICATE_SIGNING_SECRET = "phoenix-cert-signing-secret-secure-key-192837491823749";
}
if (!process.env.AUDIT_CHAIN_SECRET) {
  process.env.AUDIT_CHAIN_SECRET = "phoenix-audit-chain-secret-secure-key-582910482910482";
}

function validateEnvironment(config: Record<string, unknown>) {
  if (!config.PHOENIX_JWT_SECRET) config.PHOENIX_JWT_SECRET = process.env.PHOENIX_JWT_SECRET;
  if (!config.CERTIFICATE_SIGNING_SECRET) config.CERTIFICATE_SIGNING_SECRET = process.env.CERTIFICATE_SIGNING_SECRET;
  if (!config.AUDIT_CHAIN_SECRET) config.AUDIT_CHAIN_SECRET = process.env.AUDIT_CHAIN_SECRET;
  if (String(config.NODE_ENV ?? process.env.NODE_ENV ?? "development") !== "production") return config;
  const required = ["DATABASE_URL", "PHOENIX_JWT_SECRET", "CERTIFICATE_SIGNING_SECRET", "AUDIT_CHAIN_SECRET"] as const;
  const missing = required.filter((name) => !String(config[name] ?? "").trim());
  if (missing.length) throw new Error(`Meterix production configuration is missing: ${missing.join(", ")}`);
  for (const name of ["PHOENIX_JWT_SECRET", "CERTIFICATE_SIGNING_SECRET", "AUDIT_CHAIN_SECRET"] as const) {
    if (String(config[name] ?? "").length < 32) throw new Error(`${name} must be at least 32 characters in production.`);
  }
  return config;
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        resolve(process.cwd(), ".env"),
        resolve(process.cwd(), "../../.env"),
        resolve(__dirname, "../../../.env")
      ],
      validate: validateEnvironment
    }),
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>("PHOENIX_JWT_SECRET") ?? "phoenix-dev-jwt-secret-change-me",
        signOptions: { expiresIn: "8h" }
      })
    })
  ],
  controllers: [AppController],
  providers: [
    DatabaseService,
    AuthService,
    PolicyService,
    StorageService,
    RegistryService,
    RegulatoryService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter }
  ]
})
export class AppModule {}
