// Where the sign-in token is kept: the phone's secure storage; Quick view (web) has none, so it uses app storage.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

type SecureStoreModule = typeof import("expo-secure-store");

const secure: SecureStoreModule | null =
  Platform.OS !== "web" && requireOptionalNativeModule("ExpoSecureStore") ? (require("expo-secure-store") as SecureStoreModule) : null;

export async function readSecret(key: string): Promise<string | null> {
  try {
    return secure ? await secure.getItemAsync(key) : await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function writeSecret(key: string, value: string | null): Promise<void> {
  try {
    if (secure) {
      if (value == null) await secure.deleteItemAsync(key);
      else await secure.setItemAsync(key, value);
    } else if (value == null) await AsyncStorage.removeItem(key);
    else await AsyncStorage.setItem(key, value);
  } catch {
    // Storage full or locked: the person signs in again next launch.
  }
}

type CryptoModule = typeof import("expo-crypto");
const nativeCrypto: CryptoModule | null =
  Platform.OS !== "web" && requireOptionalNativeModule("ExpoCrypto") ? (require("expo-crypto") as CryptoModule) : null;

/** A fresh key for one write, so a retry of the same write is never applied twice. */
export function newKey(): string {
  if (nativeCrypto) return nativeCrypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
