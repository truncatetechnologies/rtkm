const { withProjectBuildGradle } = require("expo/config-plugins");

// AdMob's play-services-ads (25.4.0+) ships Kotlin 2.3.0 metadata, but Expo SDK 56
// compiles with Kotlin 2.1.20 and fails the metadata version check. This tells the
// 2.1.20 compiler to read the newer metadata instead of erroring out.
// Runs on every prebuild so the fix survives regenerating the android/ folder.
const MARKER = "-Xskip-metadata-version-check";
const BLOCK = `
// Added by withAdmobKotlinMetadataFix: allow Kotlin 2.1.20 to read play-services-ads (AdMob) 2.3.0 metadata.
allprojects {
  tasks.matching { it.name.startsWith("compile") && it.name.endsWith("Kotlin") }.configureEach {
    compilerOptions {
      freeCompilerArgs.add("${MARKER}")
    }
  }
}
`;

module.exports = function withAdmobKotlinMetadataFix(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") return cfg;
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += BLOCK;
    }
    return cfg;
  });
};
