-- Table definitions from the AMS v3.00 server hotfix.
CREATE TABLE IF NOT EXISTS `ams_users` (
  `id` varchar(64) NOT NULL,
  `name` varchar(150) NOT NULL,
  `username` varchar(100) NOT NULL,
  `email` varchar(255) DEFAULT NULL,
  `role_name` varchar(100) DEFAULT NULL,
  `department_id` varchar(64) DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `permissions_json` longtext NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `initials` varchar(10) DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ams_users_username` (`username`),
  UNIQUE KEY `uq_ams_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ams_app_state` (
  `id` tinyint unsigned NOT NULL,
  `state_json` longtext NOT NULL,
  `baseline_json` longtext DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` varchar(64) NOT NULL,
  `log_timestamp` varchar(40) NOT NULL,
  `action_name` varchar(50) DEFAULT NULL,
  `module_name` varchar(100) DEFAULT NULL,
  `description` longtext DEFAULT NULL,
  `entity_id` varchar(100) DEFAULT NULL,
  `asset_id` varchar(64) DEFAULT NULL,
  `note_comment` longtext DEFAULT NULL,
  `event_type` varchar(100) DEFAULT NULL,
  `audit_source` varchar(100) DEFAULT NULL,
  `user_id` varchar(64) DEFAULT NULL,
  `user_name` varchar(150) DEFAULT NULL,
  `username` varchar(100) DEFAULT NULL,
  `department_id` varchar(64) DEFAULT NULL,
  `department_name` varchar(255) DEFAULT NULL,
  `service_date` varchar(20) DEFAULT NULL,
  `service_type` varchar(100) DEFAULT NULL,
  `biomed_ref` varchar(100) DEFAULT NULL,
  `document_ref` varchar(100) DEFAULT NULL,
  `labor_cost` decimal(15,2) DEFAULT NULL,
  `part_cost` decimal(15,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_audit_logs_timestamp` (`log_timestamp`),
  KEY `idx_audit_logs_asset` (`asset_id`),
  KEY `idx_audit_logs_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ams_file_blobs` (
  `document_id` varchar(64) NOT NULL,
  `asset_id` varchar(64) DEFAULT NULL,
  `original_name` varchar(255) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `size_bytes` int unsigned NOT NULL,
  `file_data` longblob NOT NULL,
  `storage_category` varchar(100) DEFAULT NULL,
  `storage_record_folder` varchar(150) DEFAULT NULL,
  `storage_path` varchar(500) DEFAULT NULL,
  `uploaded_by` varchar(64) DEFAULT NULL,
  `uploaded_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`document_id`),
  KEY `idx_ams_file_blobs_asset` (`asset_id`),
  KEY `idx_ams_file_blobs_uploaded` (`uploaded_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ams_notifications` (
  `id` varchar(64) NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `route_name` varchar(100) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ams_notifications_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
