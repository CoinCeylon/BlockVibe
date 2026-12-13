import {
  open,
  lstat,
  realpath
} from 'node:fs/promises';

import {
  isAbsolute,
  join,
  relative,
  sep
} from 'node:path';

import {
  fileURLToPath
} from 'node:url';

import {
  createPrivateKey,
  createPublicKey
} from 'node:crypto';

import {
  prepareDemoLockRequest,
  signDemoLockRequest
} from './demoEscrowPolicy.mjs';

import {
  requireRuntimeSigningEnabled,
  validateRuntimeSignerConfig,
  validateCoordinatorKeyPair,
  publicKeyFingerprint
} from './runtimeSignerConfig.mjs';


// ============================================================
// 1. Runtime interface constants
// ============================================================

const LIMIT = 65536;

const CONFIG_DIR_ENV =
  'FAIRTENDER_RUNTIME_SIGNER_CONFIG_DIR';

const KEY_PIN_ENV =
  'FAIRTENDER_COORDINATOR_PUBLIC_KEY_SHA256';

const SNAPSHOT_FIELDS = [
  'mode',
  'tender_id',
  'winner_id',
  'buyer_organization_id',
  'supplier_organization_id',
  'demo_verification_id',
  'rule_commitment',
  'frozen_bid_set',
  'rule_anchor',
  'frozen_anchor',
  'deadline_ms'
];

const ANCHOR_FIELDS = [
  'network',
  'status',
  'kind',
  'commitment',
  'cardano_tx_id',
  'confirmations',
  'block_height'
];


function require(condition, code) {

  if (!condition) {
    throw new Error(code);
  }
}


function exactFields(value, fields) {

  require(
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype,
    'INVALID_OBJECT'
  );

  require(
    Object.keys(value).length === fields.length &&
    fields.every(field => Object.hasOwn(value, field)),
    'INVALID_FIELDS'
  );
}


// ============================================================
// 2. Bounded UTF-8 JSON parsing
// ============================================================

function parseJson(bytes) {

  const text = new TextDecoder(
    'utf-8',
    { fatal: true }
  ).decode(bytes);

  return JSON.parse(text);
}


async function readSnapshot() {

  const chunks = [];

  let length = 0;

  for await (const chunk of process.stdin) {

    length += chunk.length;

    require(
      length <= LIMIT,
      'INPUT_TOO_LARGE'
    );

    chunks.push(chunk);
  }

  require(
    length > 0,
    'EMPTY_INPUT'
  );

  const snapshot = parseJson(
    Buffer.concat(chunks)
  );

  exactFields(
    snapshot,
    SNAPSHOT_FIELDS
  );

  exactFields(
    snapshot.rule_anchor,
    ANCHOR_FIELDS
  );

  exactFields(
    snapshot.frozen_anchor,
    ANCHOR_FIELDS
  );

  require(
    snapshot.mode === 'DEMO',
    'INVALID_MODE'
  );

  return snapshot;
}


// ============================================================
// 3. Trusted external configuration directory
// ============================================================

function inside(parent, child) {

  const path = relative(parent, child);

  return (
    path === '' ||
    (
      path !== '..' &&
      !path.startsWith('..' + sep) &&
      !isAbsolute(path)
    )
  );
}


async function trustedConfigDirectory() {

  const configured =
    process.env[CONFIG_DIR_ENV];

  require(
    typeof configured === 'string' &&
    isAbsolute(configured),
    'INVALID_CONFIG_DIRECTORY'
  );

  // On Windows, allow local drive paths only.
  // Reject UNC and device namespace paths.

  if (process.platform === 'win32') {

    require(
      /^[A-Za-z]:[\\/]/.test(configured),
      'LOCAL_DIRECTORY_REQUIRED'
    );
  }

  const info = await lstat(configured);

  require(
    info.isDirectory() &&
    !info.isSymbolicLink(),
    'INVALID_CONFIG_DIRECTORY'
  );

  const directory = await realpath(configured);

  if (process.platform === 'win32') {

    require(
      /^[A-Za-z]:[\\/]/.test(directory),
      'LOCAL_DIRECTORY_REQUIRED'
    );
  }

  const repository = await realpath(
    fileURLToPath(
      new URL('../../../', import.meta.url)
    )
  );

  require(
    !inside(repository, directory),
    'CONFIGURATION_INSIDE_REPOSITORY'
  );

  return directory;
}


// ============================================================
// 4. Bounded local file loading
// ============================================================
//
// Paths originate only from trusted configuration.
// Filenames are fixed and never supplied by request JSON.
//
// These checks do not replace operating-system ACLs.
//

async function readLocalFile(directory, filename) {

  const path = join(directory, filename);

  const info = await lstat(path);

  require(
    info.isFile() &&
    !info.isSymbolicLink() &&
    info.size > 0 &&
    info.size <= LIMIT,
    'INVALID_CONFIG_FILE'
  );

  const resolved = await realpath(path);

  require(
    inside(directory, resolved),
    'INVALID_CONFIG_FILE_LOCATION'
  );

  const handle = await open(resolved, 'r');

  try {

    const opened = await handle.stat();

    require(
      opened.isFile() &&
      opened.size > 0 &&
      opened.size <= LIMIT &&
      opened.dev === info.dev &&
      opened.ino === info.ino,
      'INVALID_OPENED_FILE'
    );

    const buffer = Buffer.alloc(LIMIT + 1);

    let offset = 0;

    while (offset < buffer.length) {

      const { bytesRead } = await handle.read(

        buffer,

        offset,

        buffer.length - offset,

        null

      );

      if (bytesRead === 0) {
        break;
      }

      offset += bytesRead;
    }

    require(
      offset > 0 &&
      offset <= LIMIT,
      'INVALID_FILE_SIZE'
    );

    return buffer.subarray(0, offset);

  } finally {

    await handle.close();
  }
}


// ============================================================
// 5. Runtime coordinator authorization
// ============================================================

async function main() {

  // Fail before reading stdin or private files
  // when execution is disabled.

  requireRuntimeSigningEnabled();

  require(
    process.argv.length === 2,
    'UNEXPECTED_COMMAND_ARGUMENTS'
  );

  const expectedFingerprint =
    process.env[KEY_PIN_ENV];

  require(
    typeof expectedFingerprint === 'string' &&
    /^[0-9a-f]{64}$/.test(expectedFingerprint),
    'INVALID_TRUSTED_KEY_FINGERPRINT'
  );

  const snapshot = await readSnapshot();

  const directory =
    await trustedConfigDirectory();

  const config = validateRuntimeSignerConfig(

    parseJson(
      await readLocalFile(
        directory,
        'config.json'
      )
    )

  );

  // Reject invalid procurement data before
  // loading the coordinator private key.

  prepareDemoLockRequest(

    snapshot,

    config.wallet_mapping

  );

  const publicKeyBytes =
    await readLocalFile(
      directory,
      'public.pem'
    );

  const publicPem =
    publicKeyBytes.toString('utf8');

  require(
    publicPem.includes(
      '-----BEGIN PUBLIC KEY-----'
    ) &&
    !publicPem.includes('PRIVATE KEY'),
    'INVALID_PUBLIC_KEY_PEM'
  );

  const publicKey = createPublicKey(
    publicKeyBytes
  );

  require(
    publicKeyFingerprint(publicKey)
      === expectedFingerprint,
    'COORDINATOR_PUBLIC_KEY_PIN_MISMATCH'
  );

  const privateKeyBytes =
    await readLocalFile(
      directory,
      'private.pem'
    );

  let privateKey;

  try {

    require(
      privateKeyBytes.includes(
        Buffer.from('-----BEGIN PRIVATE KEY-----')
      ),
      'INVALID_PRIVATE_KEY_PEM'
    );

    privateKey = createPrivateKey(
      privateKeyBytes
    );

  } finally {

    privateKeyBytes.fill(0);
  }

  validateCoordinatorKeyPair({

    privateKey,

    publicKey,

    expectedFingerprint

  });

  // The signing library revalidates the snapshot,
  // policy and timing immediately before signing.

  const result = signDemoLockRequest(

    snapshot,

    config.wallet_mapping,

    {

      privateKey,

      publicKey

    }

  );

  process.stdout.write(
    JSON.stringify(result) + '\n'
  );
}


// ============================================================
// 6. Sanitized failure boundary
// ============================================================

main().catch(() => {

  // Never emit sensitive paths, request data,
  // private keys or internal exception details.

  process.stderr.write(
    'RUNTIME_SIGNING_REJECTED\n'
  );

  process.exitCode = 1;

});
