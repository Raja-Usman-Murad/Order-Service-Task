/**
 * Loads and validates environment configuration. Credentials never live in code.
 */
import dotenv from 'dotenv';
import { QueueDriver, QueueDriverValue } from '../constants';

dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  db: {
    host: required('DB_HOST', '127.0.0.1'),
    port: Number(process.env.DB_PORT ?? 3306),
    name: required('DB_NAME', 'orders'),
    user: required('DB_USER', 'orders'),
    password: required('DB_PASSWORD', 'orders'),
  },
  redis: {
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6379),
  },
  queueDriver: (process.env.QUEUE_DRIVER ?? QueueDriver.MEMORY) as QueueDriverValue,
};

export function isTestEnv(): boolean {
  return env.nodeEnv === 'test';
}
