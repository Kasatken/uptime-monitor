# Как запустить Vigil и подключить свои сервисы

Пошаговая инструкция: от пустого сервера до уведомлений в Telegram.

## 0. Быстро проверить онлайн бесплатно: Render + Neon

Если нужно просто убедиться, что всё работает в интернете, без своего сервера. Оба сервиса бесплатные, карта не нужна, вход через GitHub.

- **Neon** — бесплатный Postgres (0,5 ГБ, не удаляется со временем).
- **Render** — бесплатный хостинг, сам собирает проект из GitHub и выдаёт адрес с HTTPS.

Ограничение бесплатного Render: без посетителей сервис **засыпает через 15 минут**, и проверки останавливаются, пока кто-нибудь не откроет страницу (первое открытие занимает 30–60 секунд). Для проверки этого достаточно, для настоящего мониторинга нужен сервер (раздел 1).

### Шаг 1. База в Neon

1. Зарегистрируйтесь на [neon.tech](https://neon.tech) через GitHub.
2. Создайте проект: имя любое, регион **Europe (Frankfurt)**, рядом с Render.
3. На главной странице проекта нажмите **Connect** и скопируйте строку подключения вида
   `postgresql://user:password@ep-....eu-central-1.aws.neon.tech/neondb?sslmode=require`.
   Если в конце есть `&channel_binding=require`, уберите эту часть.

Это пароль от базы: никуда не публикуйте и не коммитьте.

### Шаг 2 (по желанию). Демо-данные

Чтобы сразу увидеть графики и историю за 90 дней, заполните базу с компьютера:

```bash
DATABASE_URL="строка из Neon" npm run seed:demo -w @vigil/api
```

Миграции применятся сами. Потом демо-мониторы можно удалить в панели и добавить свои.

### Шаг 3. Деплой в Render

1. Зарегистрируйтесь на [render.com](https://render.com) через GitHub и разрешите доступ к репозиторию `uptime-monitor` (подходит и приватный).
2. **New → Blueprint**, выберите репозиторий. Render найдёт файл `render.yaml` и покажет сервис `vigil`.
3. Заполните переменные, которые он попросит:
   - `ADMIN_PASSWORD` — пароль от панели, минимум 12 символов (`openssl rand -base64 18`);
   - `DATABASE_URL` — строка из Neon;
   - `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID` — по желанию, см. раздел 5, можно оставить пустыми.

   `JWT_SECRET` Render сгенерирует сам, адрес сервиса приложение тоже возьмёт само.
4. Нажмите **Apply**. Сборка идёт 3–5 минут, логи видны в панели Render.
5. Откройте адрес вида `https://vigil-xxxx.onrender.com` — это страница статуса. Панель — `/admin`.

Что проверить:

- войти в панель и создать монитор на свой сайт — первая проверка пройдёт сразу;
- индикатор «Онлайн» в шапке зелёный, значит WebSocket работает;
- нажать «Проверить» — в журнале появится новая строка без перезагрузки;
- открыть страницу статуса в другом браузере без входа — там видны только публичные мониторы.

После каждого `git push` в `main` Render пересобирает и перезапускает сервис сам.

## 1. Где запускать

Важно: **не запускайте Vigil на том же сервере, который он проверяет.** Если этот VPS упадёт, мониторинг упадёт вместе с ним и никого не предупредит. Подойдёт:

- второй самый дешёвый VPS у другого провайдера (лучше всего);
- домашний сервер или Raspberry Pi;
- на худой конец тот же VPS, но тогда добавьте внешний heartbeat (см. раздел 6), чтобы узнать, если умер сам Vigil.

Нужно: Linux, Node.js 24+, домен или поддомен (например, `status.example.com`), направленный на сервер.

## 2. Установка

```bash
git clone https://github.com/Kasatken/uptime-monitor.git /opt/vigil
cd /opt/vigil
npm ci
cp apps/api/.env.example apps/api/.env
```

Сгенерируйте секреты:

```bash
openssl rand -base64 24   # пароль администратора
openssl rand -base64 32   # JWT_SECRET
```

Откройте `apps/api/.env` и заполните:

```dotenv
NODE_ENV=production
APP_URL=https://status.example.com
ADMIN_PASSWORD=<первая строка>
JWT_SECRET=<вторая строка>
STATUS_PAGE_TITLE=Статус моих сервисов
```

В режиме `production` приложение **не запустится**, если оставить значения из примера, пароль короче 12 символов или `APP_URL` без https. Это защита от случайного выкладывания «как есть».

Соберите:

```bash
npm run build
```

Данные по умолчанию хранятся в `apps/api/.data/pglite` (встроенный Postgres, отдельно ставить ничего не нужно). Если у вас уже есть Postgres, укажите `DATABASE_URL=postgres://user:pass@host:5432/vigil`, миграции применятся сами.

Сколько памяти нужно:

| Вариант                               | Память процесса Vigil                               |
| ------------------------------------- | --------------------------------------------------- |
| С отдельным Postgres (`DATABASE_URL`) | около 110 МБ, плюс сам Postgres 50–80 МБ            |
| Со встроенным PGlite                  | около 180 МБ, в первые секунды после запуска больше |

Цифры с ограничением кучи из команды запуска (`--max-old-space-size=128`), без него Node занимает примерно вдвое больше. Встроенного PGlite хватает для личного сервера; отдельный Postgres (`sudo apt install postgresql`) экономнее, если он у вас уже стоит. Процессор почти не нужен: шесть мониторов с проверкой раз в минуту занимают меньше 1% одного ядра.

### Или через Docker Compose

Если на сервере уже есть Docker, разделы 2 и 3 можно заменить одной командой: поднимутся Vigil и отдельный Postgres.

```bash
git clone https://github.com/Kasatken/uptime-monitor.git /opt/vigil
cd /opt/vigil
cp .env.docker.example .env
nano .env        # APP_URL, ADMIN_PASSWORD, JWT_SECRET, POSTGRES_PASSWORD (только hex: openssl rand -hex 32)
docker compose up -d --build
docker compose logs -f vigil
```

Приложение слушает только `127.0.0.1:3000`, HTTPS даёт Caddy из раздела 4 (или `tailscale serve`). Данные Postgres лежат в томе `postgres-data`. Чтобы попробовать на ноутбуке по `http://localhost:3000`, раскомментируйте `NODE_ENV=development` в `.env`.

## 3. Автозапуск через systemd

Создайте пользователя и сервис:

```bash
sudo useradd --system --home /opt/vigil vigil
sudo chown -R vigil:vigil /opt/vigil
sudo nano /etc/systemd/system/vigil.service
```

```ini
[Unit]
Description=Vigil uptime monitor
After=network-online.target
Wants=network-online.target

[Service]
User=vigil
WorkingDirectory=/opt/vigil/apps/api
ExecStart=/usr/bin/node --max-old-space-size=128 --max-semi-space-size=2 --env-file=.env --enable-source-maps dist/main.js
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/opt/vigil/apps/api/.data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now vigil
journalctl -u vigil -f        # логи
```

## 4. HTTPS через Caddy

Caddy сам получит сертификат Let's Encrypt и проксирует WebSocket без дополнительных настроек.

```bash
sudo apt install caddy
sudo nano /etc/caddy/Caddyfile
```

```caddy
status.example.com {
	reverse_proxy localhost:3000
}
```

```bash
sudo systemctl reload caddy
```

Закройте порт 3000 снаружи, наружу должны смотреть только 80 и 443:

```bash
sudo ufw allow 22,80,443/tcp
sudo ufw enable
```

Caddy должен работать **на той же машине**: приложение доверяет заголовку `X-Forwarded-For` только от localhost, иначе ограничение попыток входа будет считать всех одним пользователем.

Теперь:

- `https://status.example.com` — публичная страница статуса;
- `https://status.example.com/admin` — панель (пароль из `ADMIN_PASSWORD`).

## 5. Уведомления в Telegram

Vigil пишет в Telegram:

- 🔴 монитор упал и 🟢 снова заработал (со временем простоя);
- 🟡 предупреждение: SSL скоро истекает, ответ медленнее порога, срок близко (не чаще раза в 6 часов на монитор);
- 🚫 сервис недоступен из другой страны, хотя отсюда работает (см. раздел 7).

1. Откройте [@BotFather](https://t.me/BotFather), отправьте `/newbot`, придумайте имя. Скопируйте токен вида `123456:ABC...`.
2. Напишите своему боту любое сообщение (например, `/start`). Без этого бот не сможет вам писать.
3. Узнайте свой chat id: откройте в браузере
   `https://api.telegram.org/bot<ТОКЕН>/getUpdates`
   и найдите `"chat":{"id":123456789`. Это число и есть chat id.
   Чтобы уведомления шли в группу, добавьте бота в группу, напишите там что-нибудь и возьмите id из того же ответа (у групп он отрицательный, например `-1001234567890`).
4. Добавьте в `apps/api/.env`:

   ```dotenv
   TELEGRAM_BOT_TOKEN=123456:ABC...
   TELEGRAM_CHAT_ID=123456789
   ```

5. Перезапустите: `sudo systemctl restart vigil`. В логах появится строка `Alert channels: telegram`.

Проверка: создайте TCP-монитор на заведомо закрытый порт (например, `127.0.0.1:5999`, «Тревога после» = 1). Через минуту придёт сообщение «🔴 … не работает». Потом удалите монитор.

### Команды бота

Бот отвечает в чате `TELEGRAM_CHAT_ID` (сообщения из других чатов он игнорирует):

| Команда            | Что делает                                                     |
| ------------------ | -------------------------------------------------------------- |
| `/status`          | сводка: что лежит, что с проблемами, сколько работает          |
| `/mute 1h`         | не присылать уведомления час; можно `30m`, `2h30m`, `1d`, `2ч` |
| `/mute 2h переезд` | то же с причиной, она будет видна в панели                     |
| `/unmute`          | снова присылать уведомления                                    |

Список команд появится в меню бота сам. Если тот же бот уже читает обновления в другой программе, Telegram разрешает только одного читателя: задайте `TELEGRAM_COMMANDS=false`, и Vigil будет только отправлять сообщения.

Тишину можно включить и в панели: кнопка «Тишина» на главной (для всех мониторов) или на странице монитора (для одного). Проверки и история продолжаются, молчат только уведомления.

Slack, Discord или свой бот: укажите `ALERT_WEBHOOK_URL`, Vigil отправит туда JSON с полями `text` (Slack) и `content` (Discord), а также `event` (`monitor.down`, `monitor.recovered`, `monitor.warning`, `monitor.region-down`, `monitor.region-recovered`) для своих обработчиков.

## 6. Подключаем свои сервисы

Все мониторы добавляются в панели кнопкой «Новый монитор» (или клавишей `N`).

### Сайты

Тип «Сайт или API».

- **Адрес:** главная страница или, лучше, специальный адрес проверки (`/health`, `/api/ping`), если он есть.
- **Страница должна содержать** (в дополнительных настройках): текст, который есть только на рабочей странице, например название магазина в футере. Это ловит случаи, когда сервер отвечает 200, но показывает ошибку или пустую заглушку.
- **Медленно, если дольше:** например, 1500 мс. Монитор станет жёлтым, а не красным.
- Срок SSL-сертификата проверяется сам: за 7 дней до истечения монитор станет жёлтым.

### VPS

Тип «TCP-порт»: `ваш-сервер:22` (SSH), `:5432` (Postgres), `:443` и так далее. Проверяется, что порт принимает соединения.

### DNS

Тип «DNS»: имя (например, `example.com`) и тип записи A или AAAA. В поле «Ожидаемые адреса» перечислите IP через запятую: монитор упадёт, если в ответе окажется адрес не из списка. Так видно и перехват записи, и забытый переезд на новый сервер. В дополнительных настройках можно задать свой DNS-сервер, например `1.1.1.1`.

### Сроки: оплата сервера, домен

Тип «Срок»:

- **Указать дату** — дата и повтор: разово, каждый месяц (оплата VPS) или каждый год. После даты монитор сам перейдёт на следующий период.
- **Срок домена** — Vigil узнает дату окончания регистрации через RDAP (раз в 12 часов) и покажет её на карточке.

«Предупредить за» N дней — монитор пожелтеет и придёт 🟡; «Тревога за» M дней — монитор станет красным, откроется инцидент.

### Cron-задачи и бэкапы

Тип «Cron-задача». После создания на странице монитора появится адрес вида
`https://status.example.com/api/heartbeat/<токен>` и готовая строка для crontab.

Главное, ставить вызов через `&&`, чтобы сигнал уходил **только при успехе**:

```cron
0 3 * * *  /opt/scripts/backup.sh && curl -fsS -m 10 --retry 3 https://status.example.com/api/heartbeat/<токен> > /dev/null
```

Если сигнал не придёт за интервал плюс «допустимую задержку», придёт тревога.

Чтобы следить за самим Vigil, заведите бесплатный внешний heartbeat-сервис (например, healthchecks.io) и пингуйте его из cron, только если Vigil отвечает:

```cron
*/5 * * * *  curl -fsS -m 10 https://status.example.com/api/health > /dev/null && curl -fsS -m 10 https://hc-ping.com/<ваш-uuid> > /dev/null
```

### Публичная страница

У каждого монитора есть переключатель «Показывать на странице статуса» и поле «Публичное название». Посетители видят только название, статус и аптайм. Адреса, хосты и тексты ошибок не показываются никогда.

## 7. Проверки из других стран

Сервер с Vigil видит ваши сайты из одной сети. Чтобы узнать, открывается ли сайт, например, из России, поставьте там **агента**: это один файл на Node.js, ему не нужны ни база, ни открытый порт. Агент сам забирает список HTTP, TCP и DNS мониторов и отправляет результаты.

1. В панели откройте «Регионы», введите название (`Москва`) и код страны (`RU`), нажмите «Создать и получить команду».
2. Скопируйте команды. **Токен показывается один раз**, в базе хранится только его хеш.
3. На сервере в нужной стране (нужен Node.js 24+):

   ```bash
   sudo useradd --system --home /opt/vigil-probe vigil-probe
   sudo mkdir -p /opt/vigil-probe && cd /opt/vigil-probe
   sudo curl -fsSo vigil-probe.mjs https://status.example.com/api/probe/agent.mjs
   sudo nano /etc/systemd/system/vigil-probe.service
   ```

   ```ini
   [Unit]
   Description=Vigil probe
   After=network-online.target
   Wants=network-online.target

   [Service]
   User=vigil-probe
   WorkingDirectory=/opt/vigil-probe
   Environment=VIGIL_URL=https://status.example.com
   Environment=PROBE_TOKEN=vgp_...
   ExecStart=/usr/bin/node --max-old-space-size=48 vigil-probe.mjs
   Restart=always
   RestartSec=10
   NoNewPrivileges=true
   ProtectSystem=strict

   [Install]
   WantedBy=multi-user.target
   ```

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now vigil-probe
   journalctl -u vigil-probe -f    # «запущен, проверок: N»
   ```

Агенту нужен доступ к Vigil по адресу `VIGIL_URL`. Если Vigil стоит дома за Tailscale, добавьте сервер агента в ту же сеть Tailscale и укажите адрес вида `https://vigil.ваша-сеть.ts.net`.

Как это выглядит: на странице монитора появится карточка «Из других регионов». Если отсюда сайт работает, а из региона нет столько проверок подряд, сколько указано в «Тревога после», на карточке будет «Недоступен: RU» и придёт 🚫. Если монитор не работает у всех, отдельной региональной тревоги не будет.

Удалите агента в панели — его токен сразу перестанет работать.

## 8. Prometheus и Grafana

Задайте `METRICS_TOKEN` (не короче 16 символов, например `openssl rand -hex 24`) и перезапустите Vigil. Без него `/api/metrics` отвечает 404.

```yaml
# prometheus.yml
scrape_configs:
  - job_name: vigil
    scheme: https
    metrics_path: /api/metrics
    authorization:
      credentials: <METRICS_TOKEN>
    static_configs:
      - targets: [status.example.com]
```

Метрики: `vigil_monitor_up`, `vigil_monitor_degraded`, `vigil_monitor_response_ms`, `vigil_monitor_uptime_24h_ratio`, `vigil_monitor_cert_expiry_timestamp_seconds`, `vigil_monitor_due_timestamp_seconds`, `vigil_region_up`, `vigil_incidents_open`, `vigil_probe_last_seen_timestamp_seconds`. У мониторов метки `id`, `name` и `type`, у региональных ещё `probe` и `region`.

## 9. Безопасность: короткий чек-лист

- [ ] Только HTTPS (`APP_URL=https://…`), Caddy перед приложением на той же машине.
- [ ] Порт 3000 закрыт файрволом.
- [ ] Длинный случайный `ADMIN_PASSWORD` и `JWT_SECRET`, `.env` не попадает в git (он в `.gitignore`).
- [ ] Адрес heartbeat — это секрет: кто знает токен, может «отмечать» задачу. Не публикуйте его.
- [ ] Токен агента тоже секрет: с ним можно присылать результаты от имени региона. Если он утёк, удалите агента и создайте нового.
- [ ] `METRICS_TOKEN` задан только если Prometheus действительно нужен.
- [ ] Выйти со всех устройств: смените `JWT_SECRET` и перезапустите сервис.
- [ ] Резервная копия: остановите сервис и скопируйте `apps/api/.data/pglite` (или делайте `pg_dump`, если используете Postgres).

## 10. Обновление

```bash
cd /opt/vigil
git pull
npm ci
npm run build
sudo systemctl restart vigil
```

С Docker Compose:

```bash
cd /opt/vigil
git pull
docker compose up -d --build
```

Миграции базы применяются автоматически при запуске. Агенты в регионах обновляются той же командой `curl`, что и при установке, и `sudo systemctl restart vigil-probe`.
