# База данных BeautyCRM

BeautyCRM хранит каталог, расписание и аккаунты в PostgreSQL.

## Схема

```mermaid
erDiagram
  masters ||--o{ master_services : masterId
  services ||--o{ master_services : serviceId
  master_services {
    int masterId PK, FK
    int serviceId PK, FK
  }
  clients ||--o{ appointments : clientId
  masters ||--o{ appointments : masterId
  services ||--o{ appointments : serviceId
  clients ||--o| client_accounts : clientId
  clients o|--o{ sessions : clientId
  clients {
    int id PK
    text name
    text phone
    text email
    boolean isVip
  }
  masters {
    int id PK
    text name
    text specialization
  }
  services {
    int id PK
    text name
    numeric price
    int duration
  }
  appointments {
    int id PK
    int clientId FK
    int masterId FK
    int serviceId FK
    date date
    time time
    text status
    text comment
  }
  client_accounts {
    int id PK
    int clientId FK
    text email UK
    text password_hash
  }
  sessions {
    text token_hash PK
    int clientId FK
    timestamptz expires_at
  }
```

Запись относится к одному клиенту, мастеру и услуге. У каждого из них может быть несколько записей. У клиента может быть один аккаунт. Сессия администратора хранится с пустым clientId. Пароль клиента хранится в виде хеша с солью. Активные записи одного мастера на одинаковые дату и время запрещает частичный уникальный индекс.

DDL с ограничениями находится в [01-schema.sql](sql/01-schema.sql). Скрипт [04-availability.sql](sql/04-availability.sql) добавляет проверку пересечения записей. [05-catalog.sql](sql/05-catalog.sql) заполняет каталог и расписание. Запросы SELECT, INSERT, UPDATE, DELETE, WHERE, ORDER BY, JOIN и GROUP BY собраны в [03-queries.sql](sql/03-queries.sql).

Мастер может оказывать несколько услуг, а услугу могут выполнять несколько мастеров. Связь задаёт таблица master_services с составным ключом.

## Подключение

В NestJS используется драйвер pg. Пул настраивается один раз через DATABASE_URL. PostgresService выполняет SQL с параметрами, а контроллеры сохраняют прежние URL. В клиентской записи clientId определяется на сервере из действующей сессии.
