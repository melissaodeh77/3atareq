import { Controller, Get, Module } from "@nestjs/common";
import { InjectConnection, MongooseModule } from "@nestjs/mongoose";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Connection } from "mongoose";
import {
  ENVIRONMENT,
  EnvironmentModule,
  type Environment,
} from "../config/environment.js";
import { fail } from "../common/http.js";

@ApiTags("Health")
@Controller("health")
class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Get("live")
  @ApiOperation({ summary: "Process liveness" })
  live() {
    return { status: "live" };
  }

  @Get("ready")
  @ApiOperation({
    summary: "MongoDB connectivity and transaction-capable topology",
  })
  async ready() {
    const database = this.connection.db;
    if (this.connection.readyState !== 1 || !database)
      return fail(503, "DATABASE_UNAVAILABLE", "MongoDB is unavailable");
    try {
      const hello = await database.command({ hello: 1 }, { timeoutMS: 1500 });
      if (!hello.setName && hello.msg !== "isdbgrid")
        return fail(
          503,
          "DATABASE_TOPOLOGY",
          "MongoDB transactions are unavailable",
        );
      return { status: "ready" };
    } catch {
      return fail(503, "DATABASE_UNAVAILABLE", "MongoDB is unavailable");
    }
  }
}

@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [EnvironmentModule],
      inject: [ENVIRONMENT],
      useFactory: (env: Environment) => ({
        uri: env.mongoUri,
        dbName: env.database,
        autoIndex: false,
        autoCreate: false,
        bufferCommands: false,
        maxPoolSize: 25,
        serverSelectionTimeoutMS: 6000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 15000,
        retryAttempts: 0,
      }),
    }),
  ],
  controllers: [HealthController],
})
export class DatabaseModule {}
