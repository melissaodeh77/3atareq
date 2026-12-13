import { Inject, Injectable } from "@nestjs/common";
import { InjectConnection, InjectModel } from "@nestjs/mongoose";
import { Algorithm, hash, verify } from "@node-rs/argon2";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import {
  Types,
  type Connection,
  type Model,
  type ClientSession,
} from "mongoose";
import { ENVIRONMENT, type Environment } from "../../config/environment.js";
import { duplicate, fail, type Actor } from "../../common/http.js";
import type { Profile, RefreshSession, User } from "./auth.models.js";

const issuer = "atareeq-api";
const audience = "atareeq-web";
const refreshFormat = /^[a-zA-Z0-9_-]{43}$/;
const argon = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};
export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const hashPassword = (password: string) => hash(password, argon);
export function userResponse(user: User) {
  return {
    id: String(user._id),
    email: user.email,
    role: user.role,
    emailVerified: Boolean(user.emailVerifiedAt),
    status: user.status,
  };
}

@Injectable()
export class AuthService {
  private readonly accessKey: Uint8Array;
  private readonly dummyHash = hashPassword(
    randomBytes(32).toString("base64url"),
  );

  constructor(
    @Inject(ENVIRONMENT) readonly env: Environment,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel("User") private readonly users: Model<User>,
    @InjectModel("Profile") private readonly profiles: Model<Profile>,
    @InjectModel("RefreshSession")
    private readonly sessions: Model<RefreshSession>,
  ) {
    this.accessKey = new TextEncoder().encode(env.accessSecret);
  }

  private digest(value: string) {
    return createHmac("sha256", this.env.refreshSecret)
      .update(value)
      .digest("hex");
  }

  private async newSession(
    userId: Types.ObjectId,
    family: string,
    expiresAt: Date,
    session: ClientSession,
  ) {
    const raw = randomBytes(32).toString("base64url");
    await this.sessions.create(
      [
        {
          userId,
          family,
          digest: this.digest(raw),
          expiresAt,
          purgeAt: new Date(expiresAt.getTime() + 86400000),
        },
      ],
      { session },
    );
    return raw;
  }

  private async response(
    user: User,
    family: string,
    raw: string,
    expiresAt: Date,
  ) {
    const accessToken = await new SignJWT({ sid: family })
      .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
      .setSubject(String(user._id))
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(
        Math.min(
          Math.floor(expiresAt.getTime() / 1000),
          Math.floor(Date.now() / 1000) + this.env.accessSeconds,
        ),
      )
      .sign(this.accessKey);
    return {
      token: raw,
      expiresAt,
      body: { accessToken, tokenType: "Bearer", user: userResponse(user) },
    };
  }

  async register(
    email: string,
    password: string,
    nickname: string | undefined,
  ) {
    const passwordHash = await hashPassword(password);
    const family = randomUUID();
    const expiresAt = new Date(Date.now() + this.env.refreshSeconds * 1000);
    try {
      const { user, raw } = await this.connection.transaction(
        async (session) => {
          const user = new this.users({
            email: normalizeEmail(email),
            passwordHash,
            role: "customer",
          });
          await user.save({ session });
          await this.profiles.create(
            [{ userId: user._id, nickname: nickname?.trim() || null }],
            { session },
          );
          const raw = await this.newSession(
            user._id,
            family,
            expiresAt,
            session,
          );
          return { user, raw };
        },
      );
      return this.response(user, family, raw, expiresAt);
    } catch (error) {
      if (duplicate(error))
        return fail(409, "ACCOUNT_EXISTS", "The account already exists");
      throw error;
    }
  }

  async login(email: string, password: string) {
    const user = await this.users
      .findOne({ email: normalizeEmail(email) })
      .select("+passwordHash")
      .lean();
    const match = await verify(
      user?.passwordHash ?? (await this.dummyHash),
      password,
    );
    if (!user || !match || user.status !== "active")
      return fail(401, "LOGIN_FAILED", "Invalid credentials");
    const family = randomUUID();
    const expiresAt = new Date(Date.now() + this.env.refreshSeconds * 1000);
    const raw = await this.connection.transaction(async (session) => {
      const updated = await this.users.updateOne(
        { _id: user._id, status: "active" },
        { $set: { lastLoginAt: new Date() } },
        { session },
      );
      if (updated.matchedCount !== 1)
        return fail(401, "LOGIN_FAILED", "Invalid credentials");
      return this.newSession(user._id, family, expiresAt, session);
    });
    return this.response(user, family, raw, expiresAt);
  }

  async refresh(raw: string | undefined) {
    if (!raw || !refreshFormat.test(raw))
      return fail(401, "SESSION_INVALID", "Session is invalid");
    const result = await this.connection.transaction(async (session) => {
      const current = await this.sessions
        .findOne({ digest: this.digest(raw) })
        .session(session)
        .lean();
      const now = new Date();
      if (!current || current.revokedAt || current.expiresAt <= now)
        return { kind: "invalid" } as const;
      if (current.rotatedAt) {
        await this.sessions.updateMany(
          { family: current.family, revokedAt: null },
          { $set: { revokedAt: now } },
          { session },
        );
        return { kind: "reuse" } as const;
      }
      const user = await this.users
        .findOne({ _id: current.userId, status: "active" })
        .session(session)
        .lean();
      if (!user) return { kind: "invalid" } as const;
      await this.sessions.updateOne(
        { _id: current._id },
        { $set: { rotatedAt: now } },
        { session },
      );
      const replacement = await this.newSession(
        user._id,
        current.family,
        current.expiresAt,
        session,
      );
      return { kind: "valid", user, replacement, current } as const;
    });
    if (result.kind === "reuse")
      return fail(401, "SESSION_REUSED", "Session family was revoked");
    if (result.kind !== "valid")
      return fail(401, "SESSION_INVALID", "Session is invalid");
    return this.response(
      result.user,
      result.current.family,
      result.replacement,
      result.current.expiresAt,
    );
  }

  async logout(raw: string | undefined) {
    if (!raw || !refreshFormat.test(raw)) return;
    const current = await this.sessions
      .findOne({ digest: this.digest(raw) })
      .select("family")
      .lean();
    if (current)
      await this.sessions.updateMany(
        { family: current.family, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
  }

  async logoutAll(actor: Actor) {
    await this.sessions.updateMany(
      { userId: actor.id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  async authenticate(token: string): Promise<Actor> {
    let subject: string | undefined;
    let family: unknown;
    try {
      const { payload } = await jwtVerify(token, this.accessKey, {
        algorithms: ["HS256"],
        issuer,
        audience,
        typ: "at+jwt",
        requiredClaims: ["sub", "exp", "iat", "sid"],
      });
      subject = payload.sub;
      family = payload.sid;
    } catch {
      return fail(
        401,
        "INVALID_ACCESS_TOKEN",
        "Valid authentication is required",
      );
    }
    if (
      !subject ||
      !/^[0-9a-f]{24}$/.test(subject) ||
      typeof family !== "string" ||
      !/^[0-9a-f-]{36}$/.test(family)
    )
      return fail(
        401,
        "INVALID_ACCESS_TOKEN",
        "Valid authentication is required",
      );
    const id = new Types.ObjectId(subject);
    const [user, active] = await Promise.all([
      this.users
        .findOne({ _id: id, status: "active" })
        .select("role staff.branches")
        .lean(),
      this.sessions.exists({
        userId: id,
        family,
        rotatedAt: null,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }),
    ]);
    if (!user || !active)
      return fail(401, "SESSION_INVALID", "Session is invalid");
    return {
      id,
      family,
      role: user.role,
      branches: user.staff?.branches ?? [],
    };
  }

  async me(actor: Actor) {
    const user = await this.users
      .findOne({ _id: actor.id, status: "active" })
      .lean();
    if (!user) return fail(401, "SESSION_INVALID", "Session is invalid");
    return userResponse(user);
  }
}
