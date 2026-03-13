import { notarize } from "@electron/notarize";
import { join } from "node:path";

export default async function notarizeApp(context) {
  const { electronPlatformName, appOutDir, packager } = context;

  if (electronPlatformName !== "darwin") {
    return;
  }

  const appleId = process.env.APPLE_ID;
  const applePassword = process.env.APPLE_APP_SPECIFIC_PASSWORD;
  const teamId = process.env.APPLE_TEAM_ID;

  if (!appleId || !applePassword || !teamId) {
    console.log(
      "Skipping macOS notarization: APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD, or APPLE_TEAM_ID is missing.",
    );
    return;
  }

  const appName = packager.appInfo.productFilename;

  await notarize({
    appBundleId: packager.appInfo.id,
    appPath: join(appOutDir, `${appName}.app`),
    appleId,
    appleIdPassword: applePassword,
    teamId,
  });
}
