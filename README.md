# MPC One Tutor

![Библиотека уроков MPC One Tutor](docs/screenshots/library.png)

Интерактивная карта Akai MPC One+ для обучения рядом с реальным устройством. Tutor подсвечивает нужные физические кнопки, пэды, энкодеры и точки на сенсорном экране. Последовательность можно задать простым JSON или YAML — вручную, из другого приложения или ИИ‑агентом.

## Что уже есть

- точная квадратная разметка MPC One+, выверенная по фотографии реального устройства;
- режимы «Схема», «Наложение 50%» и «Фото»;
- 16 пэдов, все аппаратные кнопки, Q‑Link, Data Dial и экран как отдельные программные ручки;
- подсветка одиночных действий и сочетаний, направления вращения и точки касания экрана;
- ручной переход по шагам и автопоказ с индивидуальной длительностью шага;
- отдельный экран выбора с категориями, сложностью, длительностью и прогрессом урока;
- десять встроенных уроков: от знакомства с панелью до lo-fi hip-hop и записи акустического инструмента через Looper;
- адаптивная раскладка, масштабирование и панорамирование на телефоне;
- импорт JSON/YAML, URL-параметр, `postMessage` и JavaScript API;
- встроенный LIVE-тренер: голосовой разговор через WebRTC и realtime-подсветка кнопок;
- русскоязычный интерфейс и доступное управление с клавиатуры.

## Запуск

Требуется Node.js 22.13+.

```bash
npm install
npm run dev
```

Откройте `http://localhost:3000`.

Чтобы включить голосовой LIVE-режим, создайте `.env.local`:

```bash
OPENAI_API_KEY=ваш_серверный_ключ
```

Ключ используется только серверным маршрутом для выпуска короткоживущего client secret и никогда не отправляется в JavaScript приложения. Браузер затем устанавливает прямое WebRTC-соединение с OpenAI Realtime API. В production добавьте `OPENAI_API_KEY` в защищённые переменные окружения хостинга.

Проверка production-сборки:

```bash
npm test
npm run build
```

## Формат сценария

```yaml
schemaVersion: 1
id: save-project
title: Сохранить проект
summary: Короткая последовательность от агента
steps:
  - title: Открыть Main
    instruction: Нажмите MAIN.
    control: main
    action: press
    duration: 2200

  - title: Сохранить
    instruction: Удерживайте SHIFT и нажмите BROWSE.
    control: save
    action: hold
    duration: 3000
```

`control` принимает одну строку, `controls` — массив для одновременного сочетания. Действия: `press`, `hold`, `turn`, `tap`. Для вращения можно добавить `direction: clockwise` или `counterclockwise`.

Касание экрана задаётся нормализованными координатами от `0` до `1`:

```yaml
- title: Нажать Load
  instruction: Коснитесь Load справа внизу.
  control: screen
  action: tap
  screen:
    x: 0.86
    y: 0.86
    label: Load
```

Готовые сценарии: [`first-beat.yaml`](examples/first-beat.yaml), [`lofi-hip-hop.yaml`](examples/lofi-hip-hop.yaml) и [`acoustic-instrument-looper.yaml`](examples/acoustic-instrument-looper.yaml).

## Control ID

Основные:

```text
screen
main, menu, browse, track-mix, track-mute, next-seq, tap-tempo, undo, shift
step-seq, tc, sampler, sample-edit, program-edit
rec, over-dub, stop, play, play-start
data-dial, dial-minus, dial-plus
q-link, q-link-1, q-link-2, q-link-3, q-link-4
bank-a, bank-b, bank-c, bank-d, bank-e, bank-f, bank-g, bank-h
pad-1 ... pad-16
full-level, 16-levels, copy, erase, note-repeat
```

Псевдонимы вторых функций автоматически подсвечивают `SHIFT` вместе с физической кнопкой:

```text
half-level, notes, delete, latch
grid, save, pad-mix, pad-mute, xyfx, prefs, global, redo
automation, tc-on-off, looper, q-link-edit, midi-control
bank-e, bank-f, bank-g, bank-h
```

## API для агента

После загрузки страницы доступен объект:

```js
window.MPCTutor.load(tutorialObject);
window.MPCTutor.play();
window.MPCTutor.pause();
window.MPCTutor.next();
window.MPCTutor.previous();
window.MPCTutor.controls();
window.MPCTutor.openLive();
window.MPCTutor.liveCue({
  title: "Откройте Looper",
  instruction: "Удерживайте SHIFT и нажмите SAMPLER.",
  controls: ["looper"],
  action: "hold"
});
```

Можно отправить сценарий из iframe или browser automation:

```js
window.postMessage({
  type: "mpc-tutor:load",
  tutorial: tutorialObject
}, "*");
```

Или передать URL-encoded JSON в `?sequence=...`.

В редакторе JSON/YAML кнопка «Скопировать промпт агенту» копирует компактную спецификацию формата и всех ручек.

## LIVE-протокол

LIVE-тренер использует `gpt-realtime-2.1` с голосом `marin`. Модель получает единственный UI-инструмент `show_controls`: перед голосовой инструкцией она обязана передать название шага, текст действия и один или несколько Control ID. Приложение валидирует их, раскрывает псевдонимы вроде `looper` или `save`, подсвечивает физические элементы и возвращает модели подтверждение показа.

Реализация следует официальным руководствам OpenAI: [Realtime API with WebRTC](https://developers.openai.com/api/docs/guides/realtime-webrtc) и [Realtime API with tools](https://developers.openai.com/api/docs/guides/realtime-mcp).

![LIVE-тренер с подсветкой Looper](docs/screenshots/live.png)

## Проверка геометрии

Исходная пользовательская фотография была перспективно выправлена до квадратной поверхности устройства. Все интерактивные зоны размечены в процентах от этой поверхности. В режиме «Наложение» фотография видна с 54% прозрачности под интерактивной схемой — это позволяет визуально проверять совпадение каждой кнопки, пэда и энкодера.

![Контрольное наложение разметки на фотографию](docs/screenshots/alignment-overlay.png)

Мобильные контрольные рендеры: [библиотека уроков](docs/screenshots/mobile-library.png), [LIVE-тренер](docs/screenshots/mobile-live.png) и [режим прохождения](docs/screenshots/mobile.png).

Аппаратная раскладка дополнительно проверена по официальному руководству Akai MPC. Координаты точек на сенсорном экране являются учебными: экранный интерфейс может отличаться между MPC 2 и MPC 3.

## Вклад в проект

Issues и pull requests приветствуются. Для нового урока достаточно добавить YAML-пример или предложить изменение встроенного пресета.

## Лицензия и товарные знаки

Код и включённые проектные материалы распространяются по лицензии [MIT](LICENSE). Akai, MPC и MPC One являются товарными знаками их владельцев. Проект не аффилирован с Akai Professional или inMusic. Фотография устройства предоставлена владельцем проекта для этой open-source реализации.
