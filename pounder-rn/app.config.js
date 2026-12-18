import fs from "fs";
import path from "path";

export default ({ config }) => {
  // --------- ANDROID ----------
  const androidPath = path.resolve("./google-services.json");

  if (process.env.GOOGLE_SERVICES_JSON_BASE64) {
    // Base64 secret from EAS
    fs.writeFileSync(
      androidPath,
      Buffer.from(process.env.GOOGLE_SERVICES_JSON_BASE64, "base64")
    );
    config.android = {
      ...config.android,
      googleServicesFile: androidPath,
    };
    console.log("✅ Android google-services.json written from Base64");
  } else if (fs.existsSync(androidPath)) {
    // Local dev fallback
    config.android = {
      ...config.android,
      googleServicesFile: androidPath,
    };
    console.log("✅ Using local android/google-services.json");
  } else {
    console.warn("⚠️ No Android google-services.json found");
  }

  // --------- iOS ----------
  const iosPath = path.resolve("./GoogleService-Info.plist");

  if (process.env.GOOGLE_SERVICE_INFO_PLIST_BASE64) {
    // Base64 secret from EAS
    fs.writeFileSync(
      iosPath,
      Buffer.from(process.env.GOOGLE_SERVICE_INFO_PLIST_BASE64, "base64")
    );
    config.ios = {
      ...config.ios,
      googleServicesFile: iosPath,
    };
    console.log("✅ iOS GoogleService-Info.plist written from Base64");
  } else if (fs.existsSync(iosPath)) {
    // Local dev fallback
    config.ios = {
      ...config.ios,
      googleServicesFile: iosPath,
    };
    console.log("✅ Using local ios/GoogleService-Info.plist");
  } else {
    console.warn("⚠️ No iOS GoogleService-Info.plist found");
  }

  const buildEnv = process.env.BUILD_ENV || "development";
  const apsEnvironment = buildEnv === "production" ? "production" : "development";

  config.ios = {
    ...config.ios,
    entitlements: {
      ...(config.ios?.entitlements || {}),
      "aps-environment": apsEnvironment,
    },
  };

  if (process.env.EXPO_PUBLIC_PETS_PREVIEW === "1") {
    config.android.package = "com.petwrk.petwrk.preview";
    config.plugins = config.plugins.filter(plugin =>
      !String(Array.isArray(plugin) ? plugin[0] : plugin).startsWith("@react-native-firebase/")
    );
  }
  config.plugins.push("./plugins/withPetsRoomAndroid");
  return config;
};