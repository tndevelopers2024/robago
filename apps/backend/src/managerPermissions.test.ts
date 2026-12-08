// What a super admin may hand to managers.
import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { cleanManagerPermissions } from "@robago/shared";

beforeAll(() => {
    process.env.MONGO_URI = "mongodb://localhost:27017/test";
    process.env.JWT_ACCESS_SECRET = "test-access-secret-1234567890";
    process.env.JWT_REFRESH_SECRET = "test-refresh-secret-1234567890";
    process.env.CORS_ORIGIN = "http://localhost:5173";
});

describe("choosing what managers can do", () => {
    it("never hands out user management, and adds what a choice depends on", () => {
        expect(cleanManagerPermissions(["users.manage", "nonsense"])).toEqual([]);
        expect(cleanManagerPermissions(["expenses.manage"]).sort()).toEqual(["expenses.entry", "expenses.manage"]);
        expect(cleanManagerPermissions(["catalog.delete"]).sort()).toEqual(["catalog.delete", "catalog.manage"]);
    });

    it("only a super admin may change it", async () => {
        const { createApp } = await import("./app.js");
        const { signAccessToken } = await import("./utils/jwt.js");
        const manager = signAccessToken({ sub: "m1", phoneNumber: "9000000001", role: "manager" });
        const res = await request(createApp())
            .put("/api/v1/users/manager-permissions")
            .set("Authorization", `Bearer ${manager}`)
            .send({ permissions: [] });
        expect(res.status).toBe(403);
    });
});
