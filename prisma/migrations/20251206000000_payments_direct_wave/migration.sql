-- ============================================================================
-- Платёжная волна: два маршрута оплаты (A — YooKassa, Б — прямые платежи).
-- PostgreSQL 15/16/17. Аддитивная миграция: только новые таблицы, новые
-- nullable/default-колонки и строка настроек по умолчанию.
-- Применение: prisma migrate deploy (prisma/migrations/) или вручную psql.
-- ============================================================================

-- ---------- Order: способ и статус оплаты ----------
ALTER TABLE "Order" ADD COLUMN "paymentMethod" TEXT NOT NULL DEFAULT 'PLATFORM';
ALTER TABLE "Order" ADD COLUMN "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID';

-- ---------- ConfectionerProfile: платёжные настройки кондитера ----------
ALTER TABLE "ConfectionerProfile" ADD COLUMN "bankDetails" TEXT;
ALTER TABLE "ConfectionerProfile" ADD COLUMN "paymentInstruction" TEXT;
ALTER TABLE "ConfectionerProfile" ADD COLUMN "acceptPlatform" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ConfectionerProfile" ADD COLUMN "acceptDirectBank" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ConfectionerProfile" ADD COLUMN "acceptDirectCash" BOOLEAN NOT NULL DEFAULT false;

-- ---------- Настройки платформы (singleton) ----------
CREATE TABLE "PlatformSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "platformPaymentsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "directBankEnabled" BOOLEAN NOT NULL DEFAULT true,
    "directCashEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlatformSettings_pkey" PRIMARY KEY ("id")
);

-- ---------- Журнал изменений настроек ----------
CREATE TABLE "SettingAuditLog" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SettingAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SettingAuditLog_scope_createdAt_idx" ON "SettingAuditLog"("scope", "createdAt");

-- ---------- Платежи YooKassa (маршрут А) ----------
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'YOOKASSA',
    "providerPaymentId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "amountKopecks" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "confirmationUrl" TEXT,
    "metadataJson" TEXT,
    "rawJson" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Payment_providerPaymentId_key" ON "Payment"("providerPaymentId");
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");
CREATE INDEX "Payment_orderId_idx" ON "Payment"("orderId");
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

-- ---------- Журнал прямых платежей (маршрут Б) ----------
CREATE TABLE "DirectPaymentLog" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "amountKopecks" INTEGER NOT NULL,
    "note" TEXT,
    "confirmedById" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DirectPaymentLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DirectPaymentLog_orderId_idx" ON "DirectPaymentLog"("orderId");

-- ---------- Внешние ключи ----------
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DirectPaymentLog" ADD CONSTRAINT "DirectPaymentLog_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------- Строка настроек по умолчанию ----------
INSERT INTO "PlatformSettings" ("id", "updatedAt") VALUES ('default', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- ---------- Order: момент фиксации оплаты (дополнение волны, аддитивно) ----------
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);
