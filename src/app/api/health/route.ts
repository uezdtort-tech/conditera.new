import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { storageInfo } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Health-check для оркестратора / мониторинга.
 * Проверяет связность с БД и конфигурацию хранилища.
 * 200 — всё в порядке, 503 — БД недоступна.
 */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      db: "up",
      storage: {
        driver: storageInfo.driver,
        supabaseConfigured: storageInfo.supabaseConfigured,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[health] db check failed:", error);
    return NextResponse.json(
      { status: "error", db: "down", timestamp: new Date().toISOString() },
      { status: 503 },
    );
  }
}
