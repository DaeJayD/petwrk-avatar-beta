const { withProjectBuildGradle, withAppBuildGradle } = require("expo/config-plugins");

function insert(config, anchor, lines) {
  const gradle = config.modResults;
  if (gradle.contents.includes(lines)) return config;
  if (gradle.language !== "groovy" || !gradle.contents.includes(anchor)) {
    throw new Error("Check the Expo Android template for Pets Room build settings: " + anchor);
  }
  gradle.contents = gradle.contents.replace(anchor, anchor + "\n" + lines);
  return config;
}

module.exports = function withPetsRoomAndroid(config) {
  config = withProjectBuildGradle(config, mod =>
    insert(mod, 'apply plugin: "expo-root-project"', `ext.ndkVersion = "28.2.13676358"
subprojects {
  if (name == 'rive-app_react-native') {
    pluginManager.withPlugin('com.android.library') {
      androidComponents.finalizeDsl { library -> library.ndkVersion = rootProject.ext.ndkVersion }
    }
  }
}`));
  return withAppBuildGradle(config, mod => {
    insert(mod, "android {", '    externalNativeBuild.cmake.version = "3.31.6"');
    return insert(mod, "defaultConfig {", `        externalNativeBuild.cmake.arguments '-DCMAKE_OBJECT_PATH_MAX=200',
            "-DCMAKE_PROJECT_appmodules_INCLUDE=" + rootProject.file("../plugins/picker.cmake").absolutePath.replace(File.separator, "/")`);
  });
};
