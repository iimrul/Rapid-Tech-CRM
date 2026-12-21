-- Runs once, when the database volume is first created.
-- crm_dev is created by POSTGRES_DB; these two are for automated tests,
-- and crm_demo is for the demo copy (pnpm demo:seed also creates it).
CREATE DATABASE crm_test;
CREATE DATABASE crm_e2e;
CREATE DATABASE crm_demo;
