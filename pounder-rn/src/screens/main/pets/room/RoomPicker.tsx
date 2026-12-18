import React, { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PetsRoomScreen, currentRoomVersion, type Species } from "./PetsRoomScreen";
import { localRoomApi } from "./localRoomApi";

import * as ImagePicker from "expo-image-picker";
import { apiClient } from "@/lib/api";

type Avatar = { species: Species; id: string; sceneUrl: string; version: number };
const scenes = { dog: require("./dog.riv"), cat: require("./cat.riv") };

export default function RoomPicker({ owner, onBack }: { owner: string; onBack: () => void }) {
  const [room, open] = useState<{ species: Species; avatar?: Avatar }>();
  const [species, select] = useState<Species>("dog");
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function pick() {
    setMessage("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 });
      if (!result.canceled) setPhoto(result.assets[0]);
    } catch {
      setMessage("Could not open your photos. Check photo access and try again.");
    }
  }

  async function generate() {
    if (!photo || busy) return;
    if (owner === "guest") {
      setMessage("Sign in to generate an avatar. You can still visit a demo pet.");
      return;
    }
    if ((photo.fileSize ?? 0) > 10 * 1024 * 1024) {
      setMessage("Choose a photo under 10 MB.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.append("species", species);
      form.append("photo", {
        uri: photo.uri, name: photo.fileName || "pet.jpg", type: photo.mimeType || "image/jpeg",
      } as unknown as Blob);
      const { data } = await apiClient.postFormData<Avatar>("/pets-room/avatars/", form, {
        timeout: 180000,
      });
      if (!data.id || data.species !== species || data.version !== currentRoomVersion ||
          !/^https:\/\//.test(data.sceneUrl)) {
        setMessage("The server returned an incompatible room. Try again.");
        return;
      }
      open({ species, avatar: data });
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      const messages: Record<number, string> = {
        401: "Sign in again to generate an avatar.",
        403: "Sign in to generate an avatar.",
        413: "Choose a photo under 10 MB.",
        422: "Choose a clearer photo of one pet and check the species.",
        429: "Generation is busy or the limit was reached. Try again later.",
        504: "Generation took too long. Please retry.",
      };
      setMessage(messages[status ?? 0] ?? "Avatar generation is unavailable. Try again or visit a demo pet.");
    } finally {
      setBusy(false);
    }
  }

  if (room) return <SavedRoom owner={owner} {...room} onBack={() => open(undefined)} />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#faf7ff" }}>
      <ScrollView contentContainerStyle={{ padding: 22, gap: 16 }}>
        <Pressable accessibilityRole="button" onPress={onBack} style={{ paddingVertical: 10 }}>
          <Text style={{ color: "#58338b", fontSize: 16 }}>Back to Petwrk</Text>
        </Pressable>
        <Text style={{ fontSize: 30, color: "#33244b", fontWeight: "700" }}>Pets Room</Text>
        <View style={{ backgroundColor: "white", borderRadius: 20, padding: 18, gap: 16 }}>
          <Text style={{ fontSize: 18, fontWeight: "600", color: "#33244b" }}>Create an avatar from a photo</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {(["dog", "cat"] as const).map(kind => (
              <Pressable key={kind} disabled={busy} accessibilityRole="button"
                accessibilityState={{ selected: species === kind }} onPress={() => select(kind)}
                style={{ flex: 1, padding: 14, borderRadius: 14, backgroundColor: species === kind ? "#58338b" : "#f4eefb" }}>
                <Text style={{ textAlign: "center", fontWeight: "600", color: species === kind ? "white" : "#58338b" }}>
                  {kind === "dog" ? "Dog" : "Cat"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" disabled={busy} onPress={pick}
            style={{ borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#d5c7e9" }}>
            {photo && <Image source={{ uri: photo.uri }} resizeMode="contain" style={{ height: 160, marginBottom: 12 }} />}
            <Text style={{ textAlign: "center", color: "#58338b" }}>{photo ? "Replace photo" : "Choose photo"}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={!photo || busy} onPress={generate}
            style={{ backgroundColor: "#58338b", opacity: !photo || busy ? 0.55 : 1, padding: 16, borderRadius: 14 }}>
            <Text style={{ textAlign: "center", color: "white", fontWeight: "700" }}>{busy ? "Generating..." : "Generate avatar"}</Text>
          </Pressable>
          {!!message && <Text accessibilityRole="alert">{message}</Text>}
        </View>
        <Text style={{ fontSize: 18, fontWeight: "600", color: "#33244b" }}>Try a demo pet</Text>
        {(["dog", "cat"] as const).map(kind => (
          <Pressable key={kind} disabled={busy} accessibilityRole="button" onPress={() => open({ species: kind })}
            style={{ backgroundColor: "#eee6fa", borderRadius: 16, padding: 18 }}>
            <Text style={{ color: "#53317d", fontSize: 17, fontWeight: "600" }}>{kind === "dog" ? "Visit dog" : "Visit cat"}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function SavedRoom({ owner, species, avatar, onBack }: {
  owner: string; species: Species; avatar?: Avatar; onBack: () => void;
}) {
  const id = "pets-room:" + owner + ":" + species + (avatar ? ":" + avatar.id : "");
  const [api] = useState(() => localRoomApi(id));
  const [care, setCare] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(id).then(setCare).catch(() => setFailed(true));
  }, [id]);
  if (care === undefined) return (
    <SafeAreaView style={{ padding: 24 }}>
      <Text>{failed ? "Could not load saved care." : "Opening room…"}</Text>
      <Pressable accessibilityRole="button" onPress={onBack}><Text style={{ paddingVertical: 16 }}>Back to pets</Text></Pressable>
    </SafeAreaView>
  );
  return <PetsRoomScreen pet={{ runId: id, species, care: care ?? undefined, roomVersion: currentRoomVersion }}
    source={avatar ? { uri: avatar.sceneUrl } : scenes[species]} api={api} onSaveCare={snapshot => AsyncStorage.setItem(id, snapshot)} onBack={onBack} />;
}
