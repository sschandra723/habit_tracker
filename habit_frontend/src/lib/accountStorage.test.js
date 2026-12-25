import { expect, it } from "vitest";
import { accountStorage } from "./accountStorage";
import { tokens } from "./tokens";

it("remembers things about an account only until they sign out", () => {
    tokens.save({ accessToken: "access", refreshToken: "refresh" });
    accountStorage.setJSON("habits", ["Read"]);
    expect(accountStorage.getJSON("habits")).toEqual(["Read"]);

    tokens.clear();
    accountStorage.clear();
    accountStorage.setJSON("habits", ["Read"]); // an answer that was already on its way
    expect(accountStorage.getJSON("habits")).toBeNull();
    expect(localStorage.length).toBe(0);
});
