# AMS on Laravel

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
composer serve
```

Open [localhost:8000](http://localhost:8000) and sign in as `admin` with the password you entered when creating the account.

The browser assets are bundled in `public/` and require no npm build. For other web servers, set the document root to `public/` and route application requests to its `index.php`. To support the original upload and state limits, set PHP's `upload_max_filesize` to at least `5M` and `post_max_size` to at least `52M`. The local `composer serve` command sets those limits for its own PHP process. Open `/diagnostics.php` as a system administrator to check the web process and database settings.

## Database contents

The ZIP supplied five server table definitions in `AMS_v3.00_server_hotfix.sql`. Those definitions are in `database/schema/server.sql`. The 14 business table definitions in `database/schema/business.sql` were reconstructed from the SQL queries and field mappings in the supplied PHP files. The migrations create both sets inside `ams`.

The `ams:load-inventory` command adds fictional hospital records with equipment, departments, suppliers, agreements, service history, audit entries, reminders, staff profiles, and attachments. Maintenance and agreement dates are relative to the day you load the inventory. The command requires empty business tables on the first run and preserves the existing administrator. Staff profiles use randomly generated passwords. Skip the command if you are importing your own inventory. A subsequent run leaves the installed inventory and any edits intact.

Migrations alone create empty business tables. The ZIP does not contain the full legacy SQL dump or its business records. If you have that dump, import it into `ams` before migrating. Check the dump for any `CREATE DATABASE` or `USE` statements that point to the old database. The migration creates missing tables and leaves existing tables in place. If you already imported the original administrator, skip the administrator creation command.

## Daily SQL backups

AMS schedules a backup every day at **2:00 a.m. Asia/Manila** and keeps the latest 14 successful daily copies. Each `.sql` file includes the AMS schema and data, including accounts, audit history, and uploaded document bytes. System administrators can see the latest backup time and download the file from **My profile → Daily SQL backup**.

1. Install the dump utility matching your database server. AMS uses `mysqldump` by default. Set `AMS_SQL_DUMP_BINARY=/usr/bin/mariadb-dump` for MariaDB if needed. Run the scheduler as the same OS user that runs AMS so the web app can read the private backups.
2. Set `AMS_SQL_BACKUP_DIR` to a private persistent directory outside the web root, or use the default `storage/app/private/sql-backups`. Backups contain password hashes and documents. Restrict access and keep a securely stored copy off the application host so you can recover after losing the server. Use one scheduler on the host that can write to this directory.
3. Add the following entry to that user's crontab, replacing the app and PHP paths. Skip this step if this installation already runs the Laravel scheduler every minute.

   ```cron
   * * * * * cd /path/to/AMS && /usr/bin/php artisan schedule:run
   ```

4. Run `php artisan ams:backup-sql` to create today's first backup and confirm it appears in your profile. Inspect `php artisan schedule:list` and `storage/logs/sql-backup.log` to check the schedule and results. A failed dump leaves earlier copies available. Avoid running schema migrations during the dump.

### Restore a backup

1. Choose a trusted backup from before the incident. Create a separate empty database on a compatible server and grant the AMS database account access to it. For example, create a database named `ams_recovery` with the same character set and collation as the original.
2. Import the selected file into the recovery database with the matching client. For a MariaDB dump, use `mariadb` in place of `mysql`. Specify the recovery host and port if needed.

   ```sh
   mysql -h recovery-host -u recovery_user -p ams_recovery < ams-YYYY-MM-DD.sql
   ```

3. Point a test instance of AMS at the recovery database. Verify sign-in, recent records, and representative document downloads. When ready to switch production, stop writes, point the production database configuration at the verified database, and refresh cached Laravel configuration and any long-running workers. Preserve the original database until the recovery is accepted.

## Tests

`composer test` checks the guest pages and API. To run the database workflow test, create a separate, disposable database named `ams_test` and run the following using an account that can create and drop tables in that database.

```sh
AMS_TEST_MYSQL=1 DB_DATABASE=ams_test composer test
```

The database test rebuilds `ams_test` and checks sign-in, CSRF, redirects, asset creation and editing, reference records, agreements, service history, audit search, file upload and download, PMS notifications, and sign-out.
