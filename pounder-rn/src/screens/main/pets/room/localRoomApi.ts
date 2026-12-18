import AsyncStorage from "@react-native-async-storage/async-storage";
import type { RoomApi } from "./PetsRoomScreen";

export function localRoomApi(profile: string): RoomApi {
  const session = Date.now().toString(36);
  return {
    async json<T>(path: string, payload?: { session?: string; action?: string; level?: number }): Promise<T> {
      if (path.endsWith("/bond")) {
        const key = profile + ":bond";
        const bond = JSON.parse((await AsyncStorage.getItem(key)) ?? '{"points":0}');
        if (payload?.session && payload.session !== bond.last) {
          bond.points += 5;
          bond.last = payload.session;
          await AsyncStorage.setItem(key, JSON.stringify(bond));
        }
        return { profile, session, points: bond.points } as T;
      }
      if (!path.endsWith("/furnishing")) throw Error("Unknown room request");
      const key = profile + ":furnishing";
      let state = Number(await AsyncStorage.getItem(key));
      if (payload) {
        if (payload.action === "unlock" && !state && (payload.level ?? 0) >= 4) state = 1;
        if (payload.action === "equip" && state === 1) state = 2;
        if (payload.action === "unequip" && state === 2) state = 1;
        await AsyncStorage.setItem(key, String(state));
      }
      return { state } as T;
    },
  };
}
