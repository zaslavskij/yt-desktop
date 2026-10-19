import { execFileSync } from "node:child_process";
import path from "node:path";

/**
 * afterSign-хук electron-builder.
 *
 * Проблема: electron-builder подписывает .app до копирования extraResources
 * (бинари в Resources/bin/). Итоговая подпись не покрывает ресурсы →
 * spctl «code has no resources but signature indicates they must be present».
 *
 * Решение: после штатной подписи electron-builder переподписываем .app
 * целиком (--deep --sign -), чтобы печать покрыла все файлы в бандле,
 * включая extraResources. Это происходит ДО упаковки DMG/ZIP,
 * поэтому артефакты содержат корректно подписанный .app.
 */
export default async function afterSign(context) {
  const appPath = path.join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
  );

  console.log(`[after-sign] переподпись: ${appPath}`);
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], {
    stdio: "inherit",
  });

  // Проверяем, что подпись валидна
  execFileSync(
    "codesign",
    ["--verify", "--deep", "--strict", "--verbose=2", appPath],
    {
      stdio: "inherit",
    },
  );

  console.log("[after-sign] подпись валидна ✓");
}
