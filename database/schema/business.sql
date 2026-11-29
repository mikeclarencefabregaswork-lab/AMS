-- Business tables reconstructed from the AMS v3 queries.
CREATE TABLE IF NOT EXISTS status_list (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    status_name VARCHAR(255) NOT NULL UNIQUE,
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS category_list (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category_name VARCHAR(255) NOT NULL UNIQUE,
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS provider_list (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    provider_name VARCHAR(255) NOT NULL UNIQUE,
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS risk_list (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    risk_name VARCHAR(255) NOT NULL UNIQUE,
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS manufacturers (
    id INT UNSIGNED PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    man_status VARCHAR(20) NOT NULL DEFAULT 'Active',
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS suppliers (
    key_id INT UNSIGNED PRIMARY KEY,
    supplier_id VARCHAR(64),
    supplier_name VARCHAR(255) NOT NULL,
    supplier_address TEXT,
    contact_number VARCHAR(100),
    email_add VARCHAR(255),
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS dept_list (
    key_id INT UNSIGNED PRIMARY KEY,
    deptcode VARCHAR(64),
    warecode VARCHAR(64),
    department VARCHAR(255) NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS ecri_list (
    ecri_code VARCHAR(64) PRIMARY KEY,
    asset_category VARCHAR(255),
    asset_class VARCHAR(255),
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS asset_info (
    asset_id VARCHAR(64) PRIMARY KEY,
    bizbox_code VARCHAR(64),
    equipment_name VARCHAR(255),
    asset_category VARCHAR(255),
    ecri_code VARCHAR(64),
    a_manufacturer VARCHAR(255),
    serial_number VARCHAR(100),
    department VARCHAR(255),
    a_location VARCHAR(255),
    a_supplier VARCHAR(255),
    purchase_date DATE,
    expected_life VARCHAR(50),
    expected_life_months INT,
    warranty VARCHAR(50),
    end_of_warranty DATE,
    risk_code VARCHAR(255),
    p_frequency VARCHAR(50),
    last_pms DATE,
    next_pms DATE,
    pms_date DATE,
    purchase_price DECIMAL(15,2),
    asset_model VARCHAR(150),
    a_status VARCHAR(255),
    owner_category VARCHAR(100),
    pms_provider VARCHAR(255),
    asset_custodian VARCHAR(150),
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME,
    updated_at DATETIME
);

CREATE TABLE IF NOT EXISTS rental_info (
    record_id VARCHAR(64) PRIMARY KEY,
    equipment VARCHAR(255),
    serial_number VARCHAR(100) NOT NULL,
    model VARCHAR(150),
    rental_date DATE,
    pulled_out_date DATE,
    end_date DATE,
    department VARCHAR(255),
    supplier VARCHAR(255),
    rental_status VARCHAR(255),
    contact VARCHAR(100),
    rental_remarks TEXT,
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME,
    updated_at DATETIME,
    INDEX (rental_date, serial_number)
);

CREATE TABLE IF NOT EXISTS tieup_info (
    record_id VARCHAR(64) PRIMARY KEY,
    equipment VARCHAR(255),
    serial_number VARCHAR(100) NOT NULL,
    model VARCHAR(150),
    tieup_date DATE,
    end_date DATE,
    department VARCHAR(255),
    supplier VARCHAR(255),
    tieup_status VARCHAR(255),
    contact VARCHAR(100),
    remarks TEXT,
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME,
    updated_at DATETIME,
    INDEX (tieup_date, serial_number)
);

CREATE TABLE IF NOT EXISTS asset_history (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    asset_id VARCHAR(64) NOT NULL,
    asset_note TEXT NOT NULL,
    post_date VARCHAR(50) NOT NULL,
    service_date DATE,
    service_type VARCHAR(20),
    biomed_ref VARCHAR(25),
    document_ref VARCHAR(25),
    username VARCHAR(20),
    department VARCHAR(80),
    asset_custodian VARCHAR(100),
    labor_cost DECIMAL(15,2),
    part_cost DECIMAL(15,2),
    INDEX (post_date),
    INDEX (asset_id)
);

CREATE TABLE IF NOT EXISTS rental_history (
    report_number VARCHAR(25) PRIMARY KEY,
    post_date VARCHAR(50) NOT NULL,
    equipment_name VARCHAR(100),
    serial_number VARCHAR(50),
    department VARCHAR(100),
    service_date DATE,
    service_type VARCHAR(20),
    particulars TEXT,
    username VARCHAR(50),
    INDEX (post_date),
    INDEX (serial_number)
);

CREATE TABLE IF NOT EXISTS tieup_history (
    report_number VARCHAR(25) PRIMARY KEY,
    post_date VARCHAR(50) NOT NULL,
    equipment_name VARCHAR(100),
    serial_number VARCHAR(50),
    department VARCHAR(100),
    service_date DATE,
    service_type VARCHAR(20),
    particulars TEXT,
    username VARCHAR(50),
    INDEX (post_date),
    INDEX (serial_number)
);
