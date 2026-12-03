import { useEffect, useState } from "react";
import { ipc } from "@/lib/ipc";
import { useMessages } from "@/hooks/useMessages";

/**
 * Подвал приложения: номер версии (app.getVersion() из main-процесса,
 * канал app:version). Пока версия не получена (или получить её не удалось)
 * подвал не рендерится.
 */
export function AppFooter() {
  const m = useMessages();
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void ipc.app
      .version()
      .then((v) => {
        if (alive) setVersion(v);
      })
      .catch(() => {
        /* получить версию не удалось — подвал не показываем */
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!version) return null;

  return (
    <footer className="border-line text-ink-4 mt-12 border-t pt-6 pb-2 text-center text-xs">
      {m.app.version(version)}
    </footer>
  );
}
