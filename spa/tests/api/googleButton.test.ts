import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RenderGoogleButton } from "../../src/api/googleButton";

const google = { initialize: vi.fn(), renderButton: vi.fn() };
let render: RenderGoogleButton;

beforeEach(async () => {
  vi.resetModules(); // the module remembers that the script is loaded
  render = (await import("../../src/api/googleButton")).renderGoogleButton;
});

afterEach(() => {
  document.head.replaceChildren();
  delete window.google;
  vi.clearAllMocks();
});

const scripts = () => document.head.querySelectorAll("script");

describe("Google button", () => {
  it("loads Google's script once, draws the button and passes the token on", async () => {
    const parent = document.createElement("div");
    const onCredential = vi.fn();

    const drawn = [render(parent, "id-1", onCredential), render(parent, "id-1", onCredential)];
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0].src).toBe("https://accounts.google.com/gsi/client");
    window.google = { accounts: { id: google } };
    scripts()[0].dispatchEvent(new Event("load"));
    await Promise.all(drawn);

    expect(google.renderButton.mock.calls[0][0]).toBe(parent);
    const options = google.initialize.mock.calls[0][0];
    expect(options.client_id).toBe("id-1");
    options.callback({ credential: "token" });
    expect(onCredential).toHaveBeenCalledExactlyOnceWith("token");
  });

  it("fails when the script is blocked, and tries again the next time", async () => {
    const parent = document.createElement("div");

    const first = render(parent, "id-1", vi.fn());
    scripts()[0].dispatchEvent(new Event("error"));
    await expect(first).rejects.toThrow("could not be loaded");

    void render(parent, "id-1", vi.fn());
    expect(scripts()).toHaveLength(2);
  });
});
