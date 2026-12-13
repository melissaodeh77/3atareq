import { decodeRecord } from "../customer/customer";
import type { CustomerProfile } from "../customer/customer";
import { isObject } from "../purchases/purchase";
import { createDemoStore } from "./store";

export const directoryKey = "atareeq.customer-directory.v1";

function decode(value: unknown): Record<string, CustomerProfile> | null {
  if (!isObject(value)) return null;
  const profiles: Record<string, CustomerProfile> = {};
  for (const [id, item] of Object.entries(value)) {
    const record = decodeRecord(item);
    if (record?.kind !== "profile" || record.id !== id) return null;
    profiles[id] = record;
  }
  return profiles;
}

export function createCustomerDirectory() {
  const store = createDemoStore<Record<string, CustomerProfile>>(
    directoryKey,
    {},
    decode,
  );
  return {
    ...store,
    get(id: string) {
      return store.getSnapshot().value[id] ?? null;
    },
    upsert(profile: CustomerProfile) {
      store.refresh();
      const values = store.getSnapshot().value;
      if (JSON.stringify(values[profile.id]) !== JSON.stringify(profile))
        store.change({ ...values, [profile.id]: profile });
    },
    merge(profiles: readonly CustomerProfile[]) {
      store.refresh();
      const next = {
        ...store.getSnapshot().value,
        ...Object.fromEntries(profiles.map((row) => [row.id, row])),
      };
      return decode(next) ? store.change(next, true) : "failed";
    },
    replaceCustomers(
      ids: ReadonlySet<string>,
      profiles: readonly CustomerProfile[],
      finish = () => true,
    ) {
      const replacement = Object.fromEntries(
        profiles.map((profile) => [profile.id, profile]),
      );
      if (
        !decode(replacement) ||
        Object.keys(replacement).some((id) => !ids.has(id))
      )
        return false;
      store.refresh();
      return store.reset(
        (value) => ({
          ...Object.fromEntries(
            Object.entries(value).filter(([id]) => !ids.has(id)),
          ),
          ...replacement,
        }),
        finish,
      );
    },
    remove(ids: ReadonlySet<string>, finish = () => true) {
      store.refresh();
      return store.reset(
        (value) =>
          Object.keys(value).some((id) => ids.has(id))
            ? Object.fromEntries(
                Object.entries(value).filter(([id]) => !ids.has(id)),
              )
            : value,
        finish,
      );
    },
  };
}
export type CustomerDirectory = ReturnType<typeof createCustomerDirectory>;
