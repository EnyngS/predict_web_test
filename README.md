# SmartFront

Монорепозиторий с демо-приложением и локальными пакетами для предиктора пользовательских действий.

## Состав

- `@diplom/predictor-core` - основная TypeScript-логика предиктора без привязки к React, DOM и браузерным API.
- `@diplom/predictor-react` - React-хуки и обертки для интеграции предиктора в приложение.
- `@diplom/demo` - демо-интерфейс для проверки работы пакетов.

## Структура

```text
apps/
  demo/
packages/
  predictor-core/
  predictor-react/
```

## Основные команды

```bash
npm install
npm run dev
npm run build
```
