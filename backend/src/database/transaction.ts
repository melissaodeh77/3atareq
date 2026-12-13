import type { ClientSession, Connection } from "mongoose";

export async function transaction<T>(
  connection: Connection,
  work: (session: ClientSession) => Promise<T>,
) {
  const session = await connection.startSession();
  try {
    return await session.withTransaction(() => work(session), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    });
  } finally {
    await session.endSession();
  }
}
