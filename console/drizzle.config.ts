import type { Config } from 'drizzle-kit';

const config: Config = {
  schema: './server/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: './data/builds.db',
  },
  verbose: true,
  strict: true,
};

export default config;
