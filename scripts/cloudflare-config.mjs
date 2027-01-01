import { access, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";

const output = new URL("../dist/oborozuki_local/", import.meta.url);
const [environment, accountId, databaseId, ...extra] = process.argv.slice(2);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const localDatabaseId = "00000000-0000-0000-0000-000000000000";

async function prepareConfig() {
  if ((environment !== "staging" && environment !== "production") || extra.length ||
      !/^[0-9a-f]{32}$/i.test(accountId ?? "") ||
      !uuid.test(databaseId ?? "") || databaseId === localDatabaseId) {
    throw new Error("Usage: npm run cloudflare:config -- <staging|production> <account-id> <remote-d1-uuid>");
  }

  const localBuild = JSON.parse(await readFile(new URL("wrangler.json", output), "utf8"));
  if (localBuild.name !== "oborozuki-local" || localBuild.main !== "index.js" ||
      localBuild.assets?.directory !== "../client" || localBuild.no_bundle !== true) {
    throw new Error("Unexpected Vite build layout. Run npm run build and check the generated Worker config.");
  }
  await Promise.all([
    access(new URL("index.js", output)),
    access(new URL("../client/index.html", output)),
  ]);

  const otherEnvironment = environment === "staging" ? "production" : "staging";
  const otherConfig = await readFile(new URL(`wrangler.${otherEnvironment}.json`, output), "utf8").catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (otherConfig) {
    const previous = JSON.parse(otherConfig);
    if (previous.d1_databases[0].database_id === databaseId.toLowerCase()) {
      throw new Error("Hosted environments must use different D1 databases.");
    }
  }

  const name = `oborozuki-${environment}`;
  const config = {
    name,
    account_id: accountId.toLowerCase(),
    main: "index.js",
    compatibility_date: localBuild.compatibility_date,
    compatibility_flags: localBuild.compatibility_flags,
    no_bundle: true,
    workers_dev: environment === "staging",
    preview_urls: false,
    routes: [{
      pattern: environment === "staging" ? "dev.oborozuki-in.net" : "oborozuki-in.net",
      custom_domain: true,
    }],
    triggers: { crons: ['17 * * * *'] },
    ...(environment === "staging" ? { vars: {
      DEPLOYMENT_ENV: 'staging',
      STAGING_GUEST_TRIAL: 'enabled',
      MEDIA_CLEANUP_ENABLED: 'enabled',
      STAGING_AUTH_TRIAL: "enabled",
      STAGING_MEDIA_TRIAL: "enabled",
      STAGING_PBKDF2_ITERATIONS: "5000",
    } } : { vars: {
      DEPLOYMENT_ENV: 'production',
      PRODUCTION_AUTH_ENABLED: 'enabled',
      PRODUCTION_MEDIA_ENABLED: 'enabled',
      PRODUCTION_PBKDF2_ITERATIONS: '5000',
      MEDIA_CLEANUP_ENABLED: 'enabled',
    } }),
    assets: {
      directory: "../client",
      binding: "STATIC_CONTENT",
      not_found_handling: "none",
      run_worker_first: ["/", "/api", "/api/*"],
    },
    d1_databases: [{
      binding: "DB",
      database_id: databaseId.toLowerCase(),
      database_name: name,
      migrations_dir: "../../migrations",
    }],
    r2_buckets: [{ binding: "ASSETS_BUCKET", bucket_name: name }],
  };

  const destination = new URL(`wrangler.${environment}.json`, output);
  await writeFile(destination, JSON.stringify(config, null, 2) + "\n");
  process.stdout.write(fileURLToPath(destination) + "\n");
}

try {
  await prepareConfig();
} catch (error) {
  process.stderr.write((error instanceof Error ? error.message : "Could not prepare the hosted config.") + "\n");
  process.exitCode = 1;
}
