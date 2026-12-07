# Участие в разработке

## Ветки и Pull Request

- Прямой push в `main` запрещён (branch protection на GitHub + локальный
  pre-push hook). Все изменения — через ветки и Pull Request.
- Перед мержем зелёным должен быть статус-чек **CI** (typecheck, lint,
  format, тесты).
- Мерж squash'ится: заголовок PR становится сообщением коммита.

## Заголовки PR — Conventional Commits

Заголовок PR обязан соответствовать Conventional Commits — по нему
release-please считает следующую версию:

| Префикс                              | Пример                      | Bump версии |
| ------------------------------------ | --------------------------- | ----------- |
| `feat:`                              | `feat: превью ролика`       | minor       |
| `fix:`                               | `fix: дубли в списке задач` | patch       |
| `feat!:` / `BREAKING CHANGE` в теле  | `feat!: новый IPC-контракт` | major       |
| `chore:`, `docs:`, `refactor:` и пр. | `docs: обновить README`     | без релиза  |

Можно указывать scope: `feat(downloader): ...`. Валидирует workflow
**PR title**.

## Релизы (semver через release-please)

1. Коммиты `feat:` / `fix:` накапливаются в `main`.
2. Бот release-please ведёт PR **«Release vX.Y.Z»**: поднимает версию в
   `package.json`, дописывает `CHANGELOG.md`.
3. Merge этого PR создаёт тег `vX.Y.Z` и GitHub Release с release notes.
4. Workflow **Release** собирает macOS dmg/zip и прикладывает артефакты
   к GitHub Release.

Версию руками не поднимаем — её считает release-please от последнего тега.

Для работы бота в репозитории должен лежать секрет `RELEASE_PLEASE_TOKEN` —
fine-grained PAT владельца (Contents + Pull requests: Read and write на
репозиторий). Без него job **Release Please** падает с ошибкой «GitHub Actions
is not permitted to create or approve pull requests»; срок токена истекает —
периодически перевыпускайте его и обновляйте секрет (см. `AGENTS.md`).

## Локальный pre-push hook

`npm install` прописывает `core.hooksPath=.githooks`; hook блокирует push в
`main`. Это convenience, а не защита (обходится `git push --no-verify`) —
настоящая защита на стороне GitHub.
