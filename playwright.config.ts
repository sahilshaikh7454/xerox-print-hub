import 'dotenv/config'
import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'./e2e',fullyParallel:false,workers:1,timeout:420000,reporter:'list',
 use:{baseURL:process.env.E2E_BASE_URL||process.env.APP_URL||'http://localhost:3000',trace:'retain-on-failure',navigationTimeout:120000,viewport:{width:1280,height:900}},
})
