# BeautyCRM

BeautyCRM — учебный проект для салона красоты. Клиент может записаться на услугу и посмотреть статус визита. Администратор ведёт список клиентов, мастеров и услуг, настраивает графики работы и обрабатывает записи.

Интерфейс написан на React и TypeScript, сервер — на NestJS, данные хранятся в PostgreSQL.

## Как запустить проект

Понадобятся Node.js 22, PostgreSQL и два терминала PowerShell. Команды ниже выполняются из папки проекта.

### 1. Подготовить базу

Для первого запуска создай в pgAdmin базу `beautycrm`. Открой для неё **Query Tool** и выполни файлы из папки `backend/sql` в этом порядке:

1. [01-schema.sql](backend/sql/01-schema.sql)
2. [04-availability.sql](backend/sql/04-availability.sql)
3. [05-catalog.sql](backend/sql/05-catalog.sql)
4. [06-master-services.sql](backend/sql/06-master-services.sql)
5. [07-appointment-history.sql](backend/sql/07-appointment-history.sql)

Если база уже настроена и в ней есть записи, используй её. Если применены первые четыре скрипта из списка, а последняя миграция ещё не применена, сделай резервную копию базы и выполни только `07-appointment-history.sql`.

### 2. Запустить сервер

В первом терминале выполни:

```powershell
cd backend
npm.cmd ci
$env:DATABASE_URL = 'postgresql://postgres:YOUR_DB_PASSWORD@localhost:5432/beautycrm'
$env:ADMIN_EMAIL = 'admin@example.test'
$env:ADMIN_PASSWORD = 'YOUR_ADMIN_PASSWORD'
npm.cmd run start:dev
```

В `DATABASE_URL` подставь пароль пользователя PostgreSQL. Если имя пользователя, порт или имя базы отличаются, укажи свои значения. Спецсимволы в пароле для этой строки нужно закодировать как для URL. Почту и пароль администратора задай отдельно. Пароль администратора должен быть длиной от 8 до 128 символов.

### 3. Открыть сайт

Во втором терминале, в корне проекта, выполни:

```powershell
npm.cmd ci
npm.cmd run dev
```

- [BeautyCRM](http://localhost:5173/BeautyCRM/) — вход в панель администратора.
- [Запись клиента](http://localhost:5173/BeautyCRM/#/booking) — регистрация, вход и запись на услугу.
- [Swagger](http://localhost:3000/api/docs) — описание и проверка запросов к серверу.

## Что показать на защите

В кабинете клиента выбери услугу, подходящего мастера и свободное время. После отправки заявки её статус можно посмотреть в разделе «Мои записи». В панели администратора можно создать запись вручную, подтвердить визит и настроить выходные или перерывы мастера.

Для проверки API в Swagger выполни `POST /booking/login` с данными администратора и вставь токен из ответа в **Authorize**. Создай тестовый визит, найди его по идентификатору в PostgreSQL и повтори запрос после перезапуска NestJS. [Описание базы](backend/LAB4.md) и [SQL-запросы для лабораторной № 4](backend/sql/03-queries.sql) лежат в папке `backend`.

## Лабораторная № 2

Для показа учебного API запусти `npm.cmd run api` в корне проекта. Во втором терминале задай `$env:VITE_API_URL = 'http://localhost:3001'` и выполни `npm.cmd run dev`. Онлайн-запись через аккаунт клиента работает с NestJS.
