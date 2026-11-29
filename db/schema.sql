-- 오늘의 커피: 주문 테이블
-- 서버가 시작될 때 자동으로 만들어지지만, 직접 만들 때는 이 파일을 실행하세요.

CREATE DATABASE IF NOT EXISTS todays_coffee
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE todays_coffee;

CREATE TABLE IF NOT EXISTS orders (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,   -- 주문 ID
  items        JSON         NOT NULL,                  -- 주문 내역 [{id, name, price, qty, subtotal}]
  item_count   INT UNSIGNED NOT NULL,                  -- 총 잔 수
  total_amount INT UNSIGNED NOT NULL,                  -- 총 금액(원)
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3), -- 주문 시간(UTC)
  PRIMARY KEY (id),
  KEY idx_orders_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
