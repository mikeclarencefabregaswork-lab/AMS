# AMS v3 on Laravel

The Demo Company Asset Management System runs on Laravel 13 and MySQL. It uses the original page templates, styles, images, and JavaScript modules. The original `.php` links and JSON endpoints are Laravel routes, so existing links and browser workflows carry over.

## Start locally

Use PHP 8.3 or later with PDO MySQL, Composer, and a running MySQL server. Create the database once using a MySQL account with permission to create schemas.

```sql
CREATE DATABASE IF NOT EXISTS ams CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

From this project directory:

```sh
composer install
cp .env.example .env
php artisan key:generate
```

Set `DB_HOST`, `DB_PORT`, `DB_USERNAME`, and `DB_PASSWORD` in `.env` for your MySQL server. Leave `DB_DATABASE=ams`. Set `DB_SOCKET` if you connect over a Unix socket.

```sh
php artisan migrate
php artisan ams:admin
php artisan ams:load-inventory
php artisan serve
```

Open [localhost:8000](http://localhost:8000) and sign in as `admin` with the password you entered when creating the account.

The browser assets are bundled in `public/` and require no npm build. For other web servers, set the document root to `public/` and route application requests to its `index.php`. To support the original upload and state limits, set PHP's `upload_max_filesize` to at least `5M` and `post_max_size` to at least `52M`. Open `/diagnostics.php` after signing in to check installation and database settings.

## Database contents

The ZIP supplied five server table definitions in `AMS_v3.00_server_hotfix.sql`. Those definitions are in `database/schema/server.sql`. The 14 business table definitions in `database/schema/business.sql` were reconstructed from the SQL queries and field mappings in the supplied PHP files. The migrations create both sets inside `ams`.

The `ams:load-inventory` command adds fictional hospital records with equipment, departments, suppliers, agreements, service history, audit entries, reminders, staff profiles, and attachments. Maintenance and agreement dates are relative to the day you load the inventory. The command requires empty business tables on the first run and preserves the existing administrator. Staff profiles use randomly generated passwords. Skip the command if you are importing your own inventory. A subsequent run leaves the installed inventory and any edits intact.

Migrations alone create empty business tables. The ZIP does not contain the full legacy SQL dump or its business records. If you have that dump, import it into `ams` before migrating. Check the dump for any `CREATE DATABASE` or `USE` statements that point to the old database. The migration creates missing tables and leaves existing tables in place. If you already imported the original administrator, skip the administrator creation command.

## Tests

`composer test` checks the guest pages and API. To run the database workflow test, create a separate, disposable database named `ams_test` and run the following using an account that can create and drop tables in that database.

```sh
AMS_TEST_MYSQL=1 DB_DATABASE=ams_test composer test
```

The database test rebuilds `ams_test` and checks sign-in, CSRF, redirects, asset creation and editing, reference records, agreements, service history, audit search, file upload and download, PMS notifications, and sign-out.
