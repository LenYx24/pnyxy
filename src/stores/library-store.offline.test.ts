import { beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

const getUser = vi.fn();
vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { getUser: () => getUser() }, from: vi.fn() },
}));

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: null } });
});

async function setup(online: boolean, orgId: string | null) {
  const storage = await import("@/lib/annotation-storage");
  const { useNetworkStore } = await import("./network-store");
  const { useOrgStore } = await import("./org-store");
  const { useLibraryStore } = await import("./library-store");
  useNetworkStore.setState({ online: () => online });
  useOrgStore.setState({ currentOrgId: orgId });
  return { storage, useLibraryStore };
}

const entry = (id: string) => ({
  source: "uploaded" as const,
  id,
  folder_id: null,
  added_at: "2026-12-01T00:00:00Z",
  book: { id, title: id },
});

describe("library list offline", () => {
  it("shows the mirrored list offline without touching the network", async () => {
    const { storage, useLibraryStore } = await setup(false, null);
    await storage.saveLibraryMirror("org-1", [entry("b1"), entry("b2")]);

    await useLibraryStore.getState().fetchLibrary(true);

    const s = useLibraryStore.getState();
    expect(s.books.map((b) => b.id)).toEqual(["b1", "b2"]);
    expect(s.isLoading).toBe(false);
    // views gate on lastFetchedAt; 0 marks a stale-but-loaded list
    expect(s.lastFetchedAt.books).toBe(0);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("ignores a mirror that belongs to another org", async () => {
    const { storage, useLibraryStore } = await setup(false, "org-2");
    await storage.saveLibraryMirror("org-1", [entry("b1")]);

    await useLibraryStore.getState().fetchLibrary(true);

    expect(useLibraryStore.getState().books).toEqual([]);
    expect(useLibraryStore.getState().isLoading).toBe(false);
  });

  it("offline with no mirror ends in an empty, non-loading state", async () => {
    const { useLibraryStore } = await setup(false, null);
    await useLibraryStore.getState().fetchLibrary(true);
    expect(useLibraryStore.getState().books).toEqual([]);
    expect(useLibraryStore.getState().isLoading).toBe(false);
    expect(useLibraryStore.getState().lastFetchedAt.books).toBe(0);
  });
});
