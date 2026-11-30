import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";

export function crearPrisma(pool) {
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}
