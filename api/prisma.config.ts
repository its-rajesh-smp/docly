import { defineConfig } from 'prisma/config';
import { databaseUrl } from './src/config/utils/config.util.js';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: databaseUrl() },
});
