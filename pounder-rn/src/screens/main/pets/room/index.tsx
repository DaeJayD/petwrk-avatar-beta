import React from "react";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "@/navigation/types";
import { useAuth } from "@/providers/AuthProvider";
import RoomPicker from "./RoomPicker";

export default function PetsRoom({ navigation }: NativeStackScreenProps<RootStackParamList, "PetsRoom">) {
  const { user } = useAuth();
  return <RoomPicker key={user?.id ?? "guest"} owner={String(user?.id ?? "guest")} onBack={() => navigation.goBack()} />;
}
