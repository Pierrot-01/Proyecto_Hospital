import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/modules/identity/infrastructure/persistence/schema.ts',
  out: './src/modules/identity/infrastructure/persistence/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_ADMIN_URL ?? 'postgresql://hhrh_admin:hhrh_admin_password@localhost:5432/hhrh',
  },
  strict: true,
  verbose: true,
});
