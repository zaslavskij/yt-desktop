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
  // ad-hoc переподпись меняет cdhash → TCC-grant (Full Disk Access) от
  // предыдущей сборки перестаёт действовать, хотя тумблер в настройках
  // macOS выглядит включённым. Предупреждаем прямо в момент сборки.
  console.log(
    "[after-sign] ⚠ Full Disk Access: cdhash изменился — пересоздайте запись " +
      "в System Settings → Privacy & Security → Full Disk Access " +
      "(выделите приложение, «−», затем «+» и добавьте .app заново), " +
      "иначе чтение cookies браузера не будет работать.",
  );
}
