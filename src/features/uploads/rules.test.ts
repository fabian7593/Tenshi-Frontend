import { describe, expect, it } from "vitest";
import {
  allDone,
  fromSaved,
  isSameFile,
  MAX_PART_BYTES,
  partBytesOf,
  percentOf,
  toSaved,
  type TrayItem,
} from "./rules";

const item = (change: Partial<TrayItem> = {}): TrayItem => ({
  key: "k1",
  name: "customers.csv",
  size: 1000,
  sent: 0,
  sending: 0,
  state: "uploading",
  tusId: "abcdef1234567890",
  resumable: true,
  problem: null,
  ...change,
});

describe("the upload tray", () => {
  it("sends parts no bigger than the backend takes, nor than the web lets through", () => {
    expect(partBytesOf(8 * 1024 * 1024)).toBe(MAX_PART_BYTES);
    expect(partBytesOf(1024 * 1024)).toBe(1024 * 1024);
    expect(partBytesOf(10)).toBe(64 * 1024);
    expect(partBytesOf(Number.NaN)).toBe(MAX_PART_BYTES);
    expect(partBytesOf(0)).toBe(MAX_PART_BYTES);
  });

  it("says how far an upload is, never 100 before it is done", () => {
    expect(percentOf(item({ sent: 500, sending: 250 }))).toBe(75);
    expect(percentOf(item({ sent: 1000 }))).toBe(99);
    expect(percentOf(item({ sent: 1000, state: "done" }))).toBe(100);
    expect(percentOf(item({ size: 0 }))).toBeNull();
  });

  it("knows the same file by its name and size", () => {
    expect(isSameFile(item(), { name: "customers.csv", size: 1000 })).toBe(true);
    expect(isSameFile(item(), { name: "customers.csv", size: 999 })).toBe(false);
    expect(isSameFile(item(), { name: "other.csv", size: 1000 })).toBe(false);
  });

  it("closes by itself only when everything ended well", () => {
    expect(allDone([])).toBe(false);
    expect(allDone([item({ state: "done" })])).toBe(true);
    expect(allDone([item({ state: "done" }), item({ state: "paused" })])).toBe(false);
    expect(allDone([item({ state: "failed" })])).toBe(false);
  });

  it("keeps the unfinished uploads it sends itself across a reload, waiting for their file", () => {
    const saved = toSaved([
      item({ key: "a", sent: 400 }),
      item({ key: "b", state: "paused", sent: 100 }),
      item({ key: "c", state: "done" }),
      item({ key: "d", state: "failed" }),
      item({ key: "e", resumable: false, tusId: null }),
    ]);
    const back = fromSaved(saved);
    expect(back.map((entry) => entry.key)).toEqual(["a", "b"]);
    expect(back.every((entry) => entry.state === "needs-file" && entry.sending === 0)).toBe(true);
    expect(back[0]?.sent).toBe(400);
    // Never the file: only what the tray needs to say what it was
    expect(Object.keys((JSON.parse(saved) as object[])[0] ?? {}).sort()).toEqual([
      "key",
      "name",
      "sent",
      "size",
      "state",
      "tusId",
    ]);
  });

  it("drops what does not read well", () => {
    expect(fromSaved(null)).toEqual([]);
    expect(fromSaved("{broken")).toEqual([]);
    expect(fromSaved('{"a":1}')).toEqual([]);
    expect(
      fromSaved('[{"key":"a","name":"x","size":5,"sent":2,"state":"uploading","tusId":"bad id!"}]'),
    ).toEqual([]);
    expect(
      fromSaved('[{"key":"a","name":"x","size":5,"sent":9,"state":"paused","tusId":"abcdefgh"}]')[0]
        ?.sent,
    ).toBe(5);
  });
});
