# Score Analytics

Расширение для Chrome (Manifest V3) для быстрой аналитики в **Rolling Scopes School** (`app.rs.school`):
- распределение баллов по выбранному таску (таблица + средний балл, медиана, график Chart.js);
- личная статистика по GitHub-нику (ранг, общий скор, баллы и % по каждому таску);
- просмотр отзывов по cross-check;
- список активных дедлайнов с обратным отсчётом в реальном времени.

## Установка в Chrome
1. Откройте `chrome://extensions/`
2. Включите **Режим разработчика** (Developer mode) в правом верхнем углу
3. Нажмите **Загрузить распакованное расширение** (Load unpacked)
4. Выберите папку `extension/` внутри этого репозитория

> Перед использованием убедитесь, что вы авторизованы на [app.rs.school](https://app.rs.school/).

## Структура проекта
- `extension/manifest.json` — конфигурация Manifest V3
- `extension/popup.html`, `extension/styles.css` — интерфейс popup-окна
- `extension/src/api.js` — клиент RS School API с кэшированием и отменой запросов (`AbortController`)
- `extension/src/analytics.js` — чистые функции расчёта аналитики, дедлайнов и валидации URL
- `extension/src/charts.js` — управление жизненным циклом графиков `Chart.js`
- `extension/src/storage.js` — безопасное чтение GitHub-ника из cookie `dotcom_user`
- `extension/src/ui.js` — безопасный рендеринг DOM без `innerHTML`
- `extension/src/main.js` — контроллер приложения
- `tests/` — unit-тесты на встроенном `node:test`
- `scripts/check.js` — проверка `manifest.json` и синтаксиса ES-модулей

## Разработка и проверка
Требуется Node.js 18+:

```bash
npm run check
npm test
```
