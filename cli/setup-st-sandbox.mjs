#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ST_ROOT = path.join(REPO_ROOT, 'st-sandbox', 'SillyTavern');
const USER_DIR = path.join(ST_ROOT, 'data', 'default-user');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const key = k.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[key] = true;
      else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  if (!fs.existsSync(ST_ROOT)) {
    console.error(`SillyTavern not found at ${ST_ROOT}. Clone it first.`);
    process.exit(1);
  }

  // 1. Configure config.yaml for clean headless-friendly localhost QA
  const defaultCfgPath = path.join(ST_ROOT, 'default', 'config.yaml');
  const cfgPath = path.join(ST_ROOT, 'config.yaml');
  if (!fs.existsSync(cfgPath) && fs.existsSync(defaultCfgPath)) {
    fs.copyFileSync(defaultCfgPath, cfgPath);
  }
  if (fs.existsSync(cfgPath)) {
    let yaml = fs.readFileSync(cfgPath, 'utf8');
    // Disable auto browser popup on server startup
    yaml = yaml.replace(/(browserLaunch:\s*\r?\n\s*enabled:\s*)true/g, '$1false');
    // Avoid Windows Node 22 fs.cpSync recursive crash on default Seraphina sprites folder
    yaml = yaml.replace(/^skipContentCheck:\s*false/m, 'skipContentCheck: true');
    // Ensure port 8000 and localhost-safe defaults
    yaml = yaml.replace(/^port:\s*\d+/m, `port: ${Number(args.port || 8000)}`);
    fs.writeFileSync(cfgPath, yaml, 'utf8');
  }

  // 2. Install CardToGalgame-Default prompt preset into OpenAI Settings
  const presetSrc = path.join(REPO_ROOT, 'presets', 'CardToGalgame-Default.json');
  const presetDir = path.join(USER_DIR, 'OpenAI Settings');
  fs.mkdirSync(presetDir, { recursive: true });
  const presetDst = path.join(presetDir, 'CardToGalgame-Default.json');
  fs.copyFileSync(presetSrc, presetDst);

  // 3. Configure default-user/settings.json: seed from ST defaults, activate preset & JS-Slash-Runner
  const defaultSettingsPath = path.join(ST_ROOT, 'default', 'content', 'settings.json');
  const settingsPath = path.join(USER_DIR, 'settings.json');
  let baseSettings = {};
  if (fs.existsSync(defaultSettingsPath)) {
    try {
      baseSettings = JSON.parse(fs.readFileSync(defaultSettingsPath, 'utf8'));
    } catch {
      baseSettings = {};
    }
  }
  let existingSettings = {};
  if (fs.existsSync(settingsPath)) {
    try {
      existingSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    } catch {
      existingSettings = {};
    }
  }
  const settings = { ...baseSettings, ...existingSettings };
  settings.main_api = 'openai';
  settings.oai_settings = {
    ...(settings.oai_settings || {}),
    preset_settings_openai: 'CardToGalgame-Default',
    chat_completion_source: 'openai',
  };
  const disabled = Array.isArray(settings.disabled_extensions) ? settings.disabled_extensions : [];
  settings.disabled_extensions = disabled.filter(
    (name) => !String(name).toLowerCase().includes('js-slash-runner')
  );
  // Ensure Tavern Helper / JS-Slash-Runner frontend rendering is enabled
  settings.extension_settings = {
    ...(settings.extension_settings || {}),
    tavern_helper: {
      ...(settings.extension_settings?.tavern_helper || {}),
      enabled: true,
      render_enabled: true,
    },
  };
  fs.mkdirSync(USER_DIR, { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');

  // 4. Optional: copy a built card PNG directly into default-user/characters/
  let importedCard = null;
  if (args['import-card']) {
    const srcCard = path.resolve(args['import-card']);
    if (fs.existsSync(srcCard)) {
      const charDir = path.join(USER_DIR, 'characters');
      fs.mkdirSync(charDir, { recursive: true });
      const dstCard = path.join(charDir, path.basename(srcCard));
      fs.copyFileSync(srcCard, dstCard);
      importedCard = dstCard;
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        stRoot: ST_ROOT,
        configYaml: cfgPath,
        presetInstalled: presetDst,
        settingsJson: settingsPath,
        jsSlashRunnerPresent: fs.existsSync(path.join(USER_DIR, 'extensions', 'JS-Slash-Runner')),
        importedCard,
      },
      null,
      2
    )
  );
}

main();
