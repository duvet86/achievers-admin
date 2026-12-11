import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import invariant from "tiny-invariant";

import { PrismaClient } from "~/prisma/client";

declare global {
  var __db__: PrismaClient;
}

invariant(process.env.DATABASE_HOST, "DATABASE_HOST must be set");
invariant(process.env.DATABASE_NAME, "DATABASE_NAME must be set");
invariant(process.env.DATABASE_USER, "DATABASE_USER must be set");
invariant(process.env.DATABASE_PASSWORD, "DATABASE_PASSWORD must be set");

function createPrismaClient() {
  const adapter = new PrismaMariaDb({
    host: process.env.DATABASE_HOST,
    port: 3306,
    connectionLimit: 5,
    database: process.env.DATABASE_NAME,
    user: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    // TLS with server certificate verification (Node's bundled CA store).
    ssl: process.env.DATABASE_SSL === "true",
  });

  return new PrismaClient({ adapter });
}

let prisma: PrismaClient;

// this is needed because in development we don't want to restart
// the server with every change, but we want to make sure we don't
// create a new connection to the DB with every change either.
// in production we'll have a single connection to the DB.
if (process.env.NODE_ENV === "production") {
  prisma = createPrismaClient();
} else {
  if (!global.__db__) {
    global.__db__ = createPrismaClient();
  }
  prisma = global.__db__;
  void prisma.$connect();
}

export { prisma };
